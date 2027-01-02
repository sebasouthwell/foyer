using System.IO;
using System.Text.Json.Nodes;
using System.Windows;
using System.Windows.Shell;
using System.Windows.Threading;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.Wpf;
namespace Foyer;

public partial class MainWindow : Window
{
    // These match the sizes in ui/style.css.
    const double Bar = 60, Rail = 76, TabStrip = 42, OptionStrip = 50, PhoneWidth = 340;
    const string ShellOrigin = "https://foyer.example/";

    readonly Store _store = Store.Load();
    readonly Catalogue _catalogue = new();
    readonly SeriesFinder _series = new();
    readonly LocalApi _api;
    readonly RemoteServer _remote;
    CodeWindow? _code;
    readonly WebView2 _shell = new() { DefaultBackgroundColor = System.Drawing.Color.FromArgb(12, 34, 38) };
    readonly Dictionary<string, View> _services = [];
    readonly List<View> _tabs = [];
    readonly DispatcherTimer _tick = new() { Interval = TimeSpan.FromSeconds(1) };
    readonly DispatcherTimer _stateSoon = new() { Interval = TimeSpan.FromMilliseconds(16) };
    CoreWebView2Environment _env = null!;
    View? _active;          // what is on screen; null while Foyer's own screens are showing
    View? _last;            // what to return to
    View? _playerView;      // last view that had a video
    string _screen = "home";
    bool _userFull, _isFull, _wasMaximised;
    WindowState _beforeFull;
    int _tabNo;
    readonly Dictionary<string, View> _panels = []; // extension panels, beside the page
    readonly WebView2 _keeper = new() { Visibility = Visibility.Hidden };
    string? _panelPage;     // set when it shows something other than its usual page
    string? _panel;         // the one that is open
    CancellationTokenSource? _search;

    public MainWindow()
    {
        InitializeComponent();
        PlugIn();
        Words.Use(_store.Settings.Language);
        DressUp(true);
        WindowChrome.SetWindowChrome(this, Chrome());
        _api = new LocalApi((m, p, b, q) => Dispatcher.InvokeAsync(() => ApiCall(m, p, b, q)).Task.Unwrap());
        _remote = new RemoteServer((m, p, b, q) => Dispatcher.InvokeAsync(() => ApiCall(m, p, b, q)).Task.Unwrap(),
            (code, name, ends, refuse) => Dispatcher.BeginInvoke(() => ShowCode(code, name, ends, refuse)),
            () => _store.Settings.Devices.ToList(),
            _modules, p => Dispatcher.InvokeAsync(() => Picture(p)).Task.Unwrap(),
            d => Dispatcher.InvokeAsync(() =>
            {
                _store.Settings.Devices = [.. _store.Settings.Devices, d];
                _store.Save(); PushSettings(); Toast(Say($"{d.Name} can now control Foyer"));
            }).Task);
        if (_store.Settings.Window is [var l, var t, var w, var h] && w >= 600 && h >= 400
            && l < SystemParameters.VirtualScreenLeft + SystemParameters.VirtualScreenWidth - 100 && t >= SystemParameters.VirtualScreenTop - 10
            && l + w > SystemParameters.VirtualScreenLeft + 100 && t < SystemParameters.VirtualScreenTop + SystemParameters.VirtualScreenHeight - 100)
        {
            WindowStartupLocation = WindowStartupLocation.Manual;
            (Left, Top, Width, Height) = (l, t, w, h);
        }
        if (_store.Settings.Maximised) WindowState = WindowState.Maximized;
        PreviewKeyDown += OnKey;
        StateChanged += (_, _) => { Layout(); StateSoon(); };
        Deactivated += (_, _) => HideNews(); LocationChanged += (_, _) => HideNews(); SizeChanged += (_, _) => HideNews();
        Loaded += async (_, _) => await Init();
        Closing += (_, e) =>
        {
            // The WebView2 control closes its whole parent window when any page calls window.close(), which every
            // sign-in pop-up does. Only that tab should go (see WindowCloseRequested in Prepare).
            if (new System.Diagnostics.StackTrace().GetFrames().Any(f => f.GetMethod()?.DeclaringType?.Name == "WebView2Base"))
            { e.Cancel = true; return; }
            if (!_isFull)
            {
                var r = RestoreBounds;
                if (!r.IsEmpty) _store.Settings.Window = [r.Left, r.Top, r.Width, r.Height];
                _store.Settings.Maximised = WindowState == WindowState.Minimized ? _wasMaximised : WindowState == WindowState.Maximized;
            }
            System.Net.NetworkInformation.NetworkChange.NetworkAddressChanged -= NetworkChanged;
            if (_store.Settings.Sound != null) Outputs.Send(SoundProcesses(), null);
            _store.Save();
            _api.Dispose();
            _remote.Dispose();
            _code?.Close();
        };
        Closed += (_, _) => CloseBrowser();
        _tick.Tick += async (_, _) => await PushPlayer();
        _stateSoon.Tick += (_, _) => { _stateSoon.Stop(); PushState(); };
        Layout();
    }

    /// <summary>Closes every page and waits for the browser to end. An extension that opened a window of its own, which nobody can see, would keep it running.</summary>
    void CloseBrowser()
    {
        try
        {
            if (_shell.CoreWebView2 == null) return;
            using var browser = System.Diagnostics.Process.GetProcessById((int)_shell.CoreWebView2.BrowserProcessId);
            foreach (var v in Views.Concat(_panels.Values).ToList()) v.Ctl.Dispose();
            _keeper.Dispose();
            _shell.Dispose();
            if (!browser.WaitForExit(2500)) browser.Kill();
        }
        catch (Exception e) when (e is ArgumentException or InvalidOperationException or System.ComponentModel.Win32Exception or System.Runtime.InteropServices.COMException) { Store.Log("closing: " + e.Message); }
    }

    static WindowChrome Chrome() => new()
    { CaptionHeight = 0, ResizeBorderThickness = new(6), GlassFrameThickness = new(0, 0, 0, 1), CornerRadius = new(0), UseAeroCaptionButtons = false };

    public void BringForward()
    {
        if (WindowState == WindowState.Minimized) SystemCommands.RestoreWindow(this);
        Activate();
    }

    // ---- start-up -------------------------------------------------------------------------------------------

    async Task Init()
    {
        try
        {
            var args = "--autoplay-policy=no-user-gesture-required";
            if (Environment.GetEnvironmentVariable("FOYER_DEBUG_PORT") is { } dp && int.TryParse(dp, out var port))
                args += $" --remote-debugging-port={port} --remote-allow-origins=*";
            _env = await CoreWebView2Environment.CreateAsync(null, Path.Combine(Store.DataDir, "browser"),
                new CoreWebView2EnvironmentOptions(args) { AreBrowserExtensionsEnabled = true });
            ShellHost.Children.Add(_shell);
            // Foyer's own screens have a profile to themselves, so no extension that works on every page can reach them.
            // An empty page stands for the other profile, which everything else shares.
            var apart = _env.CreateCoreWebView2ControllerOptions();
            apart.ProfileName = "foyer-screens";
            Stage.Children.Add(_keeper);
            await Task.WhenAll(_shell.EnsureCoreWebView2Async(_env, apart), _keeper.EnsureCoreWebView2Async(_env));
        }
        catch (Exception e)
        {
            Store.Log(e.ToString());
            MessageBox.Show(Say("Foyer needs the Microsoft Edge WebView2 Runtime, and it did not start.") + "\n\n" + e.Message, "Foyer");
            Close();
            return;
        }
        var c = _shell.CoreWebView2;
        c.Settings.AreDefaultContextMenusEnabled = false;
        c.Settings.AreBrowserAcceleratorKeysEnabled = false;
        c.Settings.IsZoomControlEnabled = false;
        c.Settings.IsStatusBarEnabled = false;
        c.Settings.IsNonClientRegionSupportEnabled = true;
        c.Settings.AreHostObjectsAllowed = false;
        c.SetVirtualHostNameToFolderMapping("foyer.example", Path.Combine(AppContext.BaseDirectory, "ui"), CoreWebView2HostResourceAccessKind.DenyCors);
        Directory.CreateDirectory(Imports.Folder);
        c.SetVirtualHostNameToFolderMapping(UiScripts.ImportsHost, Imports.Folder, CoreWebView2HostResourceAccessKind.DenyCors);
        // Some pictures need a token that pages never see, so a module fetches them. They have their own made-up host
        // because WebView2 does not raise this event for a host that is mapped to a folder.
        c.AddWebResourceRequestedFilter("https://foyer-skins.example/*", CoreWebView2WebResourceContext.All);
        c.AddWebResourceRequestedFilter("https://foyer-pictures.example/*", CoreWebView2WebResourceContext.Image);
        c.WebResourceRequested += async (_, e) =>
        {
            var at = new Uri(e.Request.Uri);
            if (at.Host == "foyer-skins.example")
            {
                if (at.AbsolutePath == "/words.js") { e.Response = _env.CreateWebResourceResponse(new MemoryStream(System.Text.Encoding.UTF8.GetBytes(Words.Script)), 200, "OK", "Content-Type: text/javascript; charset=utf-8\nCache-Control: no-store\nX-Content-Type-Options: nosniff"); return; }
                e.Response = at.AbsolutePath.Split('/') is ["", var skin, var file] && Skins.File(skin, file) is { } f
                    ? _env.CreateWebResourceResponse(new MemoryStream(f.Bytes), 200, "OK", $"Content-Type: {f.Type}\nAccess-Control-Allow-Origin: https://foyer.example\nX-Content-Type-Options: nosniff")
                    : _env.CreateWebResourceResponse(null, 404, "Not Found", "");
                return;
            }
            using var d = e.GetDeferral();
            var pic = await Picture(new Uri(e.Request.Uri).AbsolutePath);
            e.Response = pic is { } x
                ? _env.CreateWebResourceResponse(new MemoryStream(x.Bytes), 200, "OK", $"Content-Type: {x.Type}\nCache-Control: private, max-age=86400")
                : _env.CreateWebResourceResponse(null, 404, "Not Found", "");
        };
        c.NavigationStarting += (_, e) => { if (!e.Uri.StartsWith(ShellOrigin)) e.Cancel = true; };
        c.NewWindowRequested += (_, e) => e.Handled = true;
        c.WebMessageReceived += async (_, e) =>
        {
            if (!e.Source.StartsWith(ShellOrigin)) return;
            try { await FromShell(JsonNode.Parse(e.WebMessageAsJson)!.AsObject()); }
            catch (Exception x) { Store.Log(x.ToString()); Toast(Say($"That did not work: {x.Message}")); }
        };
        _list = await c.AddScriptToExecuteOnDocumentCreatedAsync(UiScripts.List(_modules, "pc.js"));
        c.Navigate(ShellOrigin + "index.html");
        _store.Save(); // keeps the API token made on first run
        StartApi();
        // A VPN switching on or off shows up as a change of network address, or on returning from its window. The
        // timer catches one that only moves to another country.
        System.Net.NetworkInformation.NetworkChange.NetworkAddressChanged += NetworkChanged;
        Activated += (_, _) => _ = CheckRegion(TimeSpan.FromSeconds(10));
        _whereTick.Tick += (_, _) => { if (WindowState != WindowState.Minimized) _ = CheckRegion(TimeSpan.FromSeconds(30)); };
        _whereTick.Start();
        await Task.WhenAny(CheckRegion(TimeSpan.Zero), Task.Delay(1500));
        _extensions = LoadExtensions();
        Each(m => m.Start());
        _env.ProcessInfosChanged += (_, _) => SendSound();
        SendSound();
        await StartRemote();
        _tick.Start();
    }

    string _list = ""; // the script that names the modules for Foyer's own screens
    Task _extensions = Task.CompletedTask;
    async Task LoadExtensions()
    {
        foreach (var x in Extensions) await x.Load();
        PushSettings();
        await Preload();
        if (await Icons.FromSites(Shown)) PushSettings(); // for those that have not been opened
        Each(m => m.Settled());
    }
}
