using System.IO;
using System.Windows;
using Microsoft.Web.WebView2.Core;
namespace Foyer;

// Browser extensions' own panels, beside the page.
public partial class MainWindow
{
    bool IsOwn(string? panel) => panel is "phone" or "skins" or "extensions" || _modules.Any(m => m.OwnPanel && m.Id == panel); // drawn by Foyer's own screens (ui/phone-panel.js, ui/look.js, ui/extensions.js), so they have no page here

    /// <summary>Opens an extension's own panel beside the page, as Chrome's side panel or toolbar would. Null closes it.</summary>
    async void ShowPanel(string? kind, string? page = null)
    {
        try
        {
            if (!IsOwn(kind) && Extension(kind) is not { Loaded: true, HasPanel: true }) kind = null;
            // Closing a panel in Chrome ends it. Left running, RemFluent's goes on pausing the video to read its audio menu.
            if (_panel != null && _panel != kind && _panels.TryGetValue(_panel, out var old)) old.Core?.Navigate("about:blank");
            _panel = kind;
            _panelPage = page;
            if (kind != null && !IsOwn(kind))
            {
                if (!_panels.TryGetValue(kind, out var v))
                {
                    _panels[kind] = v = new View { Id = kind };
                    Side.Children.Add(v.Ctl);
                    Side.Visibility = Visibility.Visible;
                    v.Prepared = PreparePanel(v);
                }
                Layout();
                await v.Prepared;
                if (_panel != kind) return;
                var url = PanelAddress(Extension(kind)!);
                // Only the part after # may differ, which would not reload the panel by itself.
                if (v.Core!.Source != url) { if (v.Core.Source.StartsWith("chrome-extension:")) v.Core.Navigate("about:blank"); v.Core.Navigate(url); }
            }
            Layout();
            StateSoon();
        }
        catch (Exception e) { Store.Log("panel: " + e); Toast(Say($"The panel did not open: {e.Message}")); }
    }

    /// <summary>The site a panel should work with: the service on screen, or the last one that was.</summary>
    string PanelHost(bool any)
    {
        if (any && _active is { Service: null } tab && Uri.TryCreate(tab.Core?.Source, UriKind.Absolute, out var at)) return at.Host;
        var v = _active?.Service != null ? _active : _last?.Service != null ? _last : null;
        if (v == null) return "";
        return Uri.TryCreate(v.Core?.Source, UriKind.Absolute, out var u)
            ? v.Service!.Hosts.FirstOrDefault(h => Services.HostIs(u.Host, h)) ?? v.Service.Hosts[0] : v.Service!.Hosts[0];
    }

    string PanelAddress(ExtensionModule x) => _panelPage is { } page ? $"chrome-extension://{x.ExtensionId}/{AddedExtension.WithSite(page, PanelHost(x.AnySite))}" : x.PanelUrl(PanelHost(x.AnySite));

    // ---- extensions the user adds, see Modules/AddedExtension.cs ----
    async Task LookAtExtension(string? id)
    {
        try
        {
            if (id != null) { Post(new { type = "extension", found = await Task.Run(() => AddedExtension.LookInBrowser(id)) }); return; }
            var file = Environment.GetEnvironmentVariable("FOYER_PICK");
            if (file == null)
            {
                var ask = new Microsoft.Win32.OpenFileDialog { Title = Say("Choose an extension"), Filter = Say("Extensions") + " (*.crx, *.zip, manifest.json)|*.crx;*.zip;manifest.json" };
                if (ask.ShowDialog(this) == true) file = ask.FileName;
            }
            Post(file == null ? new { type = "extension" } : new { type = "extension", found = await Task.Run(() => AddedExtension.LookAtFile(file)) });
        }
        catch (Exception e) when (e is System.IO.IOException or System.IO.InvalidDataException or UnauthorizedAccessException or System.Text.Json.JsonException or InvalidOperationException)
        { Post(new { type = "extension", error = e is System.IO.InvalidDataException ? e.Message : Say("That could not be read.") }); }
    }

    /// <summary>Downloads an extra and starts it at once. A newer version of one that runs already waits for the next start.</summary>
    async Task GetExtra(string id)
    {
        var before = Imports.Mark();
        try { await Extras.Get(id, PushSettings); }
        catch (Exception e) when (e is System.Net.Http.HttpRequestException or TaskCanceledException or IOException or UnauthorizedAccessException or InvalidDataException)
        { Store.Log($"extra {id}: {e.Message}"); Toast(e is InvalidDataException ? e.Message : Say("It could not be downloaded. Check the internet connection and try again.")); return; }
        // A newer one over one that runs: it starts with Foyer.
        if (_modules.Any(m => m.Id == id) || Module.Late(id, _modules) is not { } it) { PushSettings(); Toast(Say("Downloaded. Close Foyer and open it again to finish.")); return; }
        it.Host = this;
        _store.Fill(it.Settings);
        _modules = [.. _modules, it];
        Imports.InUse(before);
        Words.Use(_store.Settings.Language);
        var c = _shell.CoreWebView2;
        c.RemoveScriptToExecuteOnDocumentCreated(_list);
        _list = await c.AddScriptToExecuteOnDocumentCreatedAsync(UiScripts.List(_modules, "pc.js"));
        try { it.Start(); } catch (Exception e) { Store.Log($"module {it.Id}: {e}"); }
        PushSettings();
        Post(new { type = "plug", id, list = UiScripts.List(_modules, "pc.js"), from = $"https://{UiScripts.ImportsHost}/{it.From}/modules/{id}/ui/" });
        Toast(Say($"{it.Manifest.Name} is ready"));
    }

    async Task AddExtension(string id)
    {
        await DropExtension(id, false);
        var x = await Task.Run(() => AddedExtension.Keep(id));
        x.Host = this;
        _store.Settings.Put(x.Switch, true);
        _store.Save();
        _modules = [.. _modules, x];
        await x.Load();
        PushSettings();
        StateSoon();
        Toast(x.Loaded ? Say($"{x.Name} is on. Reload any open page to use it there.") : $"{x.Name}: {x.State}");
    }

    async Task RemoveExtension(string id)
    {
        if (await DropExtension(id, true) is { } x) Toast(Say($"{x.Name} is removed. Reload any open page to be rid of it there."));
        PushSettings();
        StateSoon();
    }

    async Task<AddedExtension?> DropExtension(string id, bool forGood)
    {
        if (_modules.OfType<AddedExtension>().FirstOrDefault(m => m.Key == id) is not { } x) return null;
        if (_panel == x.Id) ShowPanel(null);
        if (_panels.Remove(x.Id, out var v)) { Side.Children.Remove(v.Ctl); v.Ctl.Dispose(); }
        _modules = [.. _modules.Where(m => m != x)];
        if (forGood) { await x.Remove(); _store.Settings.More?.Remove(x.Switch); _store.Save(); }
        return x;
    }

    async Task PreparePanel(View v)
    {
        await v.Ctl.EnsureCoreWebView2Async(_env);
        var c = v.Core!;
        c.Settings.AreHostObjectsAllowed = false;
        c.Settings.IsWebMessageEnabled = false;
        c.NewWindowRequested += async (_, e) => { e.Handled = true; if (e.Uri.StartsWith($"chrome-extension://{Extension(v.Id)?.ExtensionId}/")) c.Navigate(e.Uri); else if (Services.IsWeb(e.Uri)) await OpenUrl(e.Uri); };
        var x = Extension(v.Id)!;
        if (x is AddedExtension) c.WindowCloseRequested += (_, _) => { if (_panel == v.Id) ShowPanel(null); };
        // Edge shows "blocked" in place of an add-on that is not ready yet (a cold start) or is switched off. Try again, then
        // switch it off and on, then give up.
        var tries = 0;
        c.NavigationCompleted += async (_, e) =>
        {
            if (e.IsSuccess) { 
                if (!c.Source.StartsWith("chrome-extension:")) return;
                tries = 0;
                if (v.Refused) { v.Refused = false; Layout(); }
                if (x is not AddedExtension own) return;
                await Task.Delay(300); // most draw themselves after loading
                if (_panel == v.Id && double.TryParse(await c.ExecuteScriptAsync("Math.max(document.body?.scrollWidth || 0, document.body?.offsetWidth || 0)"), out var wants) && own.Fit(wants)) { PushSettings(); Layout(); }
                return;
            }
            if (e.WebErrorStatus == CoreWebView2WebErrorStatus.OperationCanceled || _panel != v.Id) return;
            Store.Log($"panel {v.Id}: {e.WebErrorStatus}, try {++tries}");
            v.Refused = true; // the "blocked" page is not worth showing while this is put right
            Layout();
            if (tries > 3) { tries = 0; ShowPanel(null); Toast(Say($"{x.Name} would not open. Restart Foyer to load it again.")); return; }
            try
            {
                if (tries == 2) await x.Restart();
                await Task.Delay(500);
                if (_panel == v.Id) c.Navigate(PanelAddress(x));
            }
            catch (Exception why) { Store.Log("panel: " + why.Message); }
        };
        if (x.PanelScript is { } script) await c.AddScriptToExecuteOnDocumentCreatedAsync(script);
    }
}
