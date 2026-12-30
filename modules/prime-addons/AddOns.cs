using System.Collections.Concurrent;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Windows;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.Wpf;
namespace Foyer;

/// <summary>Reads which Prime Video add-on subscriptions are active, from the account's own Subscriptions page. Nothing is pressed.</summary>
public class AddOns : Module, IMoreOffers
{
    List<string> Mine => Host.Settings.Names("primeAddOns"); // read from the account, so not a setting to be changed by hand
    DateTime _at;

    public override object? Status => new { names = Mine };
    public override void Start() => _ = Check();
    public override void ServiceOpened(Service s) { if (s.Id == "prime") _ = Check(); }
    public override Task Message(string act, JsonObject m) => act == "check" ? Check(true) : Task.CompletedTask;

    /// <summary>Keeps the list of active add-ons current: at start-up, and when Prime has been used since.</summary>
    async Task Check(bool now = false)
    {
        if (!now && DateTime.UtcNow - _at < TimeSpan.FromHours(6) || !Host.Settings.Used.Contains("prime") || Host.Shown.All(s => s.Id != "prime")) return;
        _at = DateTime.UtcNow;
        var found = await Active(Host.Browser, Host.Hidden);
        if (found == null) { _at = default; if (now) Host.Toast(Say("Prime Video did not show your subscriptions. Sign in to it first.")); return; }
        if (now) Host.Toast(found.Count == 0 ? Say("No active Prime add-ons") : Say($"Active Prime add-ons: {string.Join(", ", found)}"));
        if (found.SequenceEqual(Mine)) return;
        Host.Settings.Put("primeAddOns", JsonSerializer.SerializeToNode(found));
        Host.SettingsSaved();
        await Host.OffersChanged();
    }

    // ---- what they add to the catalogue ----
    public string ServiceId => "prime";
    public string OffersMark => string.Join(',', Mine);
    public string? Covers(string? package) => Covers(Mine, package) ? package!.Replace("Amazon Channel", "").Trim() : null;
    public async Task<string[]> Codes(string region)
    {
        if (Mine.Count == 0) return [];
        try { return (await _channels.GetOrAdd(region, Channels)).Where(c => Covers(Mine, c.Value)).Select(c => c.Key).ToArray(); }
        catch (Exception e) { _channels.TryRemove(region, out _); Store.Log("channels: " + e.Message); return []; }
    }
    readonly ConcurrentDictionary<string, Task<Dictionary<string, string>>> _channels = new();

    /// <summary>Codes and names of the add-on channels sold through Prime in a country.</summary>
    static async Task<Dictionary<string, string>> Channels(string region)
    {
        // The official list leaves out some of the biggest, Paramount+ among them, so the offers of popular titles are read too.
        const string q = """
        query P($c:Country!){packages(country:$c,platform:WEB){clearName shortName}
          popularTitles(country:$c,first:100){edges{node{... on MovieOrShow{offers(country:$c,platform:WEB){package{clearName shortName}}}}}}}
        """;
        var data = await Catalogue.Ask(q, new { c = region });
        var all = new Dictionary<string, string> { ["app"] = "Paramount+ Amazon Channel", ["aho"] = "HBO Max Amazon Channel" };
        foreach (var p in data.GetProperty("packages").EnumerateArray().Concat(data.GetProperty("popularTitles").GetProperty("edges").EnumerateArray()
            .SelectMany(e => e.GetProperty("node").GetProperty("offers").EnumerateArray()).Select(o => o.GetProperty("package"))))
            if (p.GetProperty("shortName").GetString() is { } k && p.GetProperty("clearName").GetString() is { } n && n.Contains("Amazon Channel")) all[k] = n;
        return all;
    }

    // ---- reading them from the account ----
    static readonly string Page = Environment.GetEnvironmentVariable("FOYER_ADDONS") ?? "https://www.primevideo.com/settings/channels";

    // Every subscription has a Cancel, Restart or similar link; its row says "Ended" once it has run out.
    // Null means the page is not there (signed out, or changed), which is not the same as having no add-ons.
    const string Read = """
    (() => {
      const text = e => (e.innerText || '').replace(/\s+/g, ' ').trim();
      if (!/your subscriptions/i.test(document.body?.innerText || '')) return null;
      const names = [];
      for (const a of document.querySelectorAll('a,button')) {
        if (!/^(cancel|restart|resume|change plan)\b/i.test(text(a))) continue;
        let row = a;
        while (row && !/\/\s?(month|year)|\b(ended|ends|renews)\b/i.test(text(row))) row = row.parentElement;
        const name = row && [...row.querySelectorAll('a')].map(text).find(t => t && !/^(cancel|restart|resume|change plan|manage)/i.test(t));
        if (name && !/\bended\b/i.test(text(row)) && !names.includes(name)) names.push(name);
      }
      return names;
    })()
    """;

    static async Task<List<string>?> Active(CoreWebView2Environment env, System.Windows.Controls.Panel host)
    {
        var w = new WebView2 { Visibility = Visibility.Hidden };
        host.Children.Insert(0, w);
        try
        {
            await w.EnsureCoreWebView2Async(env);
            w.CoreWebView2.IsMuted = true;
            w.CoreWebView2.Navigate(Page);
            List<string>? last = null;
            for (var i = 0; i < 24; i++)
            {
                await Task.Delay(500);
                var now = JsonSerializer.Deserialize<List<string>?>(await w.CoreWebView2.ExecuteScriptAsync(Read));
                // The same answer twice, so that a half-drawn page is not taken for a short list.
                if (now != null && last != null && now.SequenceEqual(last) && (now.Count > 0 || i > 10)) return now;
                last = now;
            }
            return null;
        }
        catch (Exception e) { Store.Log("add-ons: " + e.Message); return null; }
        finally { host.Children.Remove(w); w.Dispose(); }
    }

    static string Core(string s) => new(System.Text.RegularExpressions.Regex.Replace(s.ToLowerInvariant().Replace("+", "plus"),
        @"\b(amazon channel|standard|premium|basic|essential|with ads|ad-free|monthly|annual)\b", "").Where(char.IsLetterOrDigit).ToArray());

    /// <summary>The subscription, if any, that a catalogue channel such as "Paramount+ Amazon Channel" belongs to.</summary>
    static bool Covers(IEnumerable<string> subscriptions, string? channel) =>
        channel != null && channel.Contains("Amazon Channel", StringComparison.OrdinalIgnoreCase) && Core(channel) is { Length: > 0 } c && subscriptions.Any(s => Core(s) == c);
}
