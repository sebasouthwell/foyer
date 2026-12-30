using System.IO;
using System.Text.Json;
using System.Text.Json.Nodes;
using Microsoft.Web.WebView2.Core;
namespace Foyer;

/// <summary>
/// Prepares a private copy of the Teleparty extension already installed in the user's Chrome or Edge.
/// Teleparty expects a toolbar button, one window of tabs and a permission prompt; WebView2 has none of those, so the
/// copy gets a small shim and fixed access to the streaming sites instead of the "all sites" it would ask for.
/// </summary>
public class Teleparty : ExtensionModule
{
    const string StoreId = "oocalimimngaihdkbihfgmpkcpnmlaoa";
    static string Copy => Path.Combine(Store.DataDir, "teleparty");
    const int ShimVersion = 1;

    public override string Switch => "teleparty";
    public override string? BrowserId => StoreId;
    public override string Short => "Tp";
    public override string Note => Later("Watch together");
    public override string PanelButton => Later("Watch together");
    public override string[] On => ["netflix", "prime", "disney", "crunchyroll"];
    public override double PanelWidth => 334;
    protected override bool Mine(CoreWebView2BrowserExtension x) => x.Id == StoreId;
    protected override async Task<(string?, string?)> Find() =>
        await Task.Run(Prepare) is { } dir ? (dir, null) : (null, Later("Install Teleparty in Chrome or Edge first; Foyer uses that copy"));
    public override string PanelPage(string site) => $"{File.ReadAllText(Path.Combine(Copy, "foyer.popup"))}#{Uri.EscapeDataString(site)}";

    static string? FindInstalled()
    {
        var local = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
        return new[] { @"Google\Chrome\User Data", @"Microsoft\Edge\User Data", @"BraveSoftware\Brave-Browser\User Data" }
            .Select(b => Path.Combine(local, b)).Where(Directory.Exists)
            .SelectMany(b => Directory.GetDirectories(b)).Select(p => Path.Combine(p, "Extensions", StoreId)).Where(Directory.Exists)
            .SelectMany(p => Directory.GetDirectories(p)).Where(p => File.Exists(Path.Combine(p, "manifest.json")))
            .OrderByDescending(p => Version.TryParse(Path.GetFileName(p).Replace('_', '.'), out var v) ? v : new Version(0, 0)).FirstOrDefault();
    }

    /// <summary>Returns the folder to load, or null when Teleparty is not installed anywhere.</summary>
    static string? Prepare()
    {
        var src = FindInstalled();
        var stamp = Path.Combine(Copy, "foyer.stamp");
        var have = File.Exists(stamp) ? File.ReadAllText(stamp) : null;
        if (src == null) return have != null ? Copy : null;
        var want = $"{Path.GetFileName(src)}|{ShimVersion}";
        if (have == want) return Copy;

        if (Directory.Exists(Copy)) Directory.Delete(Copy, true);
        foreach (var f in Directory.EnumerateFiles(src, "*", SearchOption.AllDirectories))
        {
            var rel = Path.GetRelativePath(src, f);
            if (rel.StartsWith("_metadata")) continue; // store signature; an unpacked extension may not have it
            var to = Path.Combine(Copy, rel);
            Directory.CreateDirectory(Path.GetDirectoryName(to)!);
            File.Copy(f, to, true);
        }
        var mp = Path.Combine(Copy, "manifest.json");
        var m = JsonNode.Parse(File.ReadAllText(mp))!.AsObject();
        var worker = (string?)m["background"]?["service_worker"] ?? throw new InvalidOperationException("this Teleparty version is not supported");
        var popup = (string?)m["action"]?["default_popup"] ?? throw new InvalidOperationException("this Teleparty version is not supported");
        m.Remove("update_url");
        m.Remove("optional_host_permissions");
        m["host_permissions"] = new JsonArray([.. new[] { "netflix.com", "primevideo.com", "amazon.co.uk", "amazon.com", "disneyplus.com",
            "crunchyroll.com", "youtube.com", "teleparty.com" }.Select(h => (JsonNode)$"*://*.{h}/*")]);
        m["background"]!["service_worker"] = "foyer-worker.js";
        File.WriteAllText(mp, m.ToJsonString(new JsonSerializerOptions { WriteIndented = true }));
        File.WriteAllText(Path.Combine(Copy, "foyer-shim.js"), TabsShim);
        File.WriteAllText(Path.Combine(Copy, "foyer-worker.js"), $"importScripts('foyer-shim.js', '{worker}');\n");
        var pp = Path.Combine(Copy, popup);
        File.WriteAllText(pp, File.ReadAllText(pp).Replace("<head>", "<head><script src=\"/foyer-shim.js\"></script>"));
        File.WriteAllText(Path.Combine(Copy, "foyer.popup"), popup);
        File.WriteAllText(stamp, want);
        return Copy;
    }
}
