using System.Text.Json;
using System.Text.Json.Nodes;
using System.Windows;
using Microsoft.Web.WebView2.Core;
namespace Foyer;

// Messages to and from Foyer's own screens (ui/app.js).
public partial class MainWindow
{
    void Post(object o)
    {
        if (_shell.CoreWebView2 != null) _shell.CoreWebView2.PostWebMessageAsJson(JsonSerializer.Serialize(o, Store.Json));
    }
    void Toast(string text) => Post(new { type = "toast", text });
    void StateSoon() { _stateSoon.Stop(); _stateSoon.Start(); }
    void PushLibrary() => Post(new { type = "library", favourites = _store.Favourites, recent = _store.Recent });
    void PushSettings() => Post(new
    {
        type = "settings", settings = _store.Settings, language = Words.Code, languages = Words.All(),
        modules = _modules.ToDictionary(m => m.Id, m => m.Status ?? new { }), offers = string.Join('|', _catalogue.More.Select(m => m.OffersMark)),
        only = _only, remoteError = _store.Settings.Remote ? _remote.Error : null,
        remoteAddresses = _store.Settings.Remote && RemoteServer.Addresses(_store.Settings.RemotePort) is { Count: > 0 } at ? at.Prepend(RemoteServer.ByName(_store.Settings.RemotePort)).Select(Address) : [],
        apiError = _store.Settings.Api ? _api.Error : null,
        services = Services.All.Select(s => ForScreen(s)), dataDir = Store.DataDir,
        imports = Imports.All, skin = Skins.Now, skins = Skins.List(), importsRestart = Imports.NeedsRestart, extras = Extras.List(_modules), importNews = Imports.News, importTrouble = Imports.Trouble,
    });

    static object ForScreen(Service s, string pictures = "https://foyer-pictures.example") => new { s.Id, Name = Say(s.Name), icon = Icons.For(s, pictures), ownIcon = Icons.IsOwn(s.Id), iconBack = Icons.IsOwn(s.Id) ? null : s.IconBack, search = s.Search != "", paste = s.PasteLink?[0], s.Module, wholeShow = s.WholeShow, note = s.SignOutNote };

    void PushState()
    {
        var c = _active?.Core;
        Post(new
        {
            type = "state", active = _active == null ? _screen : _active.Service?.Id ?? "web", tab = _active?.Id,
            url = c?.Source, title = c?.DocumentTitle, loading = _active?.Loading ?? false,
            canBack = c?.CanGoBack ?? false, canForward = c?.CanGoForward ?? false,
            open = _services.Keys, returnTo = _last?.Service?.Name ?? (_last == null ? null : Say("browser")),
            tabs = _tabs.Select(t => new { t.Id, title = t.Core?.DocumentTitle, icon = t.Core?.FaviconUri, audio = t.Core?.IsDocumentPlayingAudio ?? false }),
            maximised = WindowState == WindowState.Maximized, panel = _panel, panels = Panels(),
        });
    }

    IEnumerable<string> Panels() => Extensions.Where(x => x.Loaded && x.HasPanel).Select(x => x.Id);

    static Item ReadItem(JsonNode? n)
    {
        var i = n.Deserialize<Item>(Store.Json) ?? throw new JsonException();
        i.Offers = [.. i.Offers.Where(o => Services.Get(o.Service) != null && Services.IsWeb(o.Url))];
        if (!Services.IsWeb(i.Url)) i.Url = null;
        return i;
    }

    async Task LookAt(Func<Task<Imports.Import>> look)
    {
        try { Post(new { type = "import", found = await look() }); }
        catch (Exception e) when (e is System.IO.InvalidDataException or System.IO.IOException or UnauthorizedAccessException or System.Net.Http.HttpRequestException or TaskCanceledException)
        { Post(new { type = "import", error = e is System.IO.InvalidDataException ? e.Message : e is System.IO.IOException or UnauthorizedAccessException ? Say("That could not be read.") : Say("GitHub could not be reached. Try again in a moment.") }); }
    }

    async Task FromShell(JsonObject m)
    {
        string? S(string k) => (string?)m[k];
        switch (S("type"))
        {
            case "ready": PushSettings(); Each(m => m.ScreensReady()); PushLibrary(); PushState(); PushControllers(); PushAbout(); _screensReady.TrySetResult(); Link.Register(_store.Settings.Links); break;
            case "module": if (_modules.Find(x => x.Id == S("id")) is { } to) await to.Message(S("act") ?? "", m); break;
            case "service": await OpenService(Services.Get(S("id"))!); break;
            case "serviceHome": { var s = Services.Get(S("id"))!; await OpenService(s, s.PasteLink == null ? s.Home : null); break; }
            case "serviceSearch":
                { var s = Services.Get(S("id"))!; await OpenService(s, s.Search + Uri.EscapeDataString(S("q") ?? "")); break; }
            case "signIn": { var s = Services.Get(S("id"))!; await OpenService(s, s.SignIn); break; }
            case "signOut": await SignOut(Services.Get(S("id"))!); break;
            case "screen": Show(null, S("id") ?? "home"); break;
            case "return": if (_last != null) Show(_last); break;
            case "web": if (S("url") is { } u) await OpenUrl(u); else GoWeb(); break;
            case "videos": Post(new { type = "videos", q = S("q"), found = await FindVideos(S("q")) }); break;
            case "webSearch": await OpenUrl("https://www.google.com/search?q=" + Uri.EscapeDataString(S("q") ?? "")); break;
            case "newTab": NewTabPage(); break;
            case "tab": if (_tabs.Find(t => t.Id == S("id")) is { } t1) Show(t1); break;
            case "closeTab": if (_tabs.Find(t => t.Id == S("id")) is { } t2) CloseTab(t2); break;
            case "back": _active?.Core?.GoBack(); break;
            case "forward": _active?.Core?.GoForward(); break;
            case "reload": _active?.Core?.Reload(); break;
            case "open": await OpenItem(ReadItem(m["item"]), S("service"), (bool?)m["play"] == true, S("episode")); break;
            case "soon": _ = PartsOf(S("key") ?? "").ContinueWith(t => t.Exception); break;
            case "episodes":
                try { var (seasons, at) = await PartsOf(S("key") ?? ""); Post(new { type = "episodes", key = S("key"), seasons, at }); }
                catch (Exception e) when (e is System.Net.Http.HttpRequestException or TaskCanceledException) { Post(new { type = "episodes", key = S("key"), error = Say("The episode list could not be reached. Try again in a moment.") }); }
                break;
            case "favourite":
                { var i = ReadItem(m["item"]); Toast(_store.ToggleFavourite(i) ? Say($"Saved {i.Title}") : Say($"Removed {i.Title}")); PushLibrary(); break; }
            case "savePage": await SavePage(); break;
            case "panel": { var k = S("id"); var page = (bool?)m["options"] == true ? Extension(k)?.OptionsPage : null; ShowPanel(k == _panel && page == _panelPage ? null : k, page); break; }
            case "extensionList":
                { var not = Extensions.Where(x => x is not AddedExtension).Select(x => x.BrowserId).OfType<string>().ToHashSet(); Post(new { type = "extension", list = await Task.Run(() => AddedExtension.InBrowsers(not)) }); break; }
            case "extensionLook": await LookAtExtension(S("id")); break;
            case "extensionAdd": await AddExtension(S("id") ?? ""); break;
            case "extensionRemove": await RemoveExtension(S("key") ?? ""); break;
            case "options": _store.Settings.Options = !_store.Settings.Options; Layout(); PushSettings(); _store.Save(); break;
            case "importLook": await LookAt(() => Imports.Look(S("url") ?? "")); break;
            case "importFile":
                var pick = Environment.GetEnvironmentVariable("FOYER_PICK");
                if (pick == null)
                {
                    var ask = new Microsoft.Win32.OpenFileDialog { Title = Say("Choose an app or a skin"), Filter = Say("For Foyer") + " (*.zip, foyer.json)|*.zip;foyer.json" };
                    if (ask.ShowDialog(this) == true) pick = ask.FileName;
                }
                if (pick == null) Post(new { type = "import" }); else await LookAt(() => Imports.LookAtFile(pick));
                break;
            case "iconPick" when Services.Get(S("id")) is { } its:
                var pic = Environment.GetEnvironmentVariable("FOYER_PICK");
                if (pic == null)
                {
                    var ask = new Microsoft.Win32.OpenFileDialog { Title = Say($"Choose a picture for {its.Name}"), Filter = Say("Pictures") + " (*.png, *.jpg, *.webp, *.ico)|*.png;*.jpg;*.jpeg;*.webp;*.ico" };
                    if (ask.ShowDialog(this) == true) pic = ask.FileName;
                }
                if (pic != null) try { Icons.Choose(its, pic); PushSettings(); } catch (Exception e) when (e is System.IO.IOException or System.IO.InvalidDataException or UnauthorizedAccessException) { Toast(e.Message); }
                break;
            case "iconReset" when Services.Get(S("id")) is { } its: Icons.Forget(its); PushSettings(); break;
            case "importAdd": Imports.Add(S("id") ?? "", S("commit") ?? ""); DressUp(false); PushSettings(); break;
            case "extraGet": await GetExtra(S("id") ?? ""); break;
            case "importRemove": Imports.Remove(S("id") ?? ""); DressUp(true); PushSettings(); break;
            case "removeDevice": _store.Settings.Devices = [.. _store.Settings.Devices.Where(d => d.Id != S("id"))]; _store.Save(); PushSettings(); break;
            case "forget": _store.Recent.RemoveAll(r => r.Key == S("key")); _store.Save(); foreach (var v in Views) v.Playing = null; PushLibrary(); break;
            case "clearRecent": _store.Recent.Clear(); _store.Save(); PushLibrary(); break;
            case "player": await Control(S("command")!, (double?)m["value"]); await PushPlayer(); break;
            case "find": await Find(m); break;
            case "settings": await ChangeSettings(m["change"]!.AsObject()); Link.Register(_store.Settings.Links); break;
            case "stop": await Stop(); break;
            case "full": await GoFull(!_isFull); break;
            case "news": ShowNews((string?)m["title"] ?? "", (string?)m["text"] ?? "", (string?)m["tab"] ?? "about", (double)m["right"]!, (double)m["top"]!); break;
            case "newsAway": HideNews(); break;
            case "updateLook": await LookForUpdate(true); break;
            case "update": await Update(); break;
            case "updatePage": OpenReleases(); break;
            case "support": OpenSupport(); break;
            case "outputs": PushOutputs(); break;
            case "output": if (ChooseOutput(S("screen"), S("sound")) is { } wrong) { Toast(wrong); PushOutputs(); } break;
            case "minimise": SystemCommands.MinimizeWindow(this); break;
            case "maximise": if (WindowState == WindowState.Maximized) SystemCommands.RestoreWindow(this); else SystemCommands.MaximizeWindow(this); break;
            case "close": Close(); break;
        }
    }
}
