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
        type = "settings", settings = _store.Settings,
        modules = _modules.ToDictionary(m => m.Id, m => m.Status ?? new { }), offers = string.Join('|', _catalogue.More.Select(m => m.OffersMark)),
        remoteError = _store.Settings.Remote ? _remote.Error : null,
        remoteAddresses = _store.Settings.Remote && RemoteServer.Addresses(_store.Settings.RemotePort) is { Count: > 0 } at ? at.Prepend(RemoteServer.ByName(_store.Settings.RemotePort)).Select(Address) : [],
        apiError = _store.Settings.Api ? _api.Error : null,
        services = Services.All.Select(s => ForScreen(s)), dataDir = Store.DataDir,
        imports = Imports.All, importsRestart = Imports.NeedsRestart,
    });

    static object ForScreen(Service s) => new { s.Id, s.Name, s.Icon, search = s.Search != "", s.Module, wholeShow = s.WholeShow, note = s.SignOutNote };

    void PushState()
    {
        var c = _active?.Core;
        Post(new
        {
            type = "state", active = _active == null ? _screen : _active.Service?.Id ?? "web", tab = _active?.Id,
            url = c?.Source, title = c?.DocumentTitle, loading = _active?.Loading ?? false,
            canBack = c?.CanGoBack ?? false, canForward = c?.CanGoForward ?? false,
            open = _services.Keys, returnTo = _last?.Service?.Name ?? (_last == null ? null : "browser"),
            tabs = _tabs.Select(t => new { t.Id, title = t.Core?.DocumentTitle, icon = t.Core?.FaviconUri, audio = t.Core?.IsDocumentPlayingAudio ?? false }),
            maximised = WindowState == WindowState.Maximized, panel = _panel, panels = Panels(),
        });
    }

    IEnumerable<string> Panels() => Extensions.Where(x => x.Loaded).Select(x => x.Id);

    static Item ReadItem(JsonNode? n)
    {
        var i = n.Deserialize<Item>(Store.Json) ?? throw new JsonException();
        i.Offers = [.. i.Offers.Where(o => Services.Get(o.Service) != null && Services.IsWeb(o.Url))];
        if (!Services.IsWeb(i.Url)) i.Url = null;
        return i;
    }

    async Task FromShell(JsonObject m)
    {
        string? S(string k) => (string?)m[k];
        switch (S("type"))
        {
            case "ready": PushSettings(); Each(m => m.ScreensReady()); PushLibrary(); PushState(); break;
            case "module": if (_modules.Find(x => x.Id == S("id")) is { } to) await to.Message(S("act") ?? "", m); break;
            case "service": await OpenService(Services.Get(S("id"))!); break;
            case "serviceHome": await OpenService(Services.Get(S("id"))!, Services.Get(S("id"))!.Home); break;
            case "serviceSearch":
                { var s = Services.Get(S("id"))!; await OpenService(s, s.Search + Uri.EscapeDataString(S("q") ?? "")); break; }
            case "signIn": { var s = Services.Get(S("id"))!; await OpenService(s, s.SignIn); break; }
            case "signOut": await SignOut(Services.Get(S("id"))!); break;
            case "screen": Show(null, S("id") ?? "home"); break;
            case "return": if (_last != null) Show(_last); break;
            case "web": if (S("url") is { } u) await OpenUrl(u); else GoWeb(); break;
            case "webSearch": await OpenUrl("https://www.google.com/search?q=" + Uri.EscapeDataString(S("q") ?? "")); break;
            case "newTab": NewTabPage(); break;
            case "tab": if (_tabs.Find(t => t.Id == S("id")) is { } t1) Show(t1); break;
            case "closeTab": if (_tabs.Find(t => t.Id == S("id")) is { } t2) CloseTab(t2); break;
            case "back": _active?.Core?.GoBack(); break;
            case "forward": _active?.Core?.GoForward(); break;
            case "reload": _active?.Core?.Reload(); break;
            case "open": await OpenItem(ReadItem(m["item"]), S("service"), (bool?)m["play"] == true, S("episode")); break;
            case "soon": _ = _catalogue.Seasons(S("key") ?? "", Shown, _store.Settings.Region).ContinueWith(t => t.Exception); break;
            case "episodes":
                try { Post(new { type = "episodes", key = S("key"), seasons = await _catalogue.Seasons(S("key") ?? "", Shown, _store.Settings.Region) }); }
                catch (Exception e) when (e is System.Net.Http.HttpRequestException or TaskCanceledException) { Post(new { type = "episodes", key = S("key"), error = "The episode list could not be reached. Try again in a moment." }); }
                break;
            case "favourite":
                { var i = ReadItem(m["item"]); Toast((_store.ToggleFavourite(i) ? "Saved " : "Removed ") + i.Title); PushLibrary(); break; }
            case "savePage": await SavePage(); break;
            case "panel": { var k = S("id"); ShowPanel(k == _panel ? null : k); break; }
            case "options": _store.Settings.Options = !_store.Settings.Options; Layout(); PushSettings(); _store.Save(); break;
            case "importLook":
                try { Post(new { type = "import", found = await Imports.Look(S("url") ?? "") }); }
                catch (Exception e) when (e is System.IO.InvalidDataException or System.IO.IOException or System.Net.Http.HttpRequestException or TaskCanceledException)
                { Post(new { type = "import", error = e is System.IO.InvalidDataException ? e.Message : "GitHub could not be reached. Try again in a moment." }); }
                break;
            case "importAdd": Imports.Add(S("id") ?? "", S("commit") ?? ""); PushSettings(); break;
            case "importRemove": Imports.Remove(S("id") ?? ""); PushSettings(); break;
            case "removeDevice": _store.Settings.Devices = [.. _store.Settings.Devices.Where(d => d.Id != S("id"))]; _store.Save(); PushSettings(); break;
            case "forget": _store.Recent.RemoveAll(r => r.Key == S("key")); _store.Save(); foreach (var v in Views) v.Playing = null; PushLibrary(); break;
            case "clearRecent": _store.Recent.Clear(); _store.Save(); PushLibrary(); break;
            case "player": await Control(S("command")!, (double?)m["value"]); await PushPlayer(); break;
            case "find": await Find(m); break;
            case "settings": await ChangeSettings(m["change"]!.AsObject()); break;
            case "stop": await Stop(); break;
            case "full": await GoFull(!_isFull); break;
            case "outputs": PushOutputs(); break;
            case "output": if (ChooseOutput(S("screen"), S("sound")) is { } wrong) { Toast(wrong); PushOutputs(); } break;
            case "minimise": SystemCommands.MinimizeWindow(this); break;
            case "maximise": if (WindowState == WindowState.Maximized) SystemCommands.RestoreWindow(this); else SystemCommands.MaximizeWindow(this); break;
            case "close": Close(); break;
        }
    }
}
