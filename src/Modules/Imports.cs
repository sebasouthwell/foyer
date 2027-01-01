using System.IO;
using System.IO.Compression;
using System.Net.Http;
using System.Text.Json;
using System.Text.RegularExpressions;
namespace Foyer;

/// <summary>
/// Services, modules and skins added from a GitHub repository or a file, kept in the data folder under imports/{owner}.{repo}/. A repository
/// is laid out like Foyer itself: services/{id}/, modules/{id}/ and skins/{id}/, each with a
/// foyer.json (docs/app-standard.md); a module also has one built .dll.
/// Adding takes two steps, so that people see what is in it first: Look downloads and checks, Add puts it in place. Nothing
/// from it runs before Add and a restart, and it never updates by itself: what was looked at is what runs. Watch only says when there is
/// something newer. Being in the data folder, all of this is left alone when Foyer itself is updated.
/// </summary>
public static class Imports
{
    /// <param name="Program">Whether it is a program (a module or extension) and not only a description of a site.</param>
    /// <param name="Uses">What it says it uses, in words.</param>
    public record App(string Id, string Kind, string Name, string Version, string Description, string? Author, bool Program, string[] Uses, string[] Hosts);
    /// <param name="Url">Where to look for a newer one; empty when it came from a file.</param>
    public record Import(string Id, string Url, string From, string Commit, DateTime Added, App[] Apps);

    public static readonly string Folder = Path.Combine(Store.DataDir, "imports");
    static readonly string Waiting = Path.Combine(Store.DataDir, "imports-new");
    const long MaxZip = 25_000_000, MaxFiles = 100_000_000;
    static readonly HttpClient Http = new() { Timeout = TimeSpan.FromSeconds(60) };
    static readonly Regex Name = new("^[a-z0-9][a-z0-9-]{0,40}$");
    static Import? _looked;

    /// <summary>What is in place. Those added or removed since Foyer started take effect the next time.</summary>
    public static List<Import> All { get; private set; } = Read();
    static string AtStart = Mark();
    /// <summary>What was just added is in use already, so it needs no restart.</summary>
    public static void InUse(string before) { if (before == AtStart) AtStart = Mark(); }
    public static bool NeedsRestart => Mark() != AtStart;
    public static string Mark() => string.Join('|', All.Where(i => i.Apps.Any(a => a.Kind != "skin")).Select(i => i.Id + i.Commit).Order()); // skins need no restart

    static List<Import> Read()
    {
        var all = new List<Import>();
        foreach (var dir in Directory.Exists(Folder) ? Directory.GetDirectories(Folder) : [])
            try { all.Add(JsonSerializer.Deserialize<Import>(File.ReadAllText(Path.Combine(dir, "import.json")), Store.Json)! with { Id = Path.GetFileName(dir) }); }
            catch (Exception e) { Store.Log($"import {Path.GetFileName(dir)} left out: {e.Message}"); }
        return all;
    }

    /// <summary>Why something added is not being used, by the name of its folder. Found out when it is read.</summary>
    public static readonly System.Collections.Concurrent.ConcurrentDictionary<string, string> Trouble = new();
    /// <summary>Newer versions of what was added: the import, the app, its version, and the Foyer it needs if this one is too old.</summary>
    public record New(string Import, string App, string Version, string? Needs);
    public static List<New> News { get; private set; } = [];

    /// <summary>Reads the foyer.json of every app that came from GitHub and notes the ones with a higher version. Downloads nothing else.</summary>
    public static async Task Watch()
    {
        var test = Environment.GetEnvironmentVariable("FOYER_GITHUB") is { } t && Uri.TryCreate(t, UriKind.Absolute, out var u) && u.IsLoopback ? t.TrimEnd('/') : null;
        var news = new List<New>();
        foreach (var i in All.Where(i => i.Url.StartsWith("https://github.com/")))
        {
            var at = i.Url["https://github.com/".Length..].Split("/tree/", 2);
            var root = $"{test ?? "https://raw.githubusercontent.com"}/{at[0]}/{(at.Length > 1 ? at[1] : "HEAD")}/";
            foreach (var a in i.Apps)
                try
                {
                    // One app alone may have its foyer.json at the top of the repository.
                    foreach (var path in new[] { $"{Manifest.FolderOf(a.Kind)}/{a.Id}/foyer.json", "foyer.json" })
                    {
                        using var r = await Http.GetAsync(root + path);
                        if (r.StatusCode == System.Net.HttpStatusCode.NotFound) continue;
                        r.EnsureSuccessStatusCode();
                        if (r.Content.Headers.ContentLength > 200_000) break;
                        using var j = JsonDocument.Parse(await r.Content.ReadAsStringAsync(), new() { CommentHandling = JsonCommentHandling.Skip, AllowTrailingCommas = true });
                        string S(string k) => j.RootElement.TryGetProperty(k, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString()! : "";
                        bool Is(string v) => Regex.IsMatch(v, @"^\d{1,4}\.\d{1,4}\.\d{1,4}$");
                        if (S("id") == a.Id && Is(S("version")) && Is(a.Version) && Version.Parse(S("version")) > Version.Parse(a.Version))
                            news.Add(new(i.Id, a.Name, S("version"), Is(S("needs")) && !Updates.AtLeast(S("needs")) ? S("needs") : null));
                        break;
                    }
                }
                catch (Exception e) when (e is HttpRequestException or TaskCanceledException or JsonException or InvalidOperationException) { Store.Log($"newer {a.Id}: {e.Message}"); }
        }
        News = news;
    }

    /// <summary>The folders called services or modules in every import.</summary>
    public static IEnumerable<string> Folders(string kind) => All.Select(i => Path.Combine(Folder, i.Id, kind)).Where(Directory.Exists).SelectMany(Directory.GetDirectories).ToList();

    public static async Task<Import> Look(string address)
    {
        var at = Regex.Match(address.Trim(), @"^(?:https://)?(?:www\.)?github\.com/([A-Za-z0-9-]{1,39})/([A-Za-z0-9._-]{1,100}?)(?:\.git)?(?:/tree/([A-Za-z0-9._/-]{1,100}))?/?$");
        if (!at.Success || at.Groups[2].Value.Trim('.') == "" || at.Groups[3].Value.Contains("..")) throw new InvalidDataException(Say("That is not the address of a GitHub repository. It looks like https://github.com/name/repository"));
        var (owner, repo) = (at.Groups[1].Value, at.Groups[2].Value);
        var id = $"{owner}.{repo}".ToLowerInvariant();
        var from = Environment.GetEnvironmentVariable("FOYER_GITHUB") is { } t && Uri.TryCreate(t, UriKind.Absolute, out var u) && u.IsLoopback ? t.TrimEnd('/') : "https://codeload.github.com";
        using var zip = new MemoryStream();
        using (var r = await Http.GetAsync($"{from}/{owner}/{repo}/zip/{(at.Groups[3].Success ? at.Groups[3].Value : "HEAD")}", HttpCompletionOption.ResponseHeadersRead))
        {
            if (r.StatusCode == System.Net.HttpStatusCode.NotFound) throw new InvalidDataException(Say("GitHub has no such repository, or it is private."));
            r.EnsureSuccessStatusCode();
            await using var s = await r.Content.ReadAsStreamAsync();
            var part = new byte[81920];
            for (int n; (n = await s.ReadAsync(part)) > 0;)
            {
                if (zip.Length + n > MaxZip) throw new InvalidDataException(Say("That repository is too big to be made for Foyer."));
                zip.Write(part, 0, n);
            }
        }
        var place = $"https://github.com/{owner}/{repo}{(at.Groups[3].Success ? "/tree/" + at.Groups[3].Value : "")}";
        return await Task.Run(() => Unzip(zip, id, place, place["https://github.com/".Length..], true));
    }

    /// <summary>A .zip, or the foyer.json of a folder, chosen on this PC.</summary>
    public static Task<Import> LookAtFile(string file) => Task.Run(() =>
    {
        // Nobody on GitHub can have this name, since it starts with an underscore.
        string Id(string name) => "_pc." + Regex.Replace(name.ToLowerInvariant(), "[^a-z0-9-]+", "-").Trim('-');
        if (Path.GetFileName(file).Equals("foyer.json", StringComparison.OrdinalIgnoreCase))
        {
            var dir = Path.GetDirectoryName(Path.GetFullPath(file))!;
            var all = new DirectoryInfo(dir).EnumerateFiles("*", new EnumerationOptions { RecurseSubdirectories = true, MaxRecursionDepth = 4 }).Take(2000)
                .Select(f => (Path.GetRelativePath(dir, f.FullName).Replace('\\', '/'), f.Length, (Action<string>)(to => f.CopyTo(to, true)))).ToList();
            return Unpack(all, Id(Path.GetFileName(dir)), "", Path.GetFileName(dir), null);
        }
        if (new FileInfo(file).Length > MaxZip) throw new InvalidDataException(Say("That file is too big to be made for Foyer."));
        return Unzip(new MemoryStream(File.ReadAllBytes(file)), Id(Path.GetFileNameWithoutExtension(file)), "", Path.GetFileName(file), false);
    });

    /// <summary>An extra of Foyer's own, whose fingerprint has been checked.</summary>
    internal static Import LookAtOwn(MemoryStream zip, string id) => Unzip(zip, id, "", "Foyer", false);

    static Import Unzip(MemoryStream file, string id, string url, string from, bool github)
    {
        ZipArchive zip;
        try { zip = new(file); } catch (InvalidDataException) { throw new InvalidDataException(Say("That is not a zip file.")); }
        using (zip) return Unpack([.. zip.Entries.Where(e => e.Name != "").Select(e => (e.FullName.Replace('\\', '/'), e.Length, (Action<string>)(to => e.ExtractToFile(to, true))))], id, url, from,
            github && Regex.IsMatch(zip.Comment, "^[0-9a-f]{40}$") ? zip.Comment : null);
    }

    static readonly string[] Kinds = ["services", "modules", "skins"];

    static Import Unpack(List<(string Path, long Length, Action<string> Extract)> files, string id, string url, string from, string? commit)
    {
        _looked = null;
        if (Directory.Exists(Waiting)) Directory.Delete(Waiting, true);
        // Everything may sit in one folder, as GitHub and most zip programs do. A single app may also come without its services/, modules/ or skins/.
        var paths = files.Select(f => f.Path.Split('/')).ToList();
        var skip = paths.Any(p => p.Length > 2 && Kinds.Contains(p[0]) || p is ["foyer.json"]) ? 0 : 1;
        string[]? single = null;
        if (!paths.Any(p => p.Length > skip + 2 && Kinds.Contains(p[skip])) && files.Find(f => f.Path.Split('/') is var p && p.Length == skip + 1 && p[skip] == "foyer.json") is { Path: { } } lone)
        {
            if (lone.Length > 200_000) throw new InvalidDataException(Say("Its foyer.json is too big."));
            Directory.CreateDirectory(Waiting);
            var temp = Path.Combine(Waiting, "lone.json");
            lone.Extract(temp);
            try { var o = System.Text.Json.Nodes.JsonNode.Parse(File.ReadAllText(temp)); single = [Manifest.FolderOf((string?)o?["kind"] ?? ""), (string?)o?["id"] ?? ""]; }
            catch (Exception e) when (e is JsonException or InvalidOperationException) { throw new InvalidDataException(Say("Its foyer.json could not be read.")); }
            File.Delete(temp);
        }
        long size = 0;
        foreach (var f in files)
        {
            // Only what Foyer uses is taken; the rest, such as source code, is not.
            var parts = f.Path.Split('/');
            if (parts.Length <= skip) continue;
            string[] p = [.. single ?? [], .. parts[skip..]];
            if (p.Length < 3 || !Name.IsMatch(p[1]) || p.Any(x => x is "" or "." or ".." || x.IndexOfAny(Path.GetInvalidFileNameChars()) >= 0)) continue;
            var wanted = p.Length == 3 && p[2] == "foyer.json" || p.Length == 4 && p[2] == "languages" && Words.FileName().IsMatch(p[3]) || p[0] switch
            {
                "services" => p.Length == 3 && p[2] is "player.js" or "episodes.js",
                "modules" => p[2] == "ui" && p.Length > 3 || p.Length == 3 && p[2].EndsWith(".dll", StringComparison.OrdinalIgnoreCase),
                "skins" => p.Length == 3 && Skin.Allowed(p[2]),
                _ => false,
            };
            if (!wanted || !Kinds.Contains(p[0])) continue;
            if ((size += f.Length) > MaxFiles) throw new InvalidDataException(Say("That is too big to be made for Foyer."));
            var to = Path.GetFullPath(Path.Combine([Waiting, .. p]));
            if (!to.StartsWith(Waiting + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase)) continue;
            Directory.CreateDirectory(Path.GetDirectoryName(to)!);
            f.Extract(to);
        }
        string[] In(string kind) => Directory.Exists(Path.Combine(Waiting, kind)) ? Directory.GetDirectories(Path.Combine(Waiting, kind)) : [];

        // Nothing may take the place of what is already here, above all not the site of a service people are signed in to.
        var others = Services.All.Where(s => s.From != id).ToList();
        var services = In("services").Select(Service.Read).ToList();
        foreach (var s in services)
            if (others.Find(o => s.Clashes(o)) is { } o) throw new InvalidDataException(Say($"It has a service for {s.Hosts[0]}, but Foyer already has {o.Name} there."));
        var modules = In("modules").Select(Manifest.Read).ToList();
        foreach (var m in modules)
        {
            // Its code is not started here: whether it keeps to what it declares shows when Foyer next opens.
            var dlls = Directory.GetFiles(Path.Combine(Waiting, "modules", m.Id), "*.dll").Length;
            if (dlls != 1) throw new InvalidDataException(dlls == 0 ? Say($"{m.Name} is not built. It needs its .dll beside foyer.json.") : Say($"{m.Name} has more than one .dll."));
            if (Module.BuiltIn.Contains(m.Id) || All.Any(i => i.Id != id && i.Apps.Any(a => a.Program && a.Id == m.Id))) throw new InvalidDataException(Say($"Foyer already has the module {m.Id}."));
        }
        var skins = In("skins").Select(Manifest.Read).ToList();
        if (skins.Find(s => Skins.All().Any(x => x.It.Id == s.Id && !x.Dir.StartsWith(Path.Combine(Folder, id) + Path.DirectorySeparatorChar))) is { } worn) throw new InvalidDataException(Say($"Foyer already has the skin {worn.Name}."));
        if (services.Count + modules.Count + skins.Count == 0) throw new InvalidDataException(Say("There is nothing for Foyer in that."));
        App Describe(Manifest m) => new(m.Id, m.Kind, m.Name, m.Version, m.Description, m.Author, m.Class != null, [.. m.Needs.Select(u => Manifest.Uses[u].Says)], m.Service?.Hosts ?? []);
        // Without a commit to go by, the files themselves tell one version from another.
        commit ??= Convert.ToHexString(System.Security.Cryptography.SHA256.HashData([.. Directory.GetFiles(Waiting, "*", SearchOption.AllDirectories).Order(StringComparer.Ordinal).SelectMany(File.ReadAllBytes)]))[..40].ToLowerInvariant();
        return _looked = new(id, url, from, commit, DateTime.UtcNow, [.. In("services").Select(Manifest.Read).Concat(modules).Concat(skins).Select(Describe)]);
    }

    /// <summary>Puts in place what was last looked at, if it is this one.</summary>
    public static void Add(string id, string commit)
    {
        if (_looked is not { } it || it.Id != id || it.Commit != commit || !Directory.Exists(Waiting)) throw new InvalidDataException(Say("Look at it again first."));
        File.WriteAllText(Path.Combine(Waiting, "import.json"), JsonSerializer.Serialize(it, Store.Json));
        Remove(id);
        Directory.CreateDirectory(Folder);
        Directory.Move(Waiting, Path.Combine(Folder, id));
        foreach (var a in it.Apps) Trouble.TryRemove(a.Id, out _);
        _looked = null;
        All = Read();
    }

    public static void Remove(string id)
    {
        if (All.Find(i => i.Id == id) is not { } old) return;
        Directory.Delete(Path.Combine(Folder, old.Id), true);
        News = [.. News.Where(n => n.Import != id)];
        All = Read();
    }
}
