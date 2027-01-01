using System.IO;
using System.Text.Json;
using System.Text.RegularExpressions;
using System.Windows;
using System.Windows.Threading;
using Microsoft.Web.WebView2.Core;
namespace Foyer;

// The pages: one for each service, and browser tabs.
public partial class MainWindow
{
    /// <summary>
    /// Opens the services the user actually uses in the background, one at a time, so the first switch is instant.
    /// </summary>
    async Task Preload()
    {
        await Task.Delay(1500);
        foreach (var s in Shown.Where(s => _store.Settings.Preload && _store.Settings.Used.Contains(s.Id) && s.PasteLink == null).ToList())
        {
            if (_services.ContainsKey(s.Id)) continue;
            var v = _services[s.Id] = Create(s.Id, s);
            v.Ctl.Visibility = Visibility.Hidden;
            v.Held = true; // nothing should be heard before it is asked for
            await v.Prepared;
            if (v.Core!.Source is "about:blank" or "") v.Core.Navigate(s.Home);
            for (var i = 0; i < 40 && v.Loading; i++) await Task.Delay(250);
            StateSoon();
        }
    }

    IEnumerable<View> Views => _services.Values.Concat(_tabs);
    IEnumerable<Service> Shown => Services.All.Where(s => !_store.Settings.Hidden.Contains(s.Id));

    View Create(string id, Service? service)
    {
        var v = new View { Id = id, Service = service };
        Stage.Children.Add(v.Ctl);
        v.Prepared = Prepare(v);
        // Extensions only reach pages opened after they load, so the very first page waits for them.
        v.Ready = Task.WhenAll(v.Prepared, _extensionsReady ??= ExtensionsReady());
        return v;
    }

    Task? _extensionsReady;
    async Task ExtensionsReady()
    {
        for (var i = 0; i < 60 && Extensions.Any(x => !x.Decided); i++)
            await Task.Delay(50);
    }

    async Task Prepare(View v)
    {
        await v.Ctl.EnsureCoreWebView2Async(_env);
        var c = v.Core!;
        c.Settings.AreHostObjectsAllowed = false;
        c.Settings.IsWebMessageEnabled = false;
        c.Settings.IsStatusBarEnabled = false;
        c.FrameCreated += (_, e) =>
        {
            v.Frames.Add(e.Frame);
            e.Frame.Destroyed += (_, _) => v.Frames.Remove(e.Frame);
        };
        await c.AddScriptToExecuteOnDocumentCreatedAsync(PlayerScript());
        c.NavigationStarting += (_, e) =>
        {
            // An advert may also lead away from the page that plays, by way of an address of the service's own.
            if (Watched(v) && v.Service!.LeadsAway(e.Uri))
            { e.Cancel = true; v.Loading = false; Aside(e.Uri); StateSoon(); return; }
            v.Loading = true; StateSoon();
        };
        c.ContentLoading += (_, _) => v.Fresh();
        c.IsMuted = v.Held;
        v.Ctl.GotFocus += (_, _) => HideNews();
        c.DOMContentLoaded += (_, _) => { if (v.Held) Quiet(v); };
        c.NavigationCompleted += (_, e) => { if (!e.IsSuccess && e.WebErrorStatus != CoreWebView2WebErrorStatus.OperationCanceled) Store.Log($"page failed, {(Uri.TryCreate(c.Source, UriKind.Absolute, out var u) ? u.Scheme + "://" + u.Host : "")}: {e.WebErrorStatus}"); v.Loading = false; if (v.Held) Quiet(v); StateSoon(); };
        c.SourceChanged += (_, _) =>
        {
            // Back at a service's front page, whatever Foyer opened there is no longer what is on screen.
            if (v.Service != null && Uri.TryCreate(c.Source, UriKind.Absolute, out var u)
                && Regex.IsMatch(u.AbsolutePath, "^/([a-z]{2}(-[a-z]{2})?/)?(browse|home|discover|region/[a-z]+)?/?$")) v.Opened = null;
            StateSoon();
        };
        c.HistoryChanged += (_, _) => StateSoon();
        c.DocumentTitleChanged += (_, _) => StateSoon();
        c.FaviconChanged += async (_, _) =>
        {
            StateSoon();
            if (v.Service is { } s && c.FaviconUri != "" && await Icons.FromPage(s, c.Source, await c.ExecuteScriptAsync(Icons.Script), () => c.GetFaviconAsync(CoreWebView2FaviconImageFormat.Png))) PushSettings();
        };
        c.IsDocumentPlayingAudioChanged += (_, _) =>
        {
            if (c.IsDocumentPlayingAudio)
            {
                if (v.Held) Quiet(v);
                else foreach (var x in Views.Where(x => x != v && !x.Held).ToList()) Quiet(x);
            }
            StateSoon();
        };
        c.ContainsFullScreenElementChanged += (_, _) => Layout();
        c.WindowCloseRequested += (_, _) => { if (v.Service == null) CloseTab(v); };
        c.ProcessFailed += (_, e) =>
        {
            Store.Log($"{v.Id}: {e.ProcessFailedKind}");
            if (e.ProcessFailedKind == CoreWebView2ProcessFailedKind.RenderProcessExited) c.Reload();
        };
        c.NewWindowRequested += async (_, e) =>
        {
            var target = Services.ForUrl(e.Uri);
            // Pressing an advert, to pause it for one, opens the advertiser's page. That waits in the browser, so that what is
            // being watched stays on screen. A window with a size of its own is a sign-in or the like, and is shown.
            if (Watched(v) && !e.WindowFeatures.HasSize) { e.Handled = true; Aside(e.Uri); return; }
            if (v.Service != null && target == v.Service && !e.WindowFeatures.HasSize)
            { e.Handled = true; c.Navigate(e.Uri); return; }
            // Sign-in pop-ups need a real opener, so hand the new tab's page back to the caller.
            var d = e.GetDeferral();
            try
            {
                var tab = NewTab();
                await tab.Ready;
                e.NewWindow = tab.Core;
                e.Handled = true;
            }
            finally { d.Complete(); }
        };
    }

    string PlayerScript() => UiScripts.Player(_modules, SkipConfig());
    string SkipConfig() => JsonSerializer.Serialize(new
    { _store.Settings.SkipAds, _store.Settings.SkipIntros, _store.Settings.NextEpisode }, Store.Json);

    /// <summary>Whether this is a service on screen, still at the address where it was playing something aloud.</summary>
    bool Watched(View v) => v == _active && View.Keeps(v.Service, v.Watching, v.Core?.Source);
    View? _aside; // the tab for pages opened from something that plays; one is enough
    async void Aside(string url)
    {
        if (!url.StartsWith("http", StringComparison.OrdinalIgnoreCase)) return;
        if (_aside == null || !_tabs.Contains(_aside)) _aside = NewTab(false);
        var tab = _aside;
        try { await tab.Ready; tab.Core?.Navigate(url); Toast(Say("The page this opened is waiting in the browser")); }
        catch (Exception e) { Store.Log("page set aside: " + e.Message); }
    }
    View NewTab(bool show = true)
    {
        var v = Create("tab" + ++_tabNo, null);
        _tabs.Add(v);
        if (show) Show(v); else { v.Held = true; v.Ctl.Visibility = Visibility.Hidden; StateSoon(); }
        return v;
    }

    /// <summary>For a service that is used by pasting a link: back to the video that is open, or the box to paste one in.</summary>
    void AskForLink(Service s)
    {
        if (_services.TryGetValue(s.Id, out var v) && _active != v && s.Video(v.Core?.Source) != null) { Show(v); return; }
        Show(null, "home"); Post(new { type = "paste", id = s.Id }); _shell.Focus();
    }

    async Task OpenService(Service s, string? url = null)
    {
        if (url == null && s.PasteLink != null) { AskForLink(s); return; }
        if (!_services.TryGetValue(s.Id, out var v))
        {
            _services[s.Id] = v = Create(s.Id, s);
            url ??= s.Home;
        }
        Each(m => m.ServiceOpened(s));
        if (!_store.Settings.Used.Contains(s.Id)) { _store.Settings.Used.Add(s.Id); _store.Save(); }
        Show(v);
        await v.Ready;
        if (url != null) { v.Opened = null; v.Core!.Navigate(url); }
    }

    async Task OpenUrl(string url)
    {
        if (!Services.IsWeb(url)) return;
        if (Services.ForUrl(url) is { } s && !_store.Settings.Hidden.Contains(s.Id))
        {
            var video = s.Pasted(url);
            await OpenService(s, video ?? url);
            if (video != null) _ = StartPlaying(_services[s.Id], null, video);
            return;
        }
        var t = NewTab();
        await t.Ready;
        t.Core!.Navigate(url);
    }

    /// <summary>Mutes a page at once and pauses it. It stays that way, even if it was still loading, until it is shown.</summary>
    static void Quiet(View x)
    {
        x.Held = true;
        if (x.Core != null) x.Core.IsMuted = true;
        _ = x.Ask("f.hold()");
    }

    void Show(View? v, string screen = "home")
    {
        var from = _active;
        HideNews();
        if (from != null && from != v)
        {
            _last = from;
            // A film should not carry on behind the home screen. Browser tabs keep playing, as they do in any browser.
            // Sound without a picture is worth having while looking around, so it stops only for another service.
        }
        // Only one page may be heard. Listening goes on over a web page until that page makes a sound of its own.
        foreach (var x in Views.Where(x => x != v && !x.Held).ToList())
        {
            var audio = x.Service?.Audio == true;
            var stays = v == null ? audio || x.Service == null : audio && v.Service == null && v.Core?.IsDocumentPlayingAudio != true;
            if (!stays) Quiet(x);
        }
        if (v != null) v.Held = false;
        if (v?.Core != null) v.Core.IsMuted = false;
        if (from != v) { _userFull = false; if (from?.Core?.ContainsFullScreenElement == true) _ = from.Fetch("document.exitFullscreen()"); }
        _active = v;
        if (v == null) { _screen = screen; Each(m => m.HomeShown()); }
        foreach (var x in Views)
            x.Ctl.Visibility = x == v ? Visibility.Visible : Visibility.Collapsed;
        Layout();
        if (v != null)
        {
            _last = v;
            if (from != v) _ = v.Ask("f.release()");
            if (_panel != null && v.Service != null && from != v) ShowPanel(_panel, _panelPage); // follow the service on screen
            Dispatcher.BeginInvoke(() => { if (_active == v) v.Ctl.Focus(); }, DispatcherPriority.Input);
        }
        else _shell.Focus();
        StateSoon();
    }

    /// <summary>Lets go of a service's page altogether; the next visit starts it afresh.</summary>
    void CloseService(string id)
    {
        if (!_services.Remove(id, out var v)) return;
        if (_active == v) Show(null);
        if (_last == v) _last = null;
        if (_playerView == v) _playerView = null;
        Stage.Children.Remove(v.Ctl);
        v.Ctl.Dispose();
        StateSoon();
    }

    void CloseTab(View v)
    {
        var i = _tabs.IndexOf(v);
        if (i < 0) return;
        _tabs.Remove(v);
        if (_last == v) _last = null;
        if (_playerView == v) _playerView = null;
        if (_active == v) { _active = null; Show(_tabs.Count > 0 ? _tabs[Math.Min(i, _tabs.Count - 1)] : null); }
        // Let the browser finish raising the event that brought us here before it is torn down.
        Dispatcher.BeginInvoke(() => { Stage.Children.Remove(v.Ctl); v.Ctl.Dispose(); });
        StateSoon();
    }
}
