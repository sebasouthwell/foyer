using System.Windows;
using Microsoft.Web.WebView2.Core;
namespace Foyer;

// Browser extensions' own panels, beside the page.
public partial class MainWindow
{
    const string PhonePanel = "phone"; // drawn by Foyer's own screens (ui/phone-panel.js), so it has no page here

    /// <summary>Opens an extension's own panel beside the page, as Chrome's side panel or toolbar would. Null closes it.</summary>
    async void ShowPanel(string? kind)
    {
        try
        {
            if (kind != PhonePanel && Extension(kind)?.Loaded != true) kind = null;
            // Closing a panel in Chrome ends it. Left running, RemFluent's goes on pausing the video to read its audio menu.
            if (_panel != null && _panel != kind && _panels.TryGetValue(_panel, out var old)) old.Core?.Navigate("about:blank");
            _panel = kind;
            if (kind != null && kind != PhonePanel)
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
                var url = Extension(kind)!.PanelUrl(PanelHost());
                // Only the part after # may differ, which would not reload the panel by itself.
                if (v.Core!.Source != url) { if (v.Core.Source.StartsWith("chrome-extension:")) v.Core.Navigate("about:blank"); v.Core.Navigate(url); }
            }
            Layout();
            StateSoon();
        }
        catch (Exception e) { Store.Log("panel: " + e); Toast("The panel did not open: " + e.Message); }
    }

    /// <summary>The site a panel should work with: the service on screen, or the last one that was.</summary>
    string PanelHost()
    {
        var v = _active?.Service != null ? _active : _last?.Service != null ? _last : null;
        if (v == null) return "";
        return Uri.TryCreate(v.Core?.Source, UriKind.Absolute, out var u)
            ? v.Service!.Hosts.FirstOrDefault(h => Services.HostIs(u.Host, h)) ?? v.Service.Hosts[0] : v.Service!.Hosts[0];
    }

    async Task PreparePanel(View v)
    {
        await v.Ctl.EnsureCoreWebView2Async(_env);
        var c = v.Core!;
        c.Settings.AreHostObjectsAllowed = false;
        c.Settings.IsWebMessageEnabled = false;
        c.NewWindowRequested += async (_, e) => { e.Handled = true; await OpenUrl(e.Uri); };
        var x = Extension(v.Id)!;
        // Edge shows "blocked" in place of an add-on that is not ready yet (a cold start) or is switched off. Try again, then
        // switch it off and on, then give up.
        var tries = 0;
        c.NavigationCompleted += async (_, e) =>
        {
            if (e.IsSuccess) { if (c.Source.StartsWith("chrome-extension:")) tries = 0; return; }
            if (e.WebErrorStatus == CoreWebView2WebErrorStatus.OperationCanceled || _panel != v.Id) return;
            Store.Log($"panel {v.Id}: {e.WebErrorStatus}, try {++tries}");
            if (tries > 3) { tries = 0; ShowPanel(null); Toast($"{x.Name} would not open. Restart Foyer to load it again."); return; }
            try
            {
                if (tries == 3) await x.Restart();
                await Task.Delay(500);
                if (_panel == v.Id) c.Navigate(x.PanelUrl(PanelHost()));
            }
            catch (Exception why) { Store.Log("panel: " + why.Message); }
        };
        if (x.PanelScript is { } script) await c.AddScriptToExecuteOnDocumentCreatedAsync(script);
    }
}
