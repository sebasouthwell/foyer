using System.IO;
using System.Runtime.InteropServices;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Windows;
namespace Foyer;

// Controlling what plays, from the window, the API or the phone.
public partial class MainWindow
{
    [DllImport("user32.dll")] static extern uint GetDpiForWindow(IntPtr h);
    /// <summary>
    /// A press on the phone's arrow pad. It moves around Foyer's own screens only; over a service the arrows work the
    /// player instead, so nothing on a service's page can be pressed from it. Returns why not, if it did nothing.
    /// </summary>
    async Task<string?> PadKey(string key)
    {
        if (key is not ("up" or "down" or "left" or "right" or "ok" or "back" or "home")) return "Send {\"key\": up, down, left, right, ok, back or home}.";
        if (WindowState == WindowState.Minimized) WindowState = _isFull ? WindowState.Maximized : WindowState.Normal;
        if (key == "home" || _active != null && key == "back" || _active == null && _screen == "settings") { Show(null); if (key == "home") Post(new { type = "pad", key }); return null; }
        if (_active == null) { Post(new { type = "pad", key }); return null; }
        var p = JsonSerializer.SerializeToNode(await PlayerStatus(), Store.Json);
        if (p == null) return Say("Nothing is playing here. Press Back for Foyer.");
        double step = (bool?)p["audioOnly"] == true ? 30 : 10, volume = (double?)p["volume"] ?? 1;
        await (key switch
        {
            "left" => Control("seekBy", -step), "right" => Control("seekBy", step), "ok" => Control("toggle", null),
            _ => Control("volume", Math.Clamp(volume + (key == "up" ? .05 : -.05), 0, 1)),
        });
        return null;
    }
    /// <summary>The question a service on screen is waiting on, for the phone to answer. Pages in the browser are never read for one.</summary>
    async Task<JsonObject?> Asking(JsonObject? playing) =>
        _active is { Service.Module: null } v && (bool?)playing?["playing"] != true && await v.Asks() is { } a ? a.Question : null;

    /// <summary>Answers it: a profile by its place in the list, or a PIN, which is typed into the page and kept nowhere. Returns why not.</summary>
    async Task<string?> Answer(string id, int? choice, string? pin)
    {
        var moved = Say("That question is no longer on the PC’s screen.");
        if (_active is not { Service.Module: null } v || await v.Asks() is not { } a || (string?)a.Question["id"] != id) return moved;
        var i = JsonSerializer.Serialize(id);
        if ((string?)a.Question["kind"] == "profile") return choice is { } n && await a.Run($"f.choose({i},{n})") == "true" ? null : moved;
        if (pin is not { Length: >= 3 and <= 8 } || !pin.All(char.IsAsciiDigit)) return Say("A PIN is 3 to 8 digits.");
        for (var k = 0; k < pin.Length; k++)
        {
            if (k == 0 && !(int.TryParse(await a.Run($"f.pinBox({i},0)"), out var boxes) && boxes > 0)) return moved;
            if (k > 0) await a.Run($"f.pinBox({i},{k})");
            // As real key presses: pages often ignore a value that is put in for them.
            foreach (var kind in new[] { "keyDown", "keyUp" })
                await v.Core!.CallDevToolsProtocolMethodAsync("Input.dispatchKeyEvent", JsonSerializer.Serialize(new { type = kind, key = pin[k..(k + 1)], code = "Digit" + pin[k], windowsVirtualKeyCode = (int)pin[k], text = kind == "keyDown" ? pin[k..(k + 1)] : "" }));
            await Task.Delay(40);
        }
        await Task.Delay(600);
        await a.Run($"f.pinGo({i})"); // for pages that do not go on by themselves after the last digit
        return null;
    }

    /// <summary>The page on screen that modules may have a panel for the phone in, or the one that plays.</summary>
    async Task<View?> PanelView() => _modules.Any(m => m.Manifest.Needs.Contains("phone") && File.Exists(Path.Combine(m.Ui, "page.js"))) ? await PlayerView() ?? _active : null;

    /// <summary>What modules show on the phone for that page (see phone in ui/player.js), each with the page or frame it came from.</summary>
    async Task<List<(Func<string, Task<string>> Run, JsonObject Panel)>> PhonePanels(bool brief) => await PanelView() is not { } v ? [] :
        [.. (await v.Ask($"f.panels({(brief ? "true" : "false")})")).SelectMany(a => (a.Value as JsonArray ?? []).OfType<JsonObject>().Select(p => (a.Run, p))).DistinctBy(p => (string?)p.p["id"])];

    async Task<bool> PanelDo(string id, string? button, string? text) =>
        (await PhonePanels(true)).FirstOrDefault(p => (string?)p.Panel["id"] == id).Run is { } run
        && await run($"f.panelDo({JsonSerializer.Serialize(id)},{JsonSerializer.Serialize(button)},{JsonSerializer.Serialize(text)})") == "true";

    /// <summary>What "subtitles" or "audio" the player offers, after choosing one if asked to. Null when it will not say.</summary>
    async Task<JsonArray?> Choices(string kind, int? choose = null, string? name = null)
    {
        if (await PlayerView() is not { } v || await v.Player() is not { } p) return null;
        if (await p.Run(choose is { } n ? $"f.choices('{kind}',{n},{JsonSerializer.Serialize(name ?? "")})" : $"f.choices('{kind}')") != "true") return null;
        for (var i = 0; i < 80; i++) // some keep them in a menu, which has to be opened and closed
        {
            await Task.Delay(120);
            if (JsonNode.Parse(await p.Run("f.choicesNow()") is { Length: > 0 } said ? said : "null") is JsonObject now && (bool?)now["busy"] == false) return now["list"] as JsonArray;
        }
        return null;
    }

    /// <summary>Fills the screen: with the player alone where the page shows it small, otherwise with the whole page.</summary>
    async Task GoFull(bool on)
    {
        var v = _active;
        if (!on)
        {
            _userFull = false;
            if (v?.Core?.ContainsFullScreenElement == true) await v.Fetch("document.exitFullscreen()");
        }
        else if (!_isFull)
        {
            var alone = v != null && await v.Fetch("window.__foyer?.full()") is JsonValue x && x.TryGetValue<bool>(out var yes) && yes;
            if (v != _active) return;
            if (!alone) _userFull = true;
        }
        Layout(); StateSoon();
        if (on && v != null) _ = v.Fetch("window.__foyer?.fill()");
    }
    async Task FullOncePlaying(View v, int turn)
    {
        if (!_store.Settings.FullOnPlay && _keepFull != turn || v.Service is null or { Audio: true }) return;
        for (var i = 0; i < 120; i++) // there may be a profile or a question to answer first
        {
            if (turn != _starting || _active != v || _isFull) return;
            if (await v.Player() is { } p && (bool?)p.Status["playing"] == true && (bool?)p.Status["muted"] != true) { await GoFull(true); return; }
            await Task.Delay(1000);
        }
    }
    /// <summary>Ends what is playing and leaves it: a browser tab closes, a service goes back to its front page, and Foyer's home screen shows.</summary>
    async Task<bool> Stop()
    {
        if ((await PlayerView() ?? _active) is not { } v) return false;
        _starting++; // nor may a start still in progress press Play again
        Quiet(v);
        Show(null);
        if (_playerView == v) _playerView = null;
        if (_last == v) _last = null;
        if (v.Service == null) CloseTab(v);
        else { v.Opened = v.Playing = v.EpisodeShow = v.Named = null; v.Episode = null; v.Wanted = null; v.Core?.Navigate(v.Service.Home); }
        StateSoon();
        return true;
    }

    async Task<View?> PlayerView()
    {
        if (_active != null && await _active.Player() is { } on)
        {
            // The silent previews on a service's front page are not something to come back to.
            var s = on.Status;
            if (s["audioOnly"] != null || (double?)s["duration"] > 90 || _active.Watching != null && _active.Watching == _active.Core?.Source || (bool?)s["playing"] == true && (bool?)s["muted"] != true) _playerView = _active;
            return _active;
        }
        // With a service on screen, the controls are for it and never for something hidden behind it.
        if (_active?.Service != null) return null;
        if (_playerView != null && await _playerView.Player() == null) _playerView = null;
        return _playerView;
    }

    bool _polling;
    async Task PushPlayer()
    {
        if (_polling || WindowState == WindowState.Minimized) return;
        _polling = true;
        try
        {
            var status = await PlayerStatus();
            if (_store.Settings.SkipAds && (bool?)status?["realPress"] == true && (bool?)status["canSkip"] == true && ((bool?)status["onScreen"] == true ? _active : _playerView) is { } ads) await PressSkip(ads, true);
            if (status != null) SendHelpers();
            Post(new { type = "player", player = status });
            if (status != null && _playerView is { Service: not null } on) { _ = Recognise(on, status); await FollowEpisode(on, status); }
            if (status != null && _active?.Service != null && _playerView == _active) await Track(_active, status);
        }
        catch (Exception e) { Store.Log("poll: " + e.Message); }
        finally { _polling = false; }
    }

    async Task<JsonObject?> PlayerStatus()
    {
        var v = await PlayerView();
        if (v == null || await v.Player() is not { } p) return null;
        if ((bool?)p.Status["playing"] == true && (bool?)p.Status["muted"] != true) v.Watching = v.Core?.Source;
        p.Status["begun"] = v.Watching != null && v.Watching == v.Core?.Source; // so a short advert that is paused is not taken for a preview
        if (v.Service != null && p.Status["note"] == null && (bool?)p.Status["advert"] == true && (bool?)p.Status["begun"] == true)
            p.Status["note"] = (bool?)p.Status["playing"] == true ? Say("In adverts") : Say("In adverts, paused");
        p.Status["source"] = v.Service?.Id ?? "web";
        if (p.Status["title"] == null) p.Status["title"] = v.Now(((double?)p.Status["duration"] ?? 0) > 90).Item?.Title ?? PageTitle(v);
        p.Status["onScreen"] = v == _active;
        if (v.Episode is { } e && v.Core?.Source.Split('?', '#')[0] == v.EpisodeUrl)
            p.Status["episode"] = JsonSerializer.SerializeToNode(new { e.Id, e.Season, e.Number, e.Title, kind = v.EpisodeShow?.Kind, show = v.EpisodeShow?.Title, previous = e.Previous != null, next = e.Next != null }, Store.Json);
        return p.Status;
    }

    /// <summary>What the page calls itself, for a service's own videos without its name or a count of news before it.</summary>
    static string? PageTitle(View v) => v is { Service: { VideoIn: not null } s, Core: { } c } ? System.Text.RegularExpressions.Regex.Replace(c.DocumentTitle, $@"^\(\d+\+?\)\s+|\s+-\s+{System.Text.RegularExpressions.Regex.Escape(s.Name)}$", "") : v.Core?.DocumentTitle;

    /// <summary>For a site that only takes Skip from a person: it is pressed as a key. own: because of the setting, not because somebody just pressed Skip here or on the phone.</summary>
    static async Task<bool> PressSkip(View v, bool own = false)
    {
        if (v.Core == null || (await v.Ask(own ? "f.skipKey(true)" : "f.skipKey()"))[0].Value is not JsonValue ready || !ready.TryGetValue<bool>(out var yes) || !yes) return false;
        await v.Core.CallDevToolsProtocolMethodAsync("Input.dispatchKeyEvent", "{\"type\":\"keyDown\",\"key\":\"Enter\",\"code\":\"Enter\",\"windowsVirtualKeyCode\":13,\"text\":\"\\r\"}");
        await v.Core.CallDevToolsProtocolMethodAsync("Input.dispatchKeyEvent", "{\"type\":\"keyUp\",\"key\":\"Enter\",\"code\":\"Enter\",\"windowsVirtualKeyCode\":13}");
        return true;
    }

    async Task<bool> Control(string name, double? x)
    {
        var v = await PlayerView();
        if (v == null) return false;
        // Starting playback on something hidden brings it back on screen.
        if (v != _active && (v.Service != null || v.Held) && name is ("play" or "toggle"))
        {
            // Showing it resumes what was paused on leaving, so a toggle must not pause it again.
            if (v.Held) name = "play";
            Show(v);
        }
        if (name == "previous") return await Hop(v, v.Episode?.Previous);
        // In a module's own title, next is the next part, whatever else its page can step by.
        if (name == "next" && v.Service?.Module != null && v.Episode?.Next != null) return await Hop(v, v.Episode.Next);
        if (name == "skip" && await PressSkip(v)) return true;
        return await v.Command(name, x) || name == "next" && await Hop(v, v.Episode?.Next);
    }
}
