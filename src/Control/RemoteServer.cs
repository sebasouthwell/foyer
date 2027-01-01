using System.Collections.Concurrent;
using System.IO;
using System.Net;
using System.Net.NetworkInformation;
using System.Net.Sockets;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Logging;
namespace Foyer;

public class RemoteDevice
{
    public string Id { get; set; } = "";
    public string Name { get; set; } = "";
    public string Hash { get; set; } = "";
    public DateTime Added { get; set; }
}

/// <summary>
/// The remote-control page for phones and laptops on the home network. A device asks for control, a six-digit code
/// appears on this PC for a minute, and typing it on the device pairs it. Only private network addresses are answered,
/// and a paired device can browse, control playback, open titles and change everyday options, never open arbitrary links,
/// sign in or out, or reach tokens, folders and other devices.
/// </summary>
public sealed class RemoteServer(Func<string, string, JsonObject, string?, Task<(int, object)>> api,
    Action<string?, string, DateTime, Action> showCode, Func<List<RemoteDevice>> devices, IReadOnlyList<Module> modules, Func<string, Task<(string Type, byte[] Bytes)?>> picture, Func<RemoteDevice, Task> paired) : IDisposable
{
    public const int Seconds = 60;
    const int MaxTries = 5, MaxAsks = 5;
    readonly HashSet<string> _allowed =
    [
        .. modules.SelectMany(m => m.PhoneRoutes),
        "GET /v1/status", "POST /v1/watch", "GET /v1/videos", "GET /v1/favourites", "POST /v1/favourite", "POST /v1/forget", "POST /v1/browse", "GET /v1/options", "POST /v1/options", "GET /v1/recent", "GET /v1/episodes", "GET /v1/together", "GET /v1/outputs", "POST /v1/output", "POST /v1/key", "POST /v1/answer", "GET /v1/subtitles", "POST /v1/subtitles", "GET /v1/audio", "POST /v1/audio", "GET /v1/panels", "POST /v1/panels", "POST /v1/type", "GET /v1/search", "POST /v1/play", "POST /v1/pause", "POST /v1/toggle", "POST /v1/stop",
        "POST /v1/skip", "POST /v1/next", "POST /v1/previous", "POST /v1/seek", "POST /v1/volume", "POST /v1/mute", "POST /v1/rate", "POST /v1/fullscreen",
        "POST /v1/home", "POST /v1/open", "POST /v1/panel",
    ];

    record Request(string Id, string Code, string Name, string From, DateTime Ends) { public int Tries; }
    readonly object _lock = new();
    readonly List<DateTime> _asks = [];
    readonly ConcurrentDictionary<string, DateTime> _refused = [];
    Request? _pending;
    WebApplication? _app;
    public string? Error { get; private set; }
    internal Func<DateTime> Now = () => DateTime.UtcNow; // tests move it on

    public async Task Start(int port)
    {
        await Stop();
        try
        {
            var b = WebApplication.CreateSlimBuilder(new WebApplicationOptions { ContentRootPath = AppContext.BaseDirectory });
            b.Logging.ClearProviders();
            b.WebHost.ConfigureKestrel(k =>
            {
                k.Limits.MaxRequestBodySize = 16384;
                k.AddServerHeader = false;
                // Tests use loopback so that they never open the machine to the network.
                if (Environment.GetEnvironmentVariable("FOYER_REMOTE_LOOPBACK") == "1") k.Listen(IPAddress.Loopback, port); else k.ListenAnyIP(port);
            });
            var app = b.Build();
            app.Run(Handle);
            await app.StartAsync();
            _app = app;
            Error = null;
        }
        catch (Exception e) { Error = Say($"Port {port} is not available"); Store.Log("remote: " + e.Message); }
    }

    public async Task Stop()
    {
        var a = _app; _app = null;
        lock (_lock) _pending = null;
        showCode(null, "", default, () => { });
        if (a != null) { using var ct = new CancellationTokenSource(1500); try { await a.StopAsync(ct.Token); } catch { } await a.DisposeAsync(); }
    }
    public void Dispose() { var a = _app; _app = null; if (a != null) _ = a.DisposeAsync(); }

    static bool Private(IPAddress? ip)
    {
        if (ip == null) return false;
        if (ip.IsIPv4MappedToIPv6) ip = ip.MapToIPv4();
        if (IPAddress.IsLoopback(ip)) return true;
        if (ip.AddressFamily == AddressFamily.InterNetworkV6) return ip.IsIPv6LinkLocal || ip.IsIPv6UniqueLocal;
        var a = ip.GetAddressBytes();
        return a[0] == 10 || a[0] == 172 && a[1] is >= 16 and < 32 || a[0] == 192 && a[1] == 168 || a[0] == 169 && a[1] == 254;
    }

    public static List<string> Addresses(int port) => NetworkInterface.GetAllNetworkInterfaces()
        .Where(n => n.OperationalStatus == OperationalStatus.Up && n.NetworkInterfaceType is NetworkInterfaceType.Ethernet or NetworkInterfaceType.Wireless80211
            && !System.Text.RegularExpressions.Regex.IsMatch(n.Name + n.Description, "virtual|vEthernet|WSL|Hyper-V|VPN|TAP|Docker|Tailscale|WireGuard", System.Text.RegularExpressions.RegexOptions.IgnoreCase))
        .Where(n => n.GetIPProperties().GatewayAddresses.Any(g => !g.Address.Equals(IPAddress.Any)))
        .SelectMany(n => n.GetIPProperties().UnicastAddresses).Select(u => u.Address)
        .Where(a => a.AddressFamily == AddressFamily.InterNetwork && Private(a)).Select(a => $"http://{a}:{port}").Distinct().ToList();

    /// <summary>The PC's own name on the home network. Unlike the numbers, it stays the same when the router hands out new ones.</summary>
    public static string ByName(int port) => $"http://{Environment.MachineName.ToLowerInvariant()}.local:{port}";

    // The catalogue's pictures, and the services' icons wherever those are.
    static string Pictures => string.Join(' ', Services.All.SelectMany(s => new[] { s.Icon, s.Picture ?? "" }).Where(Services.IsWeb).Prepend("https://images.justwatch.com").Select(u => new Uri(u).GetLeftPart(UriPartial.Authority)).Distinct());

    static string Hash(string s) => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(s)));
    static async Task Reply(HttpContext c, int code, object body)
    {
        c.Response.StatusCode = code;
        c.Response.ContentType = "application/json; charset=utf-8";
        await c.Response.WriteAsync(JsonSerializer.Serialize(body, Store.Json));
    }

    async Task Handle(HttpContext c)
    {
        var r = c.Request;
        c.Response.Headers["X-Content-Type-Options"] = "nosniff";
        c.Response.Headers["Referrer-Policy"] = "no-referrer";
        c.Response.Headers["Cache-Control"] = "no-store";
        c.Response.Headers["Content-Security-Policy"] = "default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self' " + Pictures + string.Concat(modules.SelectMany(m => m.PictureSites).Select(x => " " + x)) + "; connect-src 'self'; media-src blob:; manifest-src 'self'; frame-ancestors 'none'";
        // The Host check defeats a web page that points its own domain name at this PC.
        var host = r.Host.Host.Trim('[', ']');
        if (!Private(c.Connection.RemoteIpAddress) || !(IPAddress.TryParse(host, out _) || host is "localhost"
            || host.Equals(Environment.MachineName, StringComparison.OrdinalIgnoreCase) || host.Equals(Environment.MachineName + ".local", StringComparison.OrdinalIgnoreCase)))
        { c.Response.StatusCode = 403; return; }
        var path = r.Path.Value ?? "/";
        if (r.Method == "POST" && (r.Headers.Origin.ToString() is { Length: > 0 } o && o != $"{r.Scheme}://{r.Host}" || r.ContentType?.StartsWith("application/json") != true))
        { c.Response.StatusCode = 403; return; }

        var taker = r.Method == "PUT" ? modules.FirstOrDefault(m => m.UploadPath == path) : null;
        if (r.Method == "PUT" && (taker == null || r.Headers.Origin.ToString() is { Length: > 0 } w && w != $"{r.Scheme}://{r.Host}")) { c.Response.StatusCode = 403; return; }

        if (r.Method == "GET" && !path.StartsWith("/v1/") && !IsPicture(path)) { await File(c, path); return; }

        JsonObject body = [];
        if (r.Method == "POST")
            try
            {
                using var sr = new StreamReader(r.Body, Encoding.UTF8);
                var t = await sr.ReadToEndAsync();
                if (t.Length > 0) body = JsonNode.Parse(t) as JsonObject ?? [];
            }
            catch (Exception e) when (e is JsonException or BadHttpRequestException) { await Reply(c, 400, new { error = "Bad request." }); return; }
        try
        {
            if (path == "/pair/start" && r.Method == "POST") { await Ask(c, Text(body, "name")); return; }
            if (path == "/pair/finish" && r.Method == "POST") { await Finish(c, Text(body, "id"), Text(body, "code")); return; }

            var token = r.Cookies["foyer"];
            var known = token == null ? null : devices().Find(d => CryptographicOperations.FixedTimeEquals(Encoding.ASCII.GetBytes(d.Hash), Encoding.ASCII.GetBytes(Hash(token))));
            if (known == null) { await Reply(c, 401, new { error = Say("Ask for control first.") }); return; }
            if (taker != null)
            {
                if (c.Features.Get<Microsoft.AspNetCore.Http.Features.IHttpMaxRequestBodySizeFeature>() is { IsReadOnly: false } most) most.MaxRequestBodySize = 4 * 1024 * 1024 + 1024; // only for a known phone
                if (!long.TryParse(r.Query["at"], out var at) || at < 0) { await Reply(c, 400, new { error = "Bad request." }); return; }
                var (done, said) = await taker.Upload(r.Query["id"].ToString(), at, r.Body, c.RequestAborted);
                await Reply(c, done, said);
                return;
            }
            if (r.Method == "GET" && IsPicture(path))
            {
                if (await picture(path) is not { } pic) { c.Response.StatusCode = 404; return; }
                c.Response.ContentType = pic.Type; c.Response.Headers["Cache-Control"] = "private, max-age=86400";
                await c.Response.Body.WriteAsync(pic.Bytes);
                return;
            }
            if (!_allowed.Contains(r.Method + " " + path)) { await Reply(c, 404, new { error = "No such command." }); return; }
            body.Remove("url"); // titles and services only
            var (code, result) = await api(r.Method, path, body, r.Query["q"]);
            await Reply(c, code, result);
        }
        catch (Exception e) when (e is InvalidOperationException or FormatException or JsonException) { await Reply(c, 400, new { error = "A value has the wrong type." }); }
        catch (Exception) when (c.RequestAborted.IsCancellationRequested) { } // the phone went away
        catch (BadHttpRequestException) { if (!c.Response.HasStarted) await Reply(c, 400, new { error = "Bad request." }); }
        catch (Exception e) { Store.Log("remote: " + e); if (!c.Response.HasStarted) await Reply(c, 500, new { error = Say("That did not work.") }); }
    }

    bool IsPicture(string path) => path.StartsWith("/icons/") || modules.Any(m => m.PicturePath != null && path.StartsWith($"/{m.PicturePath}/"));

    static string Text(JsonObject b, string k) => b[k] is JsonValue v && v.TryGetValue<string>(out var s) ? s : "";

    async Task Ask(HttpContext c, string name)
    {
        var from = c.Connection.RemoteIpAddress!.ToString();
        name = new string(name.Where(x => !char.IsControl(x)).Take(40).ToArray()).Trim();
        if (name.Length == 0) name = "A device";
        Request req;
        lock (_lock)
        {
            var now = Now();
            if (_refused.TryGetValue(from, out var until) && until > now) { req = null!; goto refused; }
            _asks.RemoveAll(t => now - t > TimeSpan.FromMinutes(5));
            if (_pending != null && _pending.Ends > now && _pending.From != from) { req = null!; goto busy; }
            if (_asks.Count >= MaxAsks) { req = null!; goto busy; }
            _asks.Add(now);
            _pending = req = new(Convert.ToHexString(RandomNumberGenerator.GetBytes(12)), RandomNumberGenerator.GetInt32(0, 1_000_000).ToString("D6"),
                name, from, now.AddSeconds(Seconds));
        }
        showCode(req.Code, name, req.Ends, () => { _refused[from] = Now().AddMinutes(10); lock (_lock) if (_pending == req) _pending = null; });
        await Reply(c, 200, new { id = req.Id, seconds = Seconds });
        return;
    refused: await Reply(c, 403, new { error = Say("This request was refused on the PC. Try again in ten minutes.") }); return;
    busy: await Reply(c, 429, new { error = Say("Too many requests just now. Wait a few minutes and try again.") });
    }

    async Task Finish(HttpContext c, string id, string code)
    {
        Request? req; bool ok;
        lock (_lock)
        {
            req = _pending;
            if (req == null || req.Id != id || req.Ends < Now()) { if (req?.Id == id) _pending = null; req = null; ok = false; }
            else
            {
                ok = CryptographicOperations.FixedTimeEquals(Encoding.UTF8.GetBytes(req.Code), Encoding.UTF8.GetBytes(code));
                if (ok || ++req.Tries >= MaxTries) _pending = null;
            }
        }
        if (req == null) { await Reply(c, 410, new { error = Say("That code has expired. Ask for a new one.") }); return; }
        if (!ok)
        {
            var over = req.Tries >= MaxTries;
            if (over) showCode(null, "", default, () => { });
            await Reply(c, over ? 410 : 400, new { error = over ? Say("Too many wrong codes. Ask for a new one.") : Say("That is not the code on the screen.") });
            return;
        }
        showCode(null, "", default, () => { });
        var token = Convert.ToHexString(RandomNumberGenerator.GetBytes(32));
        await paired(new RemoteDevice { Id = Convert.ToHexString(RandomNumberGenerator.GetBytes(6)), Name = req.Name, Hash = Hash(token), Added = DateTime.UtcNow });
        c.Response.Cookies.Append("foyer", token, new CookieOptions { HttpOnly = true, SameSite = SameSiteMode.Strict, MaxAge = TimeSpan.FromDays(180), Path = "/" });
        await Reply(c, 200, new { ok = true });
    }

    async Task File(HttpContext c, string path)
    {
        if (path == "/word-list.js") { c.Response.ContentType = "text/javascript; charset=utf-8"; await c.Response.WriteAsync(Words.Script); return; }
        if (path == "/module-list.js") { c.Response.ContentType = "text/javascript; charset=utf-8"; await c.Response.WriteAsync(UiScripts.List(modules, "phone.js")); return; }
        if (path.StartsWith("/modules/") && path.EndsWith("/phone.js"))
        {
            // The name is looked up among the modules, never used as a path.
            if (UiScripts.PhoneScript(modules, path["/modules/".Length..^"/phone.js".Length]) is not { } own) { c.Response.StatusCode = 404; return; }
            c.Response.ContentType = "text/javascript; charset=utf-8";
            await c.Response.SendFileAsync(own);
            return;
        }
        if (path is "/skin.json" or "/manifest.json")
        {
            c.Response.ContentType = path == "/skin.json" ? "application/json; charset=utf-8" : "application/manifest+json; charset=utf-8";
            await c.Response.WriteAsync(path == "/skin.json" ? JsonSerializer.Serialize(Skins.Now, Store.Json) : Skins.PhoneManifest());
            return;
        }
        if (path.StartsWith("/skins/"))
        {
            if (path.Split('/') is not ["", "skins", var skin, var name] || Skins.File(skin, name) is not { } f) { c.Response.StatusCode = 404; return; }
            c.Response.ContentType = f.Type;
            await c.Response.Body.WriteAsync(f.Bytes);
            return;
        }
        if (Skins.PhoneIcon(path) is { } picture) { c.Response.ContentType = "image/png"; await c.Response.Body.WriteAsync(picture); return; }
        var (file, type) = path switch
        {
            "/" => ("remote/index.html", "text/html; charset=utf-8"), "/remote.js" => ("remote/remote.js", "text/javascript; charset=utf-8"), "/series.js" => ("series.js", "text/javascript; charset=utf-8"), "/modules.js" => ("modules.js", "text/javascript; charset=utf-8"),
            "/remote.css" => ("remote/remote.css", "text/css; charset=utf-8"), "/icon.png" => ("remote/icon.png", "image/png"),
            "/app-180.png" => ("remote/app-180.png", "image/png"), "/app-512.png" => ("remote/app-512.png", "image/png"), "/app-mask.png" => ("remote/app-mask.png", "image/png"),
            "/words.js" => ("words.js", "text/javascript; charset=utf-8"), "/skin.js" => ("skin.js", "text/javascript; charset=utf-8"), "/effects.js" => ("effects.js", "text/javascript; charset=utf-8"), "/skin.css" => ("skin.css", "text/css; charset=utf-8"),
            "/bricolage.woff2" => ("fonts/bricolage-grotesque-latin-wdth-normal.woff2", "font/woff2"),
            "/instrument.woff2" => ("fonts/instrument-sans-latin-wght-normal.woff2", "font/woff2"), _ => (null, "")
        };
        if (file == null) { c.Response.StatusCode = 404; return; }
        c.Response.ContentType = type;
        await c.Response.SendFileAsync(Path.Combine(AppContext.BaseDirectory, "ui", file));
    }
}
