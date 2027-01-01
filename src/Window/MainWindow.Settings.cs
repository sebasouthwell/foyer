using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using Microsoft.Web.WebView2.Core;
namespace Foyer;

// Changing settings, and signing out.
public partial class MainWindow
{
    // Foyer's own settings that its screens may change. Tokens, paired devices and the like have ways of their own.
    static readonly string[] FromScreens = ["autoRegion", "region", "hidden", "fullOnPlay", "links", "skipAds", "skipIntros", "nextEpisode", "preload", "youtubeKey", "groupSeries", "track", "options", "api", "apiPort", "remote", "controller", "updates", "welcomed", "look", "language"];

    async Task ChangeSettings(JsonObject change)
    {
        var s = _store.Settings;
        var node = JsonSerializer.SerializeToNode(s, Store.Json)!.AsObject();
        var modules = _modules.SelectMany(m => m.Settings).ToDictionary(d => d.Key, d => d.Value.GetValueKind());
        foreach (var (k, v) in change)
            if (modules.TryGetValue(k, out var kind) ? Plain(v?.GetValueKind()) == Plain(kind) : FromScreens.Contains(k)) node[k] = v?.DeepClone();
        static JsonValueKind? Plain(JsonValueKind? k) => k == JsonValueKind.False ? JsonValueKind.True : k; // both are switches
        var next = node.Deserialize<Settings>(Store.Json)!;
        if (next.ApiPort is < 1024 or > 65535) next.ApiPort = s.ApiPort;
        if (!Regex.IsMatch(next.Region, "^[A-Z]{2}$")) next.Region = s.Region;
        next.Look = (next.Look ?? new()).Clean();
        if (change.ContainsKey("newToken")) next.ApiToken = Settings.NewToken();
        _store.Settings = next;
        _store.Save();
        // The screens see that the language is another one, and load again.
        if (change.ContainsKey("language") && Words.Use(next.Language)) StateSoon();
        if (change.ContainsKey("look")) DressUp(true);
        if (s.Api != next.Api || s.ApiPort != next.ApiPort || s.ApiToken != next.ApiToken) StartApi();
        if (_controllers != null) _controllers.On = next.Controller;
        if (s.Remote != next.Remote) await StartRemote();
        var asked = change.Select(c => c.Key).ToHashSet();
        foreach (var m in _modules) await m.SettingsChanged(asked);
        StateSoon(); // an extension may have gained or lost its panel
        foreach (var v in Views) _ = v.Ask($"f.configure({SkipConfig()})");
        if (s.Region != next.Region) await RegionChanged(false); else PushSettings();
        if (next.AutoRegion && !s.AutoRegion) await CheckRegion(TimeSpan.Zero);
    }

    async Task SignOut(Service s)
    {
        var c = _keeper.CoreWebView2;
        foreach (var k in await c.CookieManager.GetCookiesAsync(""))
            if (s.CookieDomains.Any(d => Services.HostIs(k.Domain.TrimStart('.'), d))) c.CookieManager.DeleteCookie(k);
        foreach (var origin in s.CookieDomains.Select(d => "https://www." + d))
            await c.CallDevToolsProtocolMethodAsync("Storage.clearDataForOrigin",
                JsonSerializer.Serialize(new { origin, storageTypes = "all" }));
        CloseService(s.Id);
        Each(m => m.SignedOut(s));
        Toast(Say($"Signed out of {s.Name}"));
        StateSoon();
    }
}
