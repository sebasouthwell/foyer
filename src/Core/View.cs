using System.Text.Json;
using System.Text.Json.Nodes;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.Wpf;
namespace Foyer;

/// <summary>One live page: a service's permanent view or a browser tab.</summary>
public class View
{
    public required string Id;
    public Service? Service;
    public WebView2 Ctl = new() { DefaultBackgroundColor = System.Drawing.Color.FromArgb(12, 34, 38) };
    public readonly List<CoreWebView2Frame> Frames = [];
    public bool Loading;
    public string? Watching;
    /// <summary>Whether a page is to stay where it is because something on it has started playing. Moving on to another page of the service ends that.</summary>
    internal static bool Keeps(Service? s, string? watching, string? now) => s is { Module: null } && watching != null && watching == now; // the address at which something was last playing aloud
    public bool Held; // silenced because something else is on screen
    public bool Refused;    // a panel whose page Edge would not open, hidden until it does
    Item? _opened;
    /// <summary>What Foyer was last asked to open here. It counts for the address it led to (see Now).</summary>
    public Item? Opened { get => _opened; set { _opened = value; _openedAt = null; _openedFrom = Here; } }
    string? _openedAt, _openedFrom;
    /// <summary>Set while something that should play is on its way.</summary>
    public DateTime Starting;
    /// <summary>The address without what follows ? and #.</summary>
    public string? Here => Core?.Source.Split('?', '#')[0];
    // What the page that plays says it is, asked for as soon as the address changes (see Recognise in MainWindow.Watching.cs).
    public string? NamedUrl; public Item? Named; public int NamedTurn; public bool Naming;
    /// <summary>
    /// The title that plays here. What was recognised counts only at the address where it was, so a new film never goes by the name of the last one.
    /// Sure is false while there is only what was opened before, and the page has moved on since.
    /// </summary>
    public (Item? Item, bool Sure) Now(bool film)
    {
        var at = Here;
        if (film && _openedAt == null && at != _openedFrom) _openedAt = at;
        return Which(at, (Playing, PlayingUrl), (Episode == null ? null : EpisodeShow, EpisodeUrl), (Named, NamedUrl), (Opened, _openedAt));
    }
    /// <summary>The first that belongs to this address, or else the last, which then is not sure.</summary>
    internal static (Item? Item, bool Sure) Which(string? at, params (Item? Item, string? Url)[] found)
    {
        foreach (var (item, url) in found) if (item != null && url != null && url == at) return (item, true);
        return (found[^1].Item, false);
    }
    // What is playing here, once it has been recognised (see Track in MainWindow).
    public string? PlayingUrl;
    public int PlayingFor;
    public Item? Playing;
    // Which episode it is (see MainWindow.Episodes.cs), the show it is of, and the one Foyer was last asked for.
    public EpisodeNow? Episode;
    public Item? EpisodeShow;
    public (string Key, string Episode, DateTime At)? Wanted;
    public string? EpisodeUrl, EpisodeSaid;
    public int EpisodeTurn, EpisodeTries, EpisodeAsk; // EpisodeAsk goes up whenever Foyer opens something here
    public bool FindingEpisode;
    /// <summary>Forgets the episode, since something else was asked for. Some services show every episode at one address.</summary>
    public void Afresh((string, string, DateTime)? wanted) { Wanted = wanted; Episode = null; EpisodeUrl = EpisodeSaid = null; EpisodeTries = EpisodeTurn = 0; EpisodeAsk++; }
    public Task Prepared = Task.CompletedTask, Ready = Task.CompletedTask;
    public CoreWebView2? Core => Ctl.CoreWebView2;

    // A page that is busy may not answer for many seconds, and must not hold up the controls or the remote.
    static readonly TimeSpan Patience = TimeSpan.FromSeconds(1.5);
    static readonly TimeSpan Soon = TimeSpan.FromSeconds(.3);
    const string NoAnswer = "";
    readonly Dictionary<object, Task> _waiting = []; // the page and frames that have not answered the last question yet
    readonly Dictionary<object, DateTime> _since = [];
    async Task<string> Put(object to, Func<Task<string>> ask)
    {
        // One asked a moment ago is waited for. A page that has been silent for longer gets no queue of questions and presses, which would all run late.
        for (var i = 0; i < 20 && _waiting.TryGetValue(to, out var last) && !last.IsCompleted; i++)
        {
            if (DateTime.UtcNow - _since.GetValueOrDefault(to) is var ago && ago > Soon) return NoAnswer;
            try { await last.WaitAsync(Soon - ago + TimeSpan.FromMilliseconds(20)); } catch { }
        }
        if (_waiting.TryGetValue(to, out var still) && !still.IsCompleted) return NoAnswer;
        try { var t = ask(); _waiting[to] = t; _since[to] = DateTime.UtcNow; return await t.WaitAsync(Patience); } catch { return NoAnswer; }
    }

    /// <summary>Runs an expression on the page and its frames; f is the page's player helper. The page comes first, and is always there.</summary>
    public async Task<List<(Func<string, Task<string>> Run, JsonNode? Value)>> Ask(string expr) => (await AskAll(expr)).Answers;
    async Task<(List<(Func<string, Task<string>> Run, JsonNode? Value)> Answers, bool Silent)> AskAll(string expr)
    {
        var result = new List<(Func<string, Task<string>>, JsonNode?)>();
        if (Core == null) return (result, false);
        static string Wrap(string e) => "(()=>{const f=window.__foyer;return f?(" + e + "):null})()";
        foreach (var gone in _waiting.Keys.Where(k => k != Core && !Frames.Contains(k)).ToList()) { _waiting.Remove(gone); _since.Remove(gone); }
        var runs = new List<Func<string, Task<string>>> { e => Put(Core, () => Core.ExecuteScriptAsync(Wrap(e))) };
        foreach (var fr in Frames.ToArray()) runs.Add(e => Put(fr, () => fr.ExecuteScriptAsync(Wrap(e))));
        var answers = await Task.WhenAll(runs.Select(r => r(expr)));
        foreach (var (r, s) in runs.Zip(answers))
        {
            JsonNode? n = null;
            try { if (s != NoAnswer) n = JsonNode.Parse(s); } catch (JsonException) { }
            result.Add((r, n));
        }
        return (result, answers[0] == NoAnswer);
    }

    /// <summary>Runs an async expression on the page itself and waits for its answer. Null if it fails or takes too long.</summary>
    public async Task<JsonNode?> Fetch(string expr, double seconds = 5)
    {
        if (Core == null) return null;
        try
        {
            var r = await Core.CallDevToolsProtocolMethodAsync("Runtime.evaluate",
                JsonSerializer.Serialize(new { expression = expr, awaitPromise = true, returnByValue = true, userGesture = true })).WaitAsync(TimeSpan.FromSeconds(seconds));
            return JsonNode.Parse(r)?["result"]?["value"];
        }
        catch { return null; }
    }

    /// <summary>A new page has taken the old one's place, so a question the old one never answered no longer stands in the way.</summary>
    public void Fresh() { if (Core != null) _waiting.Remove(Core); }

    /// <summary>A question the service asks before it goes on (which profile, or its PIN), and the page or frame that asks it.</summary>
    public async Task<(Func<string, Task<string>> Run, JsonObject Question)?> Asks()
    {
        foreach (var (run, q) in await Ask("f.asks()")) if (q is JsonObject o) return (run, o);
        return null;
    }

    (JsonObject Status, string Url, DateTime At)? _known;
    /// <summary>The page or frame holding the main video, with its status.</summary>
    public async Task<(Func<string, Task<string>> Run, JsonObject Status)?> Player()
    {
        var (answers, silent) = await AskAll("f.status()");
        var all = answers.Where(x => x.Value is JsonObject).ToList();
        if (all.Count == 0)
        {
            // Saying nothing is not the same as saying there is no video. What was known still holds for a short while, and for
            // as long as the page can be heard.
            if (silent && _known is { } k && k.Url == Core?.Source && DateTime.UtcNow - k.At is var ago && (ago.TotalSeconds < 20 || Core.IsDocumentPlayingAudio))
            {
                if (ago.TotalSeconds > 8 && (bool?)k.Status["playing"] == true) Unstick();
                var s = (JsonObject)k.Status.DeepClone();
                if ((bool?)s["playing"] == true && (double?)s["position"] is { } at) s["position"] = Math.Min(at + ago.TotalSeconds * ((double?)s["rate"] ?? 1), (double?)s["duration"] ?? double.MaxValue);
                return (answers[0].Run, s);
            }
            _known = null; return null;
        }
        var best = all.OrderByDescending(x => (bool?)x.Value!["playing"] == true)
            .ThenByDescending(x => (double?)x.Value!["duration"] ?? 0).First();
        _known = ((JsonObject)best.Value!.DeepClone(), Core?.Source ?? "", DateTime.UtcNow);
        return (best.Run, (JsonObject)best.Value!);
    }

    /// <summary>
    /// WebView2 passes nothing on to a page that is on its way somewhere else, and a service can start a load that never ends
    /// while its video simply plays on. Calling that load off brings the page back; the video is not touched.
    /// </summary>
    void Unstick()
    {
        if (DateTime.UtcNow - _unstuck < TimeSpan.FromSeconds(8)) return;
        _unstuck = DateTime.UtcNow; Store.Log($"{Id}: page did not answer while playing, loading: {Loading}; called off"); Core?.Stop();
    }
    DateTime _unstuck;

    public async Task<bool> Command(string name, double? x = null)
    {
        var p = await Player();
        if (p == null) return false;
        if (_waiting.TryGetValue(Core!, out var w) && !w.IsCompleted) { _unstuck = default; Unstick(); try { await w.WaitAsync(Patience); } catch { } } // a press does not wait for that
        var arg = x?.ToString(System.Globalization.CultureInfo.InvariantCulture) ?? "null";
        return await p.Value.Run($"f.command('{name}',{arg})") == "true";
    }
}
