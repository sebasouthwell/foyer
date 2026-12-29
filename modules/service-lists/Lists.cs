using System.IO;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using System.Windows;
using System.Windows.Controls;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.Wpf;
namespace Foyer;

/// <summary>What one service shows this account: being watched, watched, recommended, and its chart in order.</summary>
public class ServiceLists
{
    public DateTime At { get; set; }
    public DateTime FullAt { get; set; } // when everything was last read, rather than only what changes
    public DateTime HotAt { get; set; } // when the chart was last really seen
    public string Region { get; set; } = "";
    public List<Item> Going { get; set; } = [];
    public List<Item> Watched { get; set; } = [];
    public List<Item> ForYou { get; set; } = [];
    public List<Item> Hot { get; set; } = [];
    public int NoGoing { get; set; } // times in a row that the keep-watching row was not there
    public List<string> Rows { get; set; } = []; // headings a quick update looks for
    public Dictionary<string, string> Known { get; set; } = []; // name on the page to title key; "" where there is none
    public IEnumerable<Item> Everything() => Going.Concat(Hot).Concat(ForYou).Concat(Watched);
}

/// <summary>
/// Reads the user's own rows from the services they are signed in to, in a window that is off the screen, and finds each
/// name in the catalogue. Nothing is pressed or played, and the result stays in lists.json on this PC.
/// </summary>
public class Lists
{
    record Row(string Kind, [property: System.Text.Json.Serialization.JsonPropertyName("row")] string Name, List<string> Names);
    // What to read on each service's site, and how: see ui/sites.json. The rest of an entry is for ui/reader.js.
    public static string Ui { get; set; } = ""; // the module's ui folder, set by the module before anything is read
    static JsonObject? _sites;
    static JsonObject Sites => _sites ??= JsonNode.Parse(File.ReadAllText(Path.Combine(Ui, "sites.json")))!.AsObject();
    // Tests read made-up pages: "off", or an address that gets the service's id added.
    static readonly string? Test = Environment.GetEnvironmentVariable("FOYER_LISTS") ?? (Environment.GetEnvironmentVariable("FOYER_DEBUG_PORT") != null ? "off" : null);
    static string FilePath => Path.Combine(Store.DataDir, "lists.json");

    public Dictionary<string, ServiceLists> All { get; private set; } = [];
    public static bool Quick => Test != null;
    public static bool Reads(string id) => Sites.ContainsKey(id) && Test != "off";

    public Lists()
    {
        try { if (File.Exists(FilePath)) All = JsonSerializer.Deserialize<Dictionary<string, ServiceLists>>(File.ReadAllText(FilePath), Store.Json) ?? [];
            foreach (var id in All.Keys.Where(k => !k.Contains('|')).ToList()) { All[Id(id, All[id].Region)] = All[id]; All.Remove(id); } // how they were first stored
        }
        catch (Exception e) { Store.Log("lists.json: " + e.Message); }
    }

    void Save()
    {
        try { var tmp = FilePath + ".tmp"; File.WriteAllText(tmp, JsonSerializer.Serialize(All, Store.Json)); File.Move(tmp, FilePath, true); }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException) { Store.Log("lists: " + e.Message); }
    }
    public void Clear() { All = []; try { File.Delete(FilePath); } catch (IOException) { } }
    public void Remove(string id) { foreach (var k in All.Keys.Where(k => k.StartsWith(id + "|")).ToList()) All.Remove(k); Save(); }
    public Item? ByKey(string key) => All.Values.SelectMany(l => l.Everything()).FirstOrDefault(i => i.Key == key);

    static string Id(string service, string region) => service + "|" + region;
    public ServiceLists? Get(string service, string region) => All.GetValueOrDefault(Id(service, region));

    /// <summary>
    /// Reads one service. Normally this is a quick update: it stops scrolling once the rows that change are found, asks
    /// the catalogue only about names not met before, and adds to what is kept. Everything is read afresh the first time
    /// and then once a week. False when the service showed nothing, such as when signed out; the old lists are then kept.
    /// </summary>
    public async Task<bool> Read(Service s, CoreWebView2Environment env, Window owner, Catalogue catalogue, List<Service> services, string region)
    {
        var old = Get(s.Id, region);
        var quick = old != null && DateTime.UtcNow - old.FullAt < TimeSpan.FromDays(7);
        var rows = await Pull(Test != null ? [Test + s.Id] : Sites[s.Id]!["pages"]!.Deserialize<string[]>()!, Test != null ? new JsonObject { ["host"] = "127.0.0.1", ["link"] = "/title/" } : Sites[s.Id]!, quick ? old!.Rows : null, env, owner);
        if (rows.Count == 0) return false;
        // A real top ten beats the vaguer "trending" rows.
        var charts = rows.Where(r => r.Kind == "top").ToList();
        if (charts.Count == 0) charts = rows.Where(r => r.Kind == "hot").OrderBy(r => r.Name.Contains("popular", StringComparison.OrdinalIgnoreCase) || r.Name.Contains("watching", StringComparison.OrdinalIgnoreCase) ? 0 : 1).Take(1).ToList();
        // One title from each row in turn, so that films and series, or several rows, share the space.
        static List<string> Names(IEnumerable<Row> from, int most)
        {
            var list = from.ToList();
            return Enumerable.Range(0, 40).SelectMany(n => list.Where(r => n < r.Names.Count).Select(r => r.Names[n])).Distinct(StringComparer.OrdinalIgnoreCase).Take(most).ToList();
        }
        var going = Names(rows.Where(r => r.Kind == "going"), 24);
        var hot = Names(charts, 20);
        var forYou = Names(rows.Where(r => r.Kind == "forYou"), 40);
        var watched = Names(rows.Where(r => r.Kind == "watched"), 40);

        var had = quick ? old!.Everything().DistinctBy(i => i.Key).ToDictionary(i => i.Key) : [];
        var known = quick ? old!.Known.Where(k => k.Value == "" || had.ContainsKey(k.Value)).ToDictionary() : [];
        var ask = going.Concat(hot).Concat(forYou).Concat(watched).Distinct().Where(n => !known.ContainsKey(n)).ToList();
        if (ask.Count > 0)
        {
            var found = await catalogue.Named(ask, s, services, region);
            foreach (var n in ask)
            {
                known[n] = found.TryGetValue(n, out var i) ? i.Key : "";
                if (i != null) { i.LastService = s.Id; had[i.Key] = i; }
            }
        }
        List<Item> Match(List<string> names) => names.Select(n => known[n]).Where(k => k != "").Distinct().Select(k => had[k]).ToList();
        static List<Item> Onto(List<Item> now, List<Item>? before, int most) => now.Concat(before ?? []).DistinctBy(i => i.Key).Take(most).ToList();
        List<Item> goingNow = Match(going), hotNow = Match(hot);
        // The row as it is now replaces the old one, so a finished show goes. With nothing left to watch the service drops
        // the row altogether; twice running, with the rest of the page there, means that and not a page that half loaded.
        var missed = going.Count > 0 ? 0 : (old?.NoGoing ?? 0) + (hot.Count > 0 || forYou.Count > 0 ? 1 : 0);
        var next = new ServiceLists
        {
            At = DateTime.UtcNow, FullAt = quick ? old!.FullAt : DateTime.UtcNow, Region = region,
            // A page that only half loaded must not wipe out a list that was there before.
            Going = goingNow.Count > 0 ? goingNow : missed >= 2 ? [] : old?.Going ?? [], NoGoing = missed, Hot = hotNow.Count > 0 ? hotNow : old?.Hot ?? [],
            HotAt = hotNow.Count > 0 ? DateTime.UtcNow : old?.HotAt ?? default,
            ForYou = Onto(Match(forYou), old?.ForYou, 60), Watched = Onto(Match(watched), old?.Watched, 200),
            Rows = quick ? old!.Rows : rows.Where(r => r.Kind == "going" && r.Name != "going").Concat(charts.Where(r => r.Name != "top")).Select(r => r.Name).ToList(),
        };
        var kept = next.Everything().Select(i => i.Key).ToHashSet();
        next.Known = known.Where(k => k.Value == "" || kept.Contains(k.Value)).ToDictionary();
        All[Id(s.Id, region)] = next;
        Save();
        Store.Log($"lists, {s.Id}: {(quick ? "quick" : "full")} update, {ask.Count} names looked up");
        return true;
    }

    static async Task<List<Row>> Pull(string[] urls, JsonNode rules, List<string>? until, CoreWebView2Environment env, Window owner)
    {
        var script = await File.ReadAllTextAsync(Path.Combine(Ui, "reader.js"));
        var room = new Grid();
        // Pages do not load what is lower down unless they believe they are visible, so this is a real window, out of sight.
        var w = new Window
        {
            Owner = owner, Width = 1400, Height = 950, Left = SystemParameters.VirtualScreenLeft - 4000, Top = SystemParameters.VirtualScreenTop,
            ShowInTaskbar = false, ShowActivated = false, Focusable = false, WindowStyle = WindowStyle.None, ResizeMode = ResizeMode.NoResize, Content = room,
        };
        w.Show();
        try
        {
            async Task<List<Row>> One(string url)
            {
                var v = new WebView2();
                room.Children.Add(v);
                try
                {
                    await v.EnsureCoreWebView2Async(env);
                    var c = v.CoreWebView2;
                    c.IsMuted = true;
                    c.Settings.IsWebMessageEnabled = false;
                    c.NewWindowRequested += (_, e) => e.Handled = true;
                    var loaded = new TaskCompletionSource();
                    c.NavigationCompleted += (_, _) => loaded.TrySetResult();
                    c.Navigate(url);
                    await Task.WhenAny(loaded.Task, Task.Delay(12000));
                    await Task.Delay(Test != null ? 200 : 3500);
                    var r = await c.CallDevToolsProtocolMethodAsync("Runtime.evaluate",
                        JsonSerializer.Serialize(new { expression = script.Trim() + $"(16000,{JsonSerializer.Serialize(until)},{rules.ToJsonString()})", awaitPromise = true, returnByValue = true })).WaitAsync(TimeSpan.FromSeconds(30));
                    using var doc = JsonDocument.Parse(r);
                    return doc.RootElement.GetProperty("result").TryGetProperty("value", out var x) && x.ValueKind == JsonValueKind.Array
                        ? x.Deserialize<List<Row>>(Store.Json) ?? [] : [];
                }
                catch (Exception e) { Store.Log("lists: " + e.Message); return []; }
                finally { v.Dispose(); }
            }
            return (await Task.WhenAll(urls.Select(One))).SelectMany(x => x).ToList();
        }
        finally { try { w.Close(); } catch (InvalidOperationException) { } }
    }
}
