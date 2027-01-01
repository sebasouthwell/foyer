using System.IO;
using System.Text.Json.Nodes;
using System.Windows.Threading;
namespace Foyer;

/// <summary>
/// The virtual cinema. ui/cinema.js draws it, ui/pc.js decides when it shows and talks to the party. Here is only the way between the
/// two while the cinema lies over a page that plays: news for it is handed over some 20 times a second, and what it answers goes back.
/// </summary>
public class VirtualCinema : Module
{
    readonly DispatcherTimer _look = new() { Interval = TimeSpan.FromSeconds(1) }, _beat = new(DispatcherPriority.Input) { Interval = TimeSpan.FromMilliseconds(45) };
    static readonly string[] Parts = ["three.js", "rules.js", "surface.js", "picture.js", "popcorn.js", "drinks.js", "games.js", "world.js", "people.js", "pads.js", "cinema.js"];
    string _code = "", _news = "{}";
    bool _looking, _busy; int _silent, _turn;

    public override bool OwnPanel => true;
    public override void Start()
    {
        // Kept, so that it goes on working if the folder is replaced while Foyer runs.
        _code = string.Join("\n;\n", Parts.Select(p => File.ReadAllText(Path.Combine(Ui, p))));
        _look.Tick += async (_, _) => await Look();
        _beat.Tick += async (_, _) => await Beat();
    }

    async Task Look()
    {
        if (_looking) return;
        _looking = true;
        try { var now = await Host.Now(); if (_look.IsEnabled) Host.Send(this, new { now }); }
        catch (Exception e) { Store.Log("cinema: " + e.Message); }
        finally { _looking = false; }
    }

    async Task Beat()
    {
        if (_busy) return;
        _busy = true; var turn = _turn;
        try
        {
            var news = _news; _news = "{}";
            var said = await Host.OnPage(this, $"window.__foyerCinema?.step({news})");
            if (turn != _turn || !_beat.IsEnabled) return;
            if (said is JsonObject) { _silent = 0; Host.Send(this, new { said }); }
            // The page went on to another, or is not on screen any more.
            else if (++_silent > 2) { _beat.Stop(); Host.Send(this, new { gone = true }); }
        }
        catch (Exception e) { Store.Log("cinema: " + e.Message); }
        finally { _busy = false; }
    }

    static readonly System.Net.Http.HttpClient Web = new() { Timeout = TimeSpan.FromSeconds(12), MaxResponseContentBufferSize = 3_000_000 };
    /// <summary>The picture of what plays, for the frames in the lobby. Only from where Foyer's own screens get theirs.</summary>
    async Task Poster(string? url)
    {
        if (!Uri.TryCreate(url, UriKind.Absolute, out var u) || u.Scheme != "https" || u.Host is not ("images.justwatch.com" or "i.ytimg.com")) return;
        try { Host.Send(this, new { poster = new { url, data = Convert.ToBase64String(await Web.GetByteArrayAsync(u)) } }); }
        catch (Exception e) when (e is System.Net.Http.HttpRequestException or TaskCanceledException) { Store.Log("cinema poster: " + e.GetType().Name); }
    }

    public override async Task Message(string act, JsonObject m)
    {
        switch (act)
        {
            case "watch": if ((bool?)m["on"] == true) { _look.Start(); await Look(); } else _look.Stop(); break;
            case "enter":
                _turn++; _silent = 0; _news = "{}";
                var open = await Host.OnPage(this, $"(()=>{{window.__foyerCinema?.stop();{_code}\n;Object.defineProperty(window,'__foyerCinema',{{configurable:true,value:Cinema.open({m["o"]?.ToJsonString() ?? "{}"})}});return true}})()");
                if (open is JsonValue v && v.TryGetValue<bool>(out var yes) && yes) _beat.Start(); else { Store.Log("cinema: it could not open over this page"); Host.Send(this, new { gone = true, failed = true }); }
                break;
            case "pad": Host.OwnController(this, (bool?)m["on"] == true); break; // it reads the controller itself, as sticks have to be smooth
            case "poster": await Poster((string?)m["url"]); break;
            case "news": if (_beat.IsEnabled && m["n"] is JsonObject n) _news = n.ToJsonString(); break;
            case "quit": _turn++; _beat.Stop(); await Host.OnPage(this, "window.__foyerCinema?.stop(),delete window.__foyerCinema"); break;
        }
    }
}
