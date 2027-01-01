using System.Text.Json;
using System.Text.Json.Nodes;
using System.Windows;
namespace Foyer;

// What the local API and the phone may ask for. LocalApi and RemoteServer decide who gets this far.
public partial class MainWindow
{
    async Task StartRemote()
    {
        if (_store.Settings.Remote) await _remote.Start(_store.Settings.RemotePort); else await _remote.Stop();
        PushSettings();
    }

    void ShowCode(string? code, string name, DateTime ends, Action refuse)
    {
        _code?.Close();
        _code = null;
        if (code == null) return;
        // Over Foyer if it can be seen, otherwise at the top of the main screen.
        var area = WindowState == WindowState.Minimized ? SystemParameters.WorkArea : new Rect(PointToScreen(new(0, 0)), new Size(ActualWidth, ActualHeight));
        var dpi = System.Windows.Media.VisualTreeHelper.GetDpi(this);
        if (WindowState != WindowState.Minimized) area = new(area.X / dpi.DpiScaleX, area.Y / dpi.DpiScaleY, ActualWidth, ActualHeight);
        _code = new CodeWindow(code, name, ends, area, refuse);
        _code.Show();
    }

    static object Address(string url)
    {
        using var q = new QRCoder.QRCodeGenerator().CreateQrCode(url, QRCoder.QRCodeGenerator.ECCLevel.M);
        return new { url, qr = "data:image/png;base64," + Convert.ToBase64String(new QRCoder.PngByteQRCode(q).GetGraphic(6)) };
    }

    void StartApi()
    {
        if (_store.Settings.Api) _api.Start(_store.Settings.ApiPort, _store.Settings.ApiToken); else _api.Stop();
    }

    Item? ByKey(string key) => _store.Recent.Concat(_store.Favourites).FirstOrDefault(i => i.Key == key) ?? _modules.Select(m => m.ByKey(key)).Select(Copy).FirstOrDefault(i => i != null) ?? Copy(_catalogue.ByKey(key));

    // What a phone may change. Accounts, tokens, folders, ports and paired devices stay on the PC.
    static readonly string[] PhoneSwitches = ["skipAds", "skipIntros", "nextEpisode", "fullOnPlay", "groupSeries", "track", "preload"];
    IEnumerable<string> AllSwitches => PhoneSwitches.Concat(_modules.SelectMany(m => m.PhoneSwitches));
    object PhoneOptions()
    {
        var all = JsonSerializer.SerializeToNode(_store.Settings, Store.Json)!;
        return new
        {
            language = _store.Settings.Language, languages = Words.All(), switches = AllSwitches.ToDictionary(k => k, k => (bool)all[k]!), region = _store.Settings.Region, autoRegion = _store.Settings.AutoRegion,
            services = Services.All.Select(s => new { s.Id, Name = Say(s.Name), icon = Icons.For(s, ""), iconBack = Icons.IsOwn(s.Id) ? null : s.IconBack, shown = !_store.Settings.Hidden.Contains(s.Id) }),
            modules = _modules.ToDictionary(m => m.Id, m => m.Status ?? new { }), panel = _panel, panels = Panels(),
            skin = _store.Settings.Look.Skin, effects = _store.Settings.Look.Effects, skins = Skins.List(),
        };
    }

    async Task<(int, object)> ApiCall(string method, string path, JsonObject b, string? q)
    {
        static (int, object) Ok(object? o = null) => (200, o ?? new { ok = true });
        static (int, object) Bad(string e, int code = 400) => (code, new { error = e });
        async Task<(int, object)> Do(string c, double? x = null) =>
            await Control(c, x) ? Ok(await PlayerStatus()) : Bad(c is "skip" or "next" ? Say("There is nothing to skip right now.") : c == "previous" ? Say("There is no episode before this one, or Foyer cannot tell which one this is.") : Say("Nothing is open to control."), 409);
        double? Num(string k) => b[k] is JsonValue v ? (double)v : null;

        switch (method + " " + path)
        {
            case "GET /v1/status":
                var playing = await PlayerStatus();
                var of = playing == null ? null : (_active ?? _playerView)?.Service != null || _active == null ? _playerView : null;
                return Ok(new { screen = _active == null ? _screen : _active.Service?.Id ?? "web", url = _active?.Core?.Source, fullscreen = _isFull, panel = _panel, skin = Skins.Now.GetHashCode(), language = Words.Code, marks = _modules.Where(m => m.Mark != null).ToDictionary(m => m.Id, m => m.Mark), services = Shown.Select(s => ForScreen(s, "")), only = _only, player = playing, ask = await Asking(playing), panels = (await PhonePanels(true)).Select(p => p.Panel), item = of?.Playing ?? (of?.Episode != null ? of.EpisodeShow : null) ?? of?.Opened });
            case "POST /v1/stop": return await Stop() ? Ok() : Bad(Say("Nothing is open to stop."), 409);
            case "POST /v1/key": return await PadKey((string?)b["key"] ?? "") is { } cannot ? Bad(cannot) : Ok();
            case "GET /v1/subtitles" or "GET /v1/audio": return await Choices(path[4..]) is { } offered ? Ok(new { choices = offered }) : Bad(path == "/v1/audio" ? Say("Foyer cannot reach the languages of what is playing.") : Say("Foyer cannot reach the subtitles of what is playing."), 409);
            case "POST /v1/subtitles" or "POST /v1/audio":
                if (b["choice"] is not JsonValue which || (string?)b["name"] is not { Length: > 0 and < 200 } called) return Bad("Send {\"choice\": its place in the list, \"name\": its name}.");
                return await Choices(path[4..], (int)which, called) is { } after ? Ok(new { choices = after }) : Bad(Say("That could not be changed."), 409);
            case "GET /v1/panels": return Ok(new { panels = (await PhonePanels(false)).Select(p => p.Panel) });
            case "POST /v1/panels":
                var said = (string?)b["text"];
                if (said != null && string.IsNullOrWhiteSpace(said) || said == null && b["button"] == null || said?.Length > 2000) return Bad("Send {\"id\": the panel, \"button\": one of its buttons} or \"text\" to type.");
                return await PanelDo((string?)b["id"] ?? "", (string?)b["button"], said) ? Ok(new { panels = (await PhonePanels(false)).Select(p => p.Panel) }) : Bad(Say("That did not go through."), 409);
            case "POST /v1/answer":
                return await Answer((string?)b["id"] ?? "", b["choice"] is JsonValue pick ? (int)pick : null, (string?)b["pin"]) is { } not ? Bad(not, 409) : Ok();
            case "POST /v1/type":
                var typed = (string?)b["text"] ?? "";
                if (typed.Length > 100) return Bad(Say("That is too long to search for."));
                if (_active != null || _screen == "settings") { if (typed.Trim() == "") return Ok(); Show(null); }
                Post(new { type = "typed", text = typed, enter = (bool?)b["enter"] == true });
                return Ok();
            case "GET /v1/outputs": return Ok(OutputList());
            case "POST /v1/output":
                return (string?)b["screen"] is null && (string?)b["sound"] is null ? Bad("Send {\"screen\": id} or {\"sound\": id}.") : ChooseOutput((string?)b["screen"], (string?)b["sound"]) is { } no ? Bad(no) : Ok(OutputList());
            case "GET /v1/episodes": { var (seasons, at) = await PartsOf(q ?? ""); return Ok(new { seasons, at }); }
            case "GET /v1/together": return Ok(await Together(q ?? ""));
            case "GET /v1/recent": return Ok(new { items = _store.Recent });
            case "GET /v1/favourites": return Ok(new { items = _store.Favourites });
            case "POST /v1/favourite":
                if (ByKey((string?)b["key"] ?? "") is not { } keep) return Bad(Say("No title has that key."), 404);
                var added = _store.ToggleFavourite(keep);
                PushLibrary();
                return Ok(new { saved = added });
            case "POST /v1/forget": await FromShell(new JsonObject { ["type"] = "forget", ["key"] = (string?)b["key"] ?? "" }); return Ok();
            case "POST /v1/browse": return await Browse(b);
            case "GET /v1/options": return Ok(PhoneOptions());
            case "POST /v1/options":
                var change = new JsonObject();
                foreach (var (k, v) in b)
                    if (AllSwitches.Contains(k)) change[k] = (bool)v!;
                    else if (k == "skin" && (string?)v is { } skin && (skin == "" || Skins.All().Any(x => x.It.Id == skin)))
                        change["look"] = JsonSerializer.SerializeToNode(new Look { Skin = skin, Text = _store.Settings.Look.Text, Effects = _store.Settings.Look.Effects, Shortcut = _store.Settings.Look.Shortcut }, Store.Json);
                    else if (k == "effects" && v is JsonValue) { var wear = JsonSerializer.SerializeToNode(_store.Settings.Look, Store.Json)!.AsObject(); wear["effects"] = (bool)v; change["look"] = wear; }
                    else if (k == "language" && (string?)v is { } tongue) change["language"] = tongue;
                    else if (k == "region") { change["autoRegion"] = (string)v! == ""; if ((string)v! != "") change["region"] = (string)v!; }
                    else if (k == "hide" && Services.Get((string?)v) is { } off) change["hidden"] = JsonSerializer.SerializeToNode(_store.Settings.Hidden.Append(off.Id).Distinct());
                    else if (k == "show" && Services.Get((string?)v) is { } back) change["hidden"] = JsonSerializer.SerializeToNode(_store.Settings.Hidden.Where(x => x != back.Id));
                    else return Bad(Say("That option can only be changed on the PC."));
                if (change.Count > 0) await ChangeSettings(change);
                return Ok(PhoneOptions());
            case "GET /v1/search":
                if (string.IsNullOrWhiteSpace(q)) return Bad("Add ?q= with something to look for.");
                return Ok(new { items = OwnTitles(q, "all", null).Concat(await _catalogue.Find(q, "all", Searched, _store.Settings.Region, 20)) });
            case "POST /v1/play" or "POST /v1/pause" or "POST /v1/toggle" or "POST /v1/skip" or "POST /v1/next" or "POST /v1/previous":
                return await Do(path[4..]);
            case "POST /v1/seek":
                return Num("to") is { } to ? await Do("seekTo", to) : Num("by") is { } by ? await Do("seekBy", by) : Bad("Send {\"by\": seconds} or {\"to\": seconds}.");
            case "POST /v1/volume": return Num("level") is { } l ? await Do("volume", l) : Bad("Send {\"level\": 0 to 1}.");
            case "POST /v1/mute": return await Do("mute", b["on"] is JsonValue on ? ((bool)on ? 1 : 0) : null);
            case "POST /v1/rate": return Num("rate") is { } r ? await Do("rate", r) : Bad("Send {\"rate\": 0.5 to 2}.");
            case "POST /v1/fullscreen":
                await GoFull(b["on"] is JsonValue f ? (bool)f : !_isFull);
                Layout(); StateSoon();
                return Ok();
            case "POST /v1/panel":
                if ((string?)b["name"] is { } wanted && Extension(wanted)?.HasPanel != true) return Bad("Send {\"name\": " + string.Join(" or ", Extensions.Where(x => x.HasPanel).Select(x => x.Id)) + "}, or nothing to close.");
                ShowPanel((string?)b["name"]);
                return Ok();
            case "POST /v1/home": Show(null); return Ok();
            case "GET /v1/videos": return Ok(await FindVideos(q));
            case "POST /v1/watch":
                // The link of a video, pasted here or on the phone. It only ever leads to a service that takes links.
                if (Shown.Select(s => s.Pasted((string?)b["link"])).FirstOrDefault(u => u != null) is not { } video) return Bad(Say("That is not a link to a video."));
                await OpenUrl(video);
                return Ok();
            case "POST /v1/open":
                if ((string?)b["key"] is { } key)
                {
                    if (ByKey(key) is not { } item) return Bad(Say("No title has that key."), 404);
                    await OpenItem(item, (string?)b["service"], (bool?)b["play"] == true, (string?)b["episode"]);
                }
                else if ((string?)b["url"] is { } url) { if (!Services.IsWeb(url)) return Bad("Only http and https links can be opened."); await OpenUrl(url); }
                else if (Services.Get((string?)b["service"]) is { } s)
                {
                    var look = (string?)b["q"];
                    if (look?.Length > 100) return Bad(Say("That is too long to search for."));
                    await OpenService(s, !string.IsNullOrWhiteSpace(look) && s.Search != "" ? s.Search + Uri.EscapeDataString(look) : null);
                }
                else return Bad("Send a key, a url, or a service: " + string.Join(", ", Services.All.Select(x => x.Id)) + ".");
                return Ok();
            default:
                if (_modules.Find(m => m.Routes.Contains(method + " " + path)) is { } has) return await has.Api(method + " " + path, b, q);
                return Bad("No such command. See the README for the list.", 404);
        }
    }
}
