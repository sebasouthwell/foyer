using System.IO;
using System.Net.Http;
using System.Security.Cryptography;
using System.Text.Json;
using System.Text.RegularExpressions;
namespace Foyer;

/// <summary>
/// Parts of Foyer that not everyone wants, and that are only downloaded when someone asks for them. They come with each release on GitHub,
/// beside the installer. extras.json, which the release puts in Foyer, says what there is and holds each one's fingerprint, so
/// nothing else is ever taken for it. Once here, an extra is a module like any other that was added (Imports.cs).
/// </summary>
public static class Extras
{
    public sealed record Extra(string Id, string Name, string Version, string Description, string File, long Size, string Sha256);
    public static List<Extra> All { get; private set; } = Read(Path.Combine(AppContext.BaseDirectory, "extras.json"));
    static readonly HttpClient Http = new() { Timeout = TimeSpan.FromMinutes(5) };
    static string? _getting;

    internal static List<Extra> Read(string file)
    {
        try
        {
            if (!File.Exists(file)) return [];
            return [.. (JsonSerializer.Deserialize<List<Extra>>(File.ReadAllText(file), Store.Json) ?? []).Where(x => Regex.IsMatch(x.Id ?? "", "^[a-z0-9][a-z0-9-]{0,40}$") && Regex.IsMatch(x.File ?? "", @"^[a-z0-9][a-z0-9.-]{0,60}\.zip$")
                && Regex.IsMatch(x.Version ?? "", @"^\d{1,4}\.\d{1,4}\.\d{1,4}$") && Regex.IsMatch(x.Sha256 ?? "", "^[0-9a-f]{64}$") && x.Size is > 0 and < 25_000_000)];
        }
        catch (Exception e) when (e is JsonException or IOException or UnauthorizedAccessException) { Store.Log("extras: " + e.Message); return []; }
    }

    static string Folder(string id) => "_foyer." + id; // nobody on GitHub can have this name
    static Imports.App? Have(string id) => Imports.All.SelectMany(i => i.Apps).FirstOrDefault(a => a.Id == id);
    /// <summary>For the screens: each one, and the version that is here already.</summary>
    public static object List(IEnumerable<Module> on) => All.Select(x => { var have = Have(x.Id)?.Version; return new { x.Id, x.Name, description = Say(x.Description), x.Version, x.Size, have, newer = have != null && Version.Parse(x.Version) > Version.Parse(have), on = on.Any(m => m.Id == x.Id && m.Manifest.Version == have), getting = _getting == x.Id }; }).ToList();

    /// <summary>Downloads one, checks it and puts it in place.</summary>
    public static Task Get(string id, Action changed) => Get(id, changed, default);

    /// <summary>After an update of Foyer, the extras that were added before are brought along, before anything of them is loaded. Without an
    /// answer within a few seconds Foyer starts with the older ones, and the bell offers the newer as before. Not when looking for updates is off.</summary>
    public static void Along()
    {
        var late = All.Where(x => Have(x.Id)?.Version is { } have && Version.Parse(x.Version) > Version.Parse(have)).ToList();
        if (late.Count == 0 || !Store.LooksForUpdates()) return;
        using var stop = new CancellationTokenSource(TimeSpan.FromSeconds(6));
        foreach (var x in late)
        {
            var before = Imports.Mark();
            try { Task.Run(() => Get(x.Id, () => { }, stop.Token)).GetAwaiter().GetResult(); Imports.InUse(before); Store.Log($"extra {x.Id}: {x.Version} came along"); }
            catch (Exception e) when (e is HttpRequestException or OperationCanceledException or IOException or UnauthorizedAccessException or InvalidDataException) { Store.Log($"extra {x.Id}: {e.Message}"); }
        }
    }

    static async Task Get(string id, Action changed, CancellationToken stop)
    {
        if (_getting != null || All.Find(x => x.Id == id) is not { } x) return;
        _getting = id; changed();
        try
        {
            var from = Environment.GetEnvironmentVariable("FOYER_GITHUB") is { } t && Uri.TryCreate(t, UriKind.Absolute, out var u) && u.IsLoopback ? t.TrimEnd('/') : "https://github.com";
            using var r = await Http.GetAsync($"{from}/{Updates.Repository}/releases/download/v{Updates.Version}/{x.File}", HttpCompletionOption.ResponseHeadersRead, stop);
            r.EnsureSuccessStatusCode();
            await using var s = await r.Content.ReadAsStreamAsync(stop);
            var all = new MemoryStream(); var part = new byte[81920];
            for (int n; (n = await s.ReadAsync(part, stop)) > 0;) { if (all.Length + n > x.Size) throw new InvalidDataException(Say("The download does not match the one on GitHub, so it was thrown away. Try again.")); all.Write(part, 0, n); }
            if (Convert.ToHexString(SHA256.HashData(all.ToArray())).ToLowerInvariant() != x.Sha256) throw new InvalidDataException(Say("The download does not match the one on GitHub, so it was thrown away. Try again."));
            var found = await Task.Run(() => Imports.LookAtOwn(all, Folder(id)));
            if (found.Apps is not [{ } app] || app.Id != id) throw new InvalidDataException(Say("There is nothing for Foyer in that."));
            Imports.Add(found.Id, found.Commit);
        }
        finally { _getting = null; changed(); }
    }
}
