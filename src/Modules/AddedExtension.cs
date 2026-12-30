using System.IO;
using System.IO.Compression;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using Microsoft.Web.WebView2.Core;
namespace Foyer;

/// <summary>
/// Any Chromium extension the user adds in Settings: from a browser on this PC, or a .crx, .zip or unpacked folder. Foyer
/// keeps a copy of its own in the data folder. Its toolbar menu (popup), side panel or options page opens beside the page.
/// </summary>
public class AddedExtension : ExtensionModule
{
    public record Found(string Id, string Name, string Version, string? Icon, string From, string[] Can, bool Menu, string? Have);

    static string Root => Path.Combine(Store.DataDir, "extensions");
    static string Waiting => Path.Combine(Root, "_looked");
    const long MaxSize = 200_000_000; const int MaxFiles = 20_000;
    static Found? _looked;

    readonly string _dir;
    readonly string? _menu, _options;
    double _width = 380;

    AddedExtension(string dir)
    {
        _dir = Path.Combine(dir, "files");
        var m = Read(_dir);
        var id = Path.GetFileName(dir);
        (_menu, _options) = Pages(m);
        Declare(new Manifest { Id = "ext-" + id, Kind = "extension", Name = Text(m, "name", _dir), Version = (string?)m["version"] ?? "", Settings = new() { ["ext_" + id] = JsonValue.Create(true) } }, "", null);
    }

    public string Key => Id[4..];
    public string Version => Manifest.Version;
    public override string Switch => "ext_" + Key;
    public override string Short => Name[..Math.Min(2, Name.Length)];
    public override bool HasPanel => _menu != null;
    public override bool AnySite => true;
    public override string? OptionsPage => _options;
    public override string? PanelScript => Shim;
    public override double PanelWidth => _width;
    public override string PanelButton => Name;
    public override object? Status => new { extension = true, added = true, key = Key, name = Name, version = Version, @switch = Switch, state = State, icon = IconData, @short = Short, note = "", on = Array.Empty<string>(),
        width = PanelWidth, button = PanelButton, menu = HasPanel, options = _options != null };
    protected override Task<(string?, string?)> Find() => Task.FromResult<(string?, string?)>((_dir, null));
    protected override bool Mine(CoreWebView2BrowserExtension x) => x.Id == Known;
    protected override void Added(CoreWebView2BrowserExtension x) => File.WriteAllText(IdFile, x.Id);
    string IdFile => Path.Combine(Path.GetDirectoryName(_dir)!, "id.txt");
    string? Known => File.Exists(IdFile) ? File.ReadAllText(IdFile) : null;
    public override string PanelPage(string site) => WithSite(_menu!, site);
    public static string WithSite(string page, string site) => page.Contains('?') || page.Contains('#') ? page : page + "?foyer=" + Uri.EscapeDataString(site);
    /// <summary>A menu says how wide it wants to be by what is in it.</summary>
    public bool Fit(double wants) { var w = Math.Clamp(wants, 340, 600); if (Math.Abs(w - _width) < 8) return false; _width = w; return true; }

    // ---- those that are here ----
    public static IEnumerable<AddedExtension> All()
    {
        if (!Directory.Exists(Root)) yield break;
        foreach (var d in Directory.GetDirectories(Root).Where(d => d != Waiting))
        {
            AddedExtension? x = null;
            try { x = new(d); } catch (Exception e) { Store.Log($"extension {Path.GetFileName(d)} left out: {e.Message}"); }
            if (x != null) yield return x;
        }
    }

    /// <summary>Puts the one last looked at in place. The caller starts it.</summary>
    public static AddedExtension Keep(string id)
    {
        if (_looked is not { } f || f.Id != id || !Directory.Exists(Waiting)) throw new InvalidDataException(Say("Look at it again first."));
        var to = Path.Combine(Root, id);
        Directory.CreateDirectory(to);
        if (Directory.Exists(Path.Combine(to, "files"))) Directory.Delete(Path.Combine(to, "files"), true);
        Directory.Move(Path.Combine(Waiting, "files"), Path.Combine(to, "files"));
        _looked = null;
        return new(to);
    }

    public async Task Remove()
    {
        foreach (var x in (await Host.Profile.GetBrowserExtensionsAsync()).Where(Mine)) await x.RemoveAsync();
        Directory.Delete(Path.GetDirectoryName(_dir)!, true);
    }

    // ---- looking at one ----
    static readonly (string Name, string Path)[] Browsers = [("Chrome", @"Google\Chrome\User Data"), ("Edge", @"Microsoft\Edge\User Data"), ("Brave", @"BraveSoftware\Brave-Browser\User Data")];

    static IEnumerable<(string Id, string Browser, string Dir, Version Version)> Installed()
    {
        var local = Environment.GetEnvironmentVariable("FOYER_BROWSERS") ?? Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
        return from b in Browsers
               let data = Path.Combine(local, b.Path)
               where Directory.Exists(data)
               from profile in Directory.GetDirectories(data)
               let all = Path.Combine(profile, "Extensions")
               where Directory.Exists(all)
               from x in Directory.GetDirectories(all)
               let id = Path.GetFileName(x)
               where id.Length == 32 && id.All(c => c is >= 'a' and <= 'p')
               from v in Directory.GetDirectories(x)
               where File.Exists(Path.Combine(v, "manifest.json"))
               select (id, b.Name, v, System.Version.TryParse(Path.GetFileName(v).Replace('_', '.'), out var n) ? n : new Version(0, 0));
    }

    /// <summary>What the browsers on this PC have, without those that cannot work here.</summary>
    public static List<Found> InBrowsers(IReadOnlySet<string> not)
    {
        var all = new List<Found>();
        foreach (var x in Installed().Where(x => !not.Contains(x.Id)).GroupBy(x => x.Id).Select(g => g.MaxBy(x => x.Version)))
            try { all.Add(Describe(x.Dir, x.Id, x.Browser)); }
            catch (Exception e) when (e is InvalidDataException or IOException or UnauthorizedAccessException or JsonException or InvalidOperationException) { } // a theme, or one for older browsers
        return [.. all.OrderBy(f => f.Name, StringComparer.CurrentCultureIgnoreCase)];
    }

    public static Found LookInBrowser(string id)
    {
        var x = Installed().Where(x => x.Id == id).OrderByDescending(x => x.Version).FirstOrDefault();
        return x.Dir == null ? throw new InvalidDataException(Say("That browser no longer has it.")) : Take(FromFolder(x.Dir), id, x.Browser);
    }

    public static Found LookAtFile(string file)
    {
        var name = Path.GetFileName(file);
        if (name.Equals("manifest.json", StringComparison.OrdinalIgnoreCase)) { var dir = Path.GetDirectoryName(file)!; return Take(FromFolder(dir), null, Path.GetFileName(dir)); }
        if (new FileInfo(file).Length > MaxSize) throw new InvalidDataException(Say("That file is too big."));
        var bytes = File.ReadAllBytes(file);
        // A .crx is a zip with a signature in front.
        var start = 0L;
        if (bytes.Length > 16 && Encoding.ASCII.GetString(bytes, 0, 4) == "Cr24")
            start = BitConverter.ToUInt32(bytes, 4) == 2 ? 16L + BitConverter.ToUInt32(bytes, 8) + BitConverter.ToUInt32(bytes, 12) : 12L + BitConverter.ToUInt32(bytes, 8);
        if (start >= bytes.Length) throw new InvalidDataException(Say("That file is damaged."));
        ZipArchive zip;
        try { zip = new(new MemoryStream(bytes, (int)start, bytes.Length - (int)start)); } catch (InvalidDataException) { throw new InvalidDataException(Say("That is not an extension: choose a .crx, a .zip, or the manifest.json of a folder.")); }
        using (zip) return Take([.. zip.Entries.Where(e => e.Name != "").Select(e => (e.FullName.Replace('\\', '/'), e.Length, (Action<string>)(to => e.ExtractToFile(to, true))))], null, name);
    }

    static List<(string Path, long Length, Action<string> Copy)> FromFolder(string dir) =>
        [.. new DirectoryInfo(dir).EnumerateFiles("*", new EnumerationOptions { RecurseSubdirectories = true, AttributesToSkip = FileAttributes.ReparsePoint }).Take(MaxFiles + 1)
            .Select(f => (Path.GetRelativePath(dir, f.FullName).Replace('\\', '/'), f.Length, (Action<string>)(to => f.CopyTo(to, true))))];

    static Found Take(List<(string Path, long Length, Action<string> Copy)> files, string? id, string from)
    {
        _looked = null;
        var main = files.Where(f => f.Path.Split('/')[^1] == "manifest.json").MinBy(f => f.Path.Count(c => c == '/')).Path ?? throw new InvalidDataException(Say("There is no extension in it: it has no manifest.json."));
        var top = main[..^"manifest.json".Length];
        files = [.. files.Where(f => f.Path.StartsWith(top))];
        if (files.Count > MaxFiles || files.Sum(f => f.Length) > MaxSize) throw new InvalidDataException(Say("That is too big for an extension."));
        if (Directory.Exists(Waiting)) Directory.Delete(Waiting, true);
        var root = Path.GetFullPath(Path.Combine(Waiting, "files")) + Path.DirectorySeparatorChar;
        foreach (var f in files)
        {
            var rel = f.Path[top.Length..];
            if (rel.StartsWith("_metadata/")) continue; // the store's signature, which an unpacked extension may not have
            var to = Path.GetFullPath(Path.Combine(root, rel));
            if (!to.StartsWith(root, StringComparison.OrdinalIgnoreCase)) throw new InvalidDataException(Say("That file has unsafe paths in it."));
            Directory.CreateDirectory(Path.GetDirectoryName(to)!);
            f.Copy(to);
        }
        var m = Read(root);
        id ??= "x" + Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes((string?)m["key"] ?? Text(m, "name", root))))[..15].ToLowerInvariant();
        var found = Describe(root, id, from);
        // Pressing a toolbar button would give an extension with "activeTab" the page on screen. There is no such button here, so the copy may
        // always reach pages; Describe says so before it is added.
        if (Asks(m, "permissions").Contains("activeTab"))
        {
            var hosts = m["host_permissions"] as JsonArray ?? [];
            if (!hosts.Any(h => (string?)h is "*://*/*" or "<all_urls>")) hosts.Add("*://*/*");
            m["host_permissions"] = hosts.DeepClone();
        }
        m.Remove("update_url");
        File.WriteAllText(Path.Combine(root, "manifest.json"), m.ToJsonString(new JsonSerializerOptions { WriteIndented = true }));
        return _looked = found;
    }

    static JsonObject Read(string dir)
    {
        JsonObject? m;
        try { m = JsonNode.Parse(File.ReadAllText(Path.Combine(dir, "manifest.json")), null, new JsonDocumentOptions { CommentHandling = JsonCommentHandling.Skip, AllowTrailingCommas = true }) as JsonObject; }
        catch (JsonException) { throw new InvalidDataException(Say("Its manifest.json could not be read.")); }
        if (m == null) throw new InvalidDataException(Say("Its manifest.json could not be read."));
        if (m["theme"] != null || m["app"] != null) throw new InvalidDataException(Say("That is a browser theme or app, not an extension."));
        if (m["manifest_version"] is not JsonValue v || !v.TryGetValue(out int n) || n < 3) throw new InvalidDataException(Say("It was made for older browsers (Manifest V2), which no longer run it."));
        return m;
    }

    static string[] Asks(JsonObject m, string field) => m[field] is JsonArray a ? [.. a.OfType<JsonValue>().Select(x => x.TryGetValue(out string? s) ? s : null).OfType<string>()] : [];

    static (string? Menu, string? Options) Pages(JsonObject m)
    {
        var options = (string?)(m["options_ui"] as JsonObject)?["page"] ?? (string?)m["options_page"];
        var menu = (string?)(m["action"] as JsonObject)?["default_popup"] ?? (string?)(m["side_panel"] as JsonObject)?["default_path"];
        static string? Clean(string? p) => string.IsNullOrWhiteSpace(p) || p.Contains("://") ? null : p.TrimStart('/');
        (menu, options) = (Clean(menu), Clean(options));
        return (menu ?? options, menu == null ? null : options);
    }

    static Found Describe(string dir, string id, string from)
    {
        var m = Read(dir);
        var asks = Asks(m, "permissions");
        var scripts = (m["content_scripts"] as JsonArray)?.OfType<JsonObject>().SelectMany(c => Asks(c, "matches")) ?? [];
        var sites = Asks(m, "host_permissions").Concat(scripts).Select(p => p == "<all_urls>" ? "*" : p.Split("://") is [_, var rest] ? rest.Split('/')[0] : null).OfType<string>()
            .Select(h => h.StartsWith("*.") ? h[2..] : h).Select(h => h.StartsWith("www.") ? h[4..] : h).Distinct().ToList();
        var can = new List<string>();
        if (sites.Contains("*") || asks.Contains("activeTab")) can.Add(Say("Read and change every page you open in Foyer, services you are signed in to included"));
        else if (sites.Count > 0) can.Add(sites.Count > 6 ? Say($"Read and change pages on {string.Join(", ", sites.Take(6))} and {sites.Count - 6} more") : Say($"Read and change pages on {string.Join(", ", sites)}"));
        foreach (var (ask, says) in new[] { ("cookies", Later("Read sign-in cookies of those sites")), ("webRequest", Later("See what those pages load")), ("declarativeNetRequest", Later("Block or change what pages load")), ("tabs", Later("See the addresses of the pages you open")),
            ("history", Later("Read browsing history")), ("downloads", Later("Download files")), ("clipboardRead", Later("Read what you copied")), ("nativeMessaging", Later("Talk to other programs on this PC")), ("debugger", Later("Control pages completely")), ("proxy", Later("Send your traffic through another server")) })
            if (asks.Contains(ask) || ask == "declarativeNetRequest" && asks.Contains("declarativeNetRequestWithHostAccess")) can.Add(Say(says));
        string? have = null;
        try { if (Directory.Exists(Path.Combine(Root, id, "files"))) have = (string?)Read(Path.Combine(Root, id, "files"))["version"]; } catch (Exception e) when (e is IOException or InvalidDataException) { }
        return new(id, Text(m, "name", dir), (string?)m["version"] ?? "", Icon(dir), from, [.. can], Pages(m).Menu != null, have);
    }

    /// <summary>A name may be kept with the translations, as __MSG_name__.</summary>
    static string Text(JsonObject m, string field, string dir)
    {
        var t = ((string?)m[field] ?? "").Trim();
        if (t.StartsWith("__MSG_") && t.EndsWith("__") && t.Length > 8)
        {
            var key = t[6..^2]; t = "";
            foreach (var l in new[] { "en_GB", "en", "en_US", (string?)m["default_locale"] })
                try
                {
                    var file = Path.Combine(dir, "_locales", Path.GetFileName(l ?? "en"), "messages.json");
                    if (!File.Exists(file)) continue;
                    var all = JsonNode.Parse(File.ReadAllText(file), null, new JsonDocumentOptions { CommentHandling = JsonCommentHandling.Skip, AllowTrailingCommas = true }) as JsonObject;
                    t = ((string?)(all?.FirstOrDefault(k => k.Key.Equals(key, StringComparison.OrdinalIgnoreCase)).Value as JsonObject)?["message"] ?? "").Trim();
                    if (t != "") break;
                }
                catch (JsonException) { }
        }
        return t == "" ? "Extension" : t.Length > 60 ? t[..59] + "…" : t;
    }

    // Each view is a window of its own here, so "the active tab" has to mean the page on screen, and opening a tab goes through Foyer.
    const string Shim = """
    if (location.protocol === 'chrome-extension:' && globalThis.chrome?.runtime) (() => {
      const given = new URLSearchParams(location.search).get('foyer');
      if (given != null) sessionStorage.foyerSite = given;
      const site = sessionStorage.foyerSite || '';
      const back = (p, cb) => { if (typeof cb === 'function') { p.then(cb); return; } return p; };
      const own = chrome.runtime.getManifest(), options = own.options_ui?.page || own.options_page;
      if (options) chrome.runtime.openOptionsPage = cb => { location.href = chrome.runtime.getURL(options); return back(Promise.resolve(), cb); };
      if (!chrome.tabs) return;
      const real = chrome.tabs.query.bind(chrome.tabs), hostOf = t => { try { return new URL(t.url || '').hostname; } catch { return ''; } };
      const query = async q => {
        if (!q?.active) return real(q || {});
        const all = (await real({})).filter(t => !/^(chrome|edge|about|devtools|chrome-extension):/.test(t.url || ''));
        const best = all.find(t => site && (hostOf(t) === site || hostOf(t).endsWith('.' + site))) || all.find(t => /^https?:/.test(t.url || '')) || all[0];
        return best ? [best] : real(q);
      };
      chrome.tabs.query = (q, cb) => back(query(q), cb);
      const go = (p, cb) => { if (p?.url) window.open(new URL(p.url, location.origin).href); return back(Promise.resolve({}), cb); };
      chrome.tabs.create = go;
      const update = chrome.tabs.update.bind(chrome.tabs);
      chrome.tabs.update = (a, b, c) => a !== null && typeof a === 'object' ? go(a, b) : update(a, b, c);
    })();
    """;
}
