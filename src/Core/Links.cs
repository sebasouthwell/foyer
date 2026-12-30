using System.IO;
using System.Runtime.InteropServices;
using System.Text.RegularExpressions;
using Microsoft.Win32;
namespace Foyer;

/// <summary>
/// What a foyer:// link asks for: a title by its JustWatch id or JustWatch page, perhaps one episode of it, or a search.
/// Any website can carry such a link, so nothing else can be asked for: no web address, setting or command.
/// </summary>
/// <param name="Key">A JustWatch id such as tm166964, or a module's own title.</param>
/// <param name="Page">The path of a JustWatch page, such as /uk/tv-series/dark.</param>
/// <param name="Play">Start it. Otherwise Foyer shows the title, and the person presses Play.</param>
/// <param name="Part">The id of one part of a module's own title.</param>
public record Link(string? Key, string? Page, string? Search, int? Season, int? Episode, string? Part, string? Service, bool Play)
{
    /// <summary>Null when it is not a link that Foyer understands.</summary>
    public static Link? Read(string? text)
    {
        if (text == null || text.Length > 600 || !Uri.TryCreate(text, UriKind.Absolute, out var u) || u.Scheme != "foyer") return null;
        var q = new Dictionary<string, string>();
        foreach (var x in u.Query.TrimStart('?').Split('&', StringSplitOptions.RemoveEmptyEntries))
            if (x.Split('=', 2) is [var k, var v]) q[k.ToLowerInvariant()] = Uri.UnescapeDataString(v.Replace('+', ' '));
        int? Number(string k) => q.TryGetValue(k, out var v) && int.TryParse(v, out var n) && n is >= 0 and < 10000 ? n : null;
        var service = q.GetValueOrDefault("service") is { } s && Regex.IsMatch(s, "^[a-z0-9-]{1,40}$") ? s : null;
        var part = q.GetValueOrDefault("part") is { } p && Regex.IsMatch(p, @"^[\w-]{1,80}$") ? p : null;
        var play = q.GetValueOrDefault("play") is "yes" or "1" or "true"; // otherwise it is only shown
        int? season = Number("season"), episode = Number("episode");
        var path = u.AbsolutePath.TrimEnd('/'); var bits = path.Split('/', StringSplitOptions.RemoveEmptyEntries);
        switch (u.Host.ToLowerInvariant())
        {
            case "title" when bits.Length is 1 or 2:
                var key = Uri.UnescapeDataString(bits[0]);
                if (!Regex.IsMatch(key, @"^(t[ms]\d{1,12}|[a-z]{2,20}:[\w.-]{1,120})$")) return null;
                if (bits.Length == 2)
                {
                    if (Regex.Match(bits[1], @"^s(\d{1,3})(?:e(\d{1,4}))?$", RegexOptions.IgnoreCase) is not { Success: true } m) return null;
                    season = int.Parse(m.Groups[1].Value); if (m.Groups[2].Success) episode = int.Parse(m.Groups[2].Value);
                }
                return new(key, null, null, season, episode, part, service, play);
            case "www.justwatch.com" or "justwatch.com" or "justwatch":
                if (Regex.Match(path, @"/episode-(\d{1,4})$") is { Success: true } e) { episode = int.Parse(e.Groups[1].Value); path = path[..e.Index]; }
                return Regex.IsMatch(path, @"^/[a-z]{2}(-[a-z]{2})?/[\w%-]+/[\w%-]+(/[\w%-]+)?$") ? new(null, path, null, season, episode, null, service, play) : null;
            case "search":
                var words = (bits.Length > 0 ? Uri.UnescapeDataString(bits[0]) : q.GetValueOrDefault("q") ?? "").Trim();
                return words.Length is > 0 and <= 100 && !words.Any(char.IsControl) ? new(null, null, words, null, null, null, null, false) : null;
            default: return null;
        }
    }

    // ---- from the Foyer that a link starts to the one that is open already ----
    static string Waiting => Path.Combine(Store.DataDir, "link.txt");
    [DllImport("user32.dll")] static extern bool AllowSetForegroundWindow(int process);
    public static void Leave(string text) { File.WriteAllText(Waiting, text); AllowSetForegroundWindow(-1); }
    public static string? Take()
    {
        try { if (!File.Exists(Waiting)) return null; var t = File.ReadAllText(Waiting); File.Delete(Waiting); return t; }
        catch (IOException) { return null; }
    }

    // ---- telling Windows, for this person only ----
    // Tests use a key of their own; any other copy with a data folder of its own leaves the links to the usual Foyer.
    static string? At => Environment.GetEnvironmentVariable("FOYER_LINKS") is { Length: > 0 } t ? @"Software\Classes\" + t : Environment.GetEnvironmentVariable("FOYER_DATA") == null ? @"Software\Classes\foyer" : null;
    static string Command => $"\"{Environment.ProcessPath}\" --link \"%1\"";
    static bool Mine(string at) { using var c = Registry.CurrentUser.OpenSubKey(at + @"\shell\open\command"); return c?.GetValue(null) as string == Command; }
    public static void Register(bool on)
    {
        try
        {
            if (At is not { } at || Mine(at) == on) return;
            if (!on) { Registry.CurrentUser.DeleteSubKeyTree(at, false); return; }
            using var k = Registry.CurrentUser.CreateSubKey(at);
            k.SetValue(null, "URL:Foyer"); k.SetValue("URL Protocol", "");
            using var icon = k.CreateSubKey("DefaultIcon"); icon.SetValue(null, $"\"{Environment.ProcessPath}\",0");
            using var c = k.CreateSubKey(@"shell\open\command"); c.SetValue(null, Command);
        }
        catch (Exception e) when (e is UnauthorizedAccessException or IOException or System.Security.SecurityException) { Store.Log("links: " + e.Message); }
    }
}
