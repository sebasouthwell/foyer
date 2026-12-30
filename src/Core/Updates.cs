using System.IO;
using System.Net.Http;
using System.Reflection;
using System.Security.Cryptography;
using System.Text.Json;
using System.Text.RegularExpressions;
namespace Foyer;

/// <summary>
/// Which version this is, and newer ones from the project's releases on GitHub. Looking sends nothing but the request itself.
/// Nothing is downloaded or installed until the user asks for it, and only a file whose fingerprint matches GitHub's is run.
/// </summary>
public static class Updates
{
    public sealed record Found(string Version, string Notes, string Page, string Setup, long Size, string Sha256, DateTime? Released);

    static string? About(string key) => typeof(Updates).Assembly.GetCustomAttributes<AssemblyMetadataAttribute>().FirstOrDefault(a => a.Key == key)?.Value;
    public static readonly string Version = typeof(Updates).Assembly.GetCustomAttribute<AssemblyInformationalVersionAttribute>()!.InformationalVersion;
    /// <summary>The repository as owner/name, from Foyer.csproj, so that a fork looks at its own releases.</summary>
    /// <summary>Where to say thanks to whoever made this Foyer, or null.</summary>
    public static readonly string? Support = About("Support") is { } s && s.StartsWith("https://") ? s : null;
    public static readonly string Repository = About("Repository") is { } r && Uri.TryCreate(r, UriKind.Absolute, out var u) ? u.AbsolutePath.Trim('/') : "";
    /// <summary>Built with things of someone's own in it (there was a private.json). The public version would take those away.</summary>
    public static readonly bool Own = About("Own") == "yes";
    static readonly string? Test = Environment.GetEnvironmentVariable("FOYER_GITHUB") is { } t && Uri.TryCreate(t, UriKind.Absolute, out var x) && x.IsLoopback ? t.TrimEnd('/') : null;
    /// <summary>Put there by the installer, which leaves its uninstaller beside the program. Otherwise it was built by hand.</summary>
    public static bool Installed => File.Exists(Path.Combine(AppContext.BaseDirectory, "unins000.exe"));
    static string Folder => Path.Combine(Store.DataDir, "updates");

    /// <summary>Whether this Foyer is at least the version named.</summary>
    public static bool AtLeast(string version) => System.Version.Parse(Version) >= System.Version.Parse(version);

    static readonly HttpClient Http = Client();
    static HttpClient Client() { var c = new HttpClient { Timeout = TimeSpan.FromMinutes(20) }; c.DefaultRequestHeaders.UserAgent.ParseAdd("Foyer"); return c; }

    /// <summary>GitHub answers only so many questions an hour from one internet address, shared by everyone in a home.</summary>
    public sealed class Limited(DateTime until) : HttpRequestException("GitHub's hourly limit is used up until " + until.ToString("HH:mm")) { public string Clock => until.ToString("HH:mm"); }

    /// <summary>The latest release if it is newer than this one, or null. Throws if GitHub cannot be reached.</summary>
    public static async Task<Found?> Look()
    {
        using var wait = new CancellationTokenSource(TimeSpan.FromSeconds(20));
        // The releases page leads to the latest one and has no such limit, so the limited service is asked only when there is something newer.
        using (var page = await Http.GetAsync($"{Test ?? "https://github.com"}/{Repository}/releases/latest", HttpCompletionOption.ResponseHeadersRead, wait.Token))
            if (Regex.Match(page.RequestMessage?.RequestUri?.AbsolutePath ?? "", @"/releases/tag/v(\d{1,4}\.\d{1,4}\.\d{1,4})$") is { Success: true } at && System.Version.Parse(at.Groups[1].Value) <= System.Version.Parse(Version)) return null;
        using var r = await Http.GetAsync($"{Test ?? "https://api.github.com"}/repos/{Repository}/releases/latest", wait.Token);
        if (r.StatusCode == System.Net.HttpStatusCode.NotFound) return null; // no release yet
        if ((int)r.StatusCode is 403 or 429 && r.Headers.TryGetValues("X-RateLimit-Remaining", out var left) && left.First() == "0" && r.Headers.TryGetValues("X-RateLimit-Reset", out var reset) && long.TryParse(reset.First(), out var second) && second is > 0 and < 99999999999)
            throw new Limited(DateTimeOffset.FromUnixTimeSeconds(second).LocalDateTime.AddMinutes(1));
        r.EnsureSuccessStatusCode();
        return Read(await r.Content.ReadAsStringAsync(wait.Token));
    }
    static Found? Read(string json)
    {
        var j = JsonDocument.Parse(json).RootElement;
        string S(JsonElement e, string k) => e.TryGetProperty(k, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString()! : "";
        if (Regex.Match(S(j, "tag_name"), @"^v(\d{1,4}\.\d{1,4}\.\d{1,4})$") is not { Success: true } tag) return null;
        var version = tag.Groups[1].Value;
        if (System.Version.Parse(version) <= System.Version.Parse(Version)) return null;
        var page = $"https://github.com/{Repository}/releases/tag/v{version}"; var notes = S(j, "body"); if (notes.Length > 6000) notes = notes[..6000] + "…";
        DateTime? released = j.TryGetProperty("published_at", out var on) && on.ValueKind == JsonValueKind.String && on.TryGetDateTime(out var date) ? date : null;
        foreach (var a in j.GetProperty("assets").EnumerateArray())
        {
            // Only the installer of this very release, from this very repository, with a fingerprint to check it by.
            if (S(a, "name") != $"Foyer-Setup-{version}.exe") continue;
            var url = S(a, "browser_download_url"); var size = a.GetProperty("size").GetInt64(); var sha = S(a, "digest");
            if (!url.StartsWith($"{Test ?? "https://github.com"}/{Repository}/releases/download/v{version}/", StringComparison.OrdinalIgnoreCase) || size is < 1 or > 500_000_000 || !Regex.IsMatch(sha, "^sha256:[0-9a-f]{64}$")) break;
            return new(version, notes, page, url, size, sha[7..], released);
        }
        return new(version, notes, page, "", 0, "", released); // still worth telling, though it cannot be installed from here
    }

    /// <summary>Fetches the installer and checks it. Returns where it is.</summary>
    public static async Task<string> Download(Found f, Action<int> percent, CancellationToken stop)
    {
        Directory.CreateDirectory(Folder);
        foreach (var old in Directory.GetFiles(Folder)) File.Delete(old);
        var to = Path.Combine(Folder, $"Foyer-Setup-{f.Version}.exe"); var part = to + ".part";
        using (var r = await Http.GetAsync(f.Setup, HttpCompletionOption.ResponseHeadersRead, stop))
        {
            r.EnsureSuccessStatusCode();
            await using var from = await r.Content.ReadAsStreamAsync(stop); await using var file = File.Create(part);
            var buffer = new byte[1 << 17]; long got = 0; var said = -1;
            for (int n; (n = await from.ReadAsync(buffer, stop)) > 0;)
            {
                if ((got += n) > f.Size) break;
                await file.WriteAsync(buffer.AsMemory(0, n), stop);
                if ((int)(got * 100 / f.Size) is var p && p != said) percent(said = p);
            }
        }
        string sha; await using (var file = File.OpenRead(part)) sha = Convert.ToHexString(await SHA256.HashDataAsync(file, stop)).ToLowerInvariant();
        if (sha != f.Sha256) { File.Delete(part); throw new InvalidDataException(Say("The download does not match the one on GitHub, so it was thrown away. Try again.")); }
        File.Move(part, to, true);
        return to;
    }

    /// <summary>Starts the installer, which waits for this Foyer to close, puts the new one in the same place and opens it.</summary>
    public static void Install(string setup) => System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo(setup)
    { UseShellExecute = false, ArgumentList = { "/SILENT", "/SUPPRESSMSGBOXES", "/NORESTART", "/UPDATE=1", $"/PID={Environment.ProcessId}", $"/DIR={AppContext.BaseDirectory.TrimEnd('\\')}" } });
    /// <summary>The installer has done its work by the time Foyer opens again.</summary>
    public static void Tidy() { try { if (Directory.Exists(Folder)) Directory.Delete(Folder, true); } catch (Exception e) when (e is IOException or UnauthorizedAccessException) { } }
}
