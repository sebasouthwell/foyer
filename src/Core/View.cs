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
    public bool Held; // silenced because something else is on screen
    public Item? Opened;
    // What is playing here, once it has been recognised (see Track in MainWindow).
    public string? PlayingUrl;
    public int PlayingFor;
    public Item? Playing;
    public Task Prepared = Task.CompletedTask, Ready = Task.CompletedTask;
    public CoreWebView2? Core => Ctl.CoreWebView2;

    // A page that is busy loading may not answer for many seconds, and must not hold up the controls or the remote.
    static async Task<string> Safe(Task<string> t) { try { return await t.WaitAsync(TimeSpan.FromSeconds(1.5)); } catch { return "null"; } }

    /// <summary>Runs an expression on the page and its frames; f is the page's player helper.</summary>
    public async Task<List<(Func<string, Task<string>> Run, JsonNode? Value)>> Ask(string expr)
    {
        var result = new List<(Func<string, Task<string>>, JsonNode?)>();
        if (Core == null) return result;
        static string Wrap(string e) => "(()=>{const f=window.__foyer;return f?(" + e + "):null})()";
        var runs = new List<Func<string, Task<string>>> { e => Safe(Core.ExecuteScriptAsync(Wrap(e))) };
        foreach (var fr in Frames.ToArray()) runs.Add(e => Safe(fr.ExecuteScriptAsync(Wrap(e))));
        var answers = await Task.WhenAll(runs.Select(r => r(expr)));
        foreach (var (r, s) in runs.Zip(answers))
        {
            JsonNode? n = null;
            try { n = JsonNode.Parse(s); } catch (JsonException) { }
            result.Add((r, n));
        }
        return result;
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

    /// <summary>The page or frame holding the main video, with its status.</summary>
    public async Task<(Func<string, Task<string>> Run, JsonObject Status)?> Player()
    {
        var all = (await Ask("f.status()")).Where(x => x.Value is JsonObject).ToList();
        if (all.Count == 0) return null;
        var best = all.OrderByDescending(x => (bool?)x.Value!["playing"] == true)
            .ThenByDescending(x => (double?)x.Value!["duration"] ?? 0).First();
        return (best.Run, (JsonObject)best.Value!);
    }

    public async Task<bool> Command(string name, double? x = null)
    {
        var p = await Player();
        if (p == null) return false;
        var arg = x?.ToString(System.Globalization.CultureInfo.InvariantCulture) ?? "null";
        return await p.Value.Run($"f.command('{name}',{arg})") == "true";
    }
}
