using System.IO;
using System.Net;
using System.Net.Http;
using System.Text.Json;
using System.Text.RegularExpressions;
namespace Foyer;

/// <summary>
/// The services' own icons. Foyer brings none along: each PC takes them from the service's own site, as a browser does for a
/// tab or a home screen, and keeps them in icons\ in the data folder. Until there is one, the screens show a letter.
/// A picture that the user chose instead is in icons\own. Both are data, so updates and copies of the project never have them.
/// </summary>
public static class Icons
{
    static readonly string Folder = Path.Combine(Store.DataDir, "icons");
    static readonly HttpClient Http = Client();
    static HttpClient Client()
    {
        var c = new HttpClient { Timeout = TimeSpan.FromSeconds(20), MaxResponseContentBufferSize = 5_000_000 };
        c.DefaultRequestHeaders.UserAgent.ParseAdd("Mozilla/5.0 (Windows NT 10.0; Win64; x64)");
        return c;
    }

    static string At(string id) => Path.Combine(Folder, id + ".icon");
    static string OwnAt(string id) => Path.Combine(Folder, "own", id + ".icon");
    public static bool IsOwn(string id) => File.Exists(OwnAt(id));
    /// <summary>The user's own picture for a service, from a file on this PC.</summary>
    public static void Choose(Service s, string file)
    {
        if (new FileInfo(file).Length > 5_000_000) throw new InvalidDataException(Say("That picture is too big. Choose one below 5 MB."));
        var b = File.ReadAllBytes(file);
        if (Type(b) == null) throw new InvalidDataException(Say("That is not a PNG, JPEG, WebP or ICO picture."));
        Directory.CreateDirectory(Path.GetDirectoryName(OwnAt(s.Id))!); File.WriteAllBytes(OwnAt(s.Id), b);
        File.SetLastWriteTimeUtc(OwnAt(s.Id), DateTime.UtcNow);
    }
    public static void Forget(Service s) => File.Delete(OwnAt(s.Id));
    /// <summary>Where the screens find it, after the host. It changes with the picture, so that a new one is seen.</summary>
    static string? Address(string id) => (IsOwn(id) ? OwnAt(id) : At(id)) is var at && File.Exists(at) ? $"/icons/{id}?{File.GetLastWriteTimeUtc(at).Ticks:x}" : null;
    /// <summary>What to give a screen: the user's picture, the address the service gives for one if it does, or the one found. Empty when there is none yet.</summary>
    public static string For(Service s, string host) => s.NoIcon && !IsOwn(s.Id) ? "" : s.Icon != "" && !IsOwn(s.Id) ? s.Icon : Address(s.Id) is { } a ? host + a : "";
    static bool Wanted(Service s) => !s.NoIcon && s.Icon == "" && (!File.Exists(At(s.Id)) || DateTime.UtcNow - File.GetLastWriteTimeUtc(At(s.Id)) > TimeSpan.FromDays(60));

    public static (string Type, byte[] Bytes)? Read(string id)
    {
        if (Services.Get(id) is not { } s || s.NoIcon && !IsOwn(s.Id) || (IsOwn(s.Id) ? OwnAt(s.Id) : At(s.Id)) is var at && !File.Exists(at)) return null;
        var b = File.ReadAllBytes(at);
        return Type(b) is { } type ? (type, b) : null;
    }
    static string? Type(byte[] b) => b.Length < 100 ? null
        : b[0] == 0x89 && b[1] == 'P' && b[2] == 'N' && b[3] == 'G' ? "image/png"
        : b[0] == 0xFF && b[1] == 0xD8 ? "image/jpeg"
        : b[0] == 'R' && b[1] == 'I' && b[8] == 'W' && b[9] == 'E' ? "image/webp"
        : b[0] == 0 && b[1] == 0 && b[2] == 1 && b[3] == 0 ? "image/x-icon" : null;

    /// <summary>From the front pages of services that were not opened yet. Returns whether there is anything new.</summary>
    public static async Task<bool> FromSites(IEnumerable<Service> services)
    {
        var got = await Task.WhenAll(services.Where(Wanted).Select(async s =>
        {
            try
            {
                using var r = await Http.GetAsync(s.Home);
                var html = r.IsSuccessStatusCode ? await r.Content.ReadAsStringAsync() : "";
                string Part(string tag, string name) => WebUtility.HtmlDecode(Regex.Match(tag, name + @"\s*=\s*(?:""([^""]*)""|'([^']*)'|([^\s>]+))", RegexOptions.IgnoreCase) is { Success: true } m ? m.Groups[1].Value + m.Groups[2].Value + m.Groups[3].Value : "");
                return await Take(s, r.RequestMessage!.RequestUri!, Regex.Matches(html, "<link\\b[^>]*>", RegexOptions.IgnoreCase).Select(m => (Part(m.Value, "\\brel"), Part(m.Value, "\\bhref"), Part(m.Value, "\\bsizes"))));
            }
            catch (Exception e) when (e is HttpRequestException or TaskCanceledException or IOException or UriFormatException) { return false; }
        }));
        return got.Any(x => x);
    }
    /// <summary>What a page says about its icons, for FromPage.</summary>
    public const string Script = "JSON.stringify([...document.querySelectorAll('link[rel~=icon],link[rel^=apple-touch-icon]')].slice(0,40).map(l=>[l.rel,l.href,l.sizes?.value||'']))";
    /// <summary>From a page of the service that is open, with the browser's small tab icon when the page names no better one.</summary>
    public static async Task<bool> FromPage(Service s, string page, string? found, Func<Task<Stream>> small)
    {
        // Its sign-in page, or another part of the same site, may have an icon that is not the service's.
        if (!Wanted(s) || !Uri.TryCreate(page, UriKind.Absolute, out var at) || !s.Hosts.Any(h => Services.HostIs(at.Host, h)) || s.Only != null && !Regex.IsMatch(at.GetLeftPart(UriPartial.Path), s.Only)) return false;
        try
        {
            var list = JsonSerializer.Deserialize<string[][]>(JsonSerializer.Deserialize<string>(found ?? "\"[]\"") ?? "[]") ?? [];
            if (await Take(s, at, list.Where(l => l.Length == 3).Select(l => (l[0], l[1], l[2])))) return true;
            using var m = new MemoryStream(); await using (var pic = await small()) await pic.CopyToAsync(m);
            return Keep(s, m.ToArray());
        }
        catch (Exception e) when (e is JsonException or IOException or HttpRequestException or TaskCanceledException or System.Runtime.InteropServices.COMException) { return false; }
    }

    static async Task<bool> Take(Service s, Uri page, IEnumerable<(string Rel, string Href, string Sizes)> links)
    {
        // The best is a little larger than it is shown; those for home screens fill their square.
        int Size((string Rel, string Href, string Sizes) l) => int.TryParse(Regex.Match(l.Sizes, @"^\d+").Value, out var n) ? n : l.Rel.Contains("apple", StringComparison.OrdinalIgnoreCase) ? 180 : 32;
        var tries = links.Where(l => l.Href != "" && !l.Rel.Contains("mask", StringComparison.OrdinalIgnoreCase) && !l.Href.Contains(".svg", StringComparison.OrdinalIgnoreCase) && Regex.IsMatch(l.Rel, @"\bicon\b|apple-touch-icon", RegexOptions.IgnoreCase))
            .OrderByDescending(l => l.Rel.Contains("apple", StringComparison.OrdinalIgnoreCase) && Size(l) >= 72).ThenBy(l => Size(l) >= 96 ? 0 : 1).ThenBy(l => Math.Abs(Size(l) - 180)).Select(l => l.Href)
            .Take(3).Append("/apple-touch-icon.png");
        foreach (var href in tries)
        {
            if (!Uri.TryCreate(page, href, out var u) || u.Scheme != "https" || u.HostNameType != UriHostNameType.Dns || !u.Host.Contains('.')) continue;
            try
            {
                using var r = await Http.GetAsync(u);
                if (r.IsSuccessStatusCode && Keep(s, await r.Content.ReadAsByteArrayAsync())) return true;
            }
            catch (Exception e) when (e is HttpRequestException or TaskCanceledException) { }
        }
        return false;
    }
    static bool Keep(Service s, byte[] b)
    {
        if (b.Length > 1_000_000 || Type(b) == null) return false;
        Directory.CreateDirectory(Folder); File.WriteAllBytes(At(s.Id), b);
        return true;
    }
}
