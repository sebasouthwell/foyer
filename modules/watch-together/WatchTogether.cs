using System.Net;
using System.Net.Http;
using System.Net.Sockets;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using System.Windows.Threading;
namespace Foyer;

/// <summary>
/// Watch parties without a server. The party itself lives in ui/pc.js, because connecting two PCs directly is something the
/// browser can do. Here: what plays on this PC, opening what the host chose, GIFs, and passing the party on to the phone.
/// </summary>
public class WatchTogether : Module
{
    readonly DispatcherTimer _tick = new() { Interval = TimeSpan.FromSeconds(1) };
    static readonly HttpClient Web = new() { Timeout = TimeSpan.FromSeconds(8) };
    static string Giphy => Environment.GetEnvironmentVariable("FOYER_GIPHY") ?? "https://api.giphy.com";
    JsonNode? _party;
    int _turn;
    bool _busy;

    public override bool OwnPanel => true;
    public override string[] PictureSites => ["https://*.giphy.com"]; // the phone shows a GIF only when someone presses it or searches
    /// <summary>The services in this Foyer, by id and the site they are for, as two people may have added different ones under one name.</summary>
    public override object? Status => new { services = Foyer.Services.All.Where(s => s.Module == null).Select(s => new { s.Id, Name = Say(s.Name), site = s.Hosts.FirstOrDefault() ?? "", shown = Host.Shown.Contains(s) }), version = typeof(Module).Assembly.GetName().Version?.ToString(3) };

    public override void Start() => _tick.Tick += async (_, _) => await Tell();
    async Task Tell()
    {
        if (_busy) return;
        _busy = true;
        try { var now = await Host.Now(); if (_tick.IsEnabled) Host.Send(this, new { tick = true, now }); }
        catch (Exception e) { Store.Log("together: " + e.Message); }
        finally { _busy = false; }
    }

    public override async Task Message(string act, JsonObject m)
    {
        switch (act)
        {
            case "watch": if ((bool?)m["on"] == true) { _tick.Start(); await Tell(); } else _tick.Stop(); break;
            case "now": if (_tick.IsEnabled) await Tell(); break;
            case "state": _party = m["party"]?.DeepClone(); _turn++; break;
            case "only": Host.Narrow(m["ids"] is JsonArray ids ? [.. ids.Select(x => (string?)x).OfType<string>()] : null); break;
            case "start":
                if (m["item"] is JsonObject o && Regex.IsMatch((string?)o["key"] ?? "", @"^t[ms]\d{1,12}$"))
                {
                    var id = (string)o["key"]!;
                    Host.Send(this, new { started = id, why = await Host.Start(new Item { Key = id, Kind = id[1] == 'm' ? "film" : "tv", Title = (string?)o["title"] ?? "", Year = (int?)o["year"], Poster = (string?)o["poster"] }) });
                }
                break;
            // A video on some website, which the person has just agreed to open.
            case "page": if (Public((string?)m["url"])) await Host.OpenPage((string)m["url"]!); break;
            // Otherwise only a title in the catalogue, by its id there.
            case "open":
                string key = (string?)m["key"] ?? "", episode = (string?)m["episode"] ?? "";
                if (!Regex.IsMatch(key, @"^t[ms]\d{1,12}$") || episode != "" && !Regex.IsMatch(episode, @"^[\w-]{1,40}$")) return;
                var why = await Host.Open(new Item { Key = key, Kind = key[1] == 'm' ? "film" : "tv", Title = (string?)m["title"] ?? "" }, (string?)m["service"] ?? "", episode == "" ? null : episode, (bool?)m["play"] == true);
                Host.Send(this, new { opened = key, why });
                break;
            case "over": if (Host.Settings.IsOn("togetherFloat")) await Host.Over((string?)m["who"], (string?)m["text"] ?? ""); break;
            case "gifs": Host.Send(this, new { gifs = await Gifs((string?)m["q"] ?? ""), request = (int?)m["request"] }); break;
        }
    }

    /// <summary>Not something on the home network: a friend's link has no business there.</summary>
    static bool Public(string? url)
    {
        if (!Foyer.Services.IsWeb(url) || !Uri.TryCreate(url, UriKind.Absolute, out var u) || u.UserInfo != "") return false;
        if (Environment.GetEnvironmentVariable("FOYER_DEBUG_PORT") != null) return true; // the tests have only this PC
        if (IPAddress.TryParse(u.Host.Trim('[', ']'), out var ip))
        {
            if (ip.IsIPv4MappedToIPv6) ip = ip.MapToIPv4();
            var b = ip.GetAddressBytes();
            return !IPAddress.IsLoopback(ip) && (ip.AddressFamily == AddressFamily.InterNetwork ? !(b[0] is 0 or 10 || b[0] == 172 && b[1] is >= 16 and < 32 || b[0] == 192 && b[1] == 168 || b[0] == 169 && b[1] == 254) : !(ip.IsIPv6LinkLocal || ip.IsIPv6SiteLocal || (b[0] & 0xfe) == 0xfc));
        }
        return u.Host.Contains('.') && !u.Host.EndsWith(".local") && !u.Host.EndsWith(".localhost") && !u.Host.EndsWith(".lan") && !u.Host.EndsWith(".home") && !u.Host.EndsWith(".internal") && !u.Host.EndsWith(".arpa");
    }

    /// <summary>GIPHY wants everyone to use a key of their own, so there is none in Foyer, and nothing is asked without one.</summary>
    async Task<object> Gifs(string q)
    {
        var key = Host.Settings.Text("togetherGiphy").Trim();
        if (key == "") return new { error = Say("Add your GIPHY key in Settings to search for GIFs.") };
        q = q.Trim(); if (q.Length > 50) q = q[..50];
        try
        {
            var where = q == "" ? "trending?" : $"search?q={Uri.EscapeDataString(q)}&lang={Words.Code}&";
            using var r = await Web.GetAsync($"{Giphy}/v1/gifs/{where}api_key={Uri.EscapeDataString(key)}&limit=24&rating=pg-13");
            if ((int)r.StatusCode is 401 or 403) return new { error = Say("GIPHY did not accept the key in Settings.") };
            if ((int)r.StatusCode == 429) return new { error = Say("GIPHY allows no more searches with this key for now. Try again later.") };
            r.EnsureSuccessStatusCode();
            var data = JsonNode.Parse(await r.Content.ReadAsStringAsync())?["data"]?.AsArray() ?? [];
            return new { items = data.Select(g => new { title = (string?)g?["title"], small = Plain(g?["images"]?["fixed_height_small"]?["url"]), url = Plain(g?["images"]?["fixed_height"]?["url"]) }).Where(g => g.small != null && g.url != null).ToList() };
        }
        catch (Exception e) when (e is HttpRequestException or TaskCanceledException or JsonException or InvalidOperationException) { Store.Log("gifs: " + e.GetType().Name); return new { error = Say("GIPHY could not be reached.") }; }
    }
    /// <summary>The address without what GIPHY adds to follow it, if it is one of GIPHY's own.</summary>
    static string? Plain(JsonNode? n) => (string?)n is { } u && Regex.Match(u.Split('?')[0], @"^https://(?:media\d*|i)\.giphy\.com/[\w./-]+\.(?:gif|webp)$") is { Success: true } m ? m.Value : null;

    public override string? Mark => _turn.ToString();
    public override string[] Routes => ["GET /v1/party", "POST /v1/party", "GET /v1/gifs"];
    public override string[] PhoneRoutes => Routes;
    public override async Task<(int, object)> Api(string route, JsonObject body, string? q)
    {
        if (route == "GET /v1/gifs") return (200, await Gifs(q ?? ""));
        if (route == "POST /v1/party")
        {
            if (body.ToJsonString().Length > 5000 || (string?)body["act"] is not { Length: > 0 }) return (400, new { error = "Send {\"act\": \"say\", \"text\": …} or another of the acts in the module's README." });
            var before = _turn;
            Host.Send(this, new { act = body });
            for (var i = 0; i < 20 && _turn == before; i++) await Task.Delay(25);
        }
        return (200, new { party = _party, mark = Mark });
    }
}
