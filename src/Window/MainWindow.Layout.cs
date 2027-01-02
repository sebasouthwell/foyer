using System.Runtime.InteropServices;
using System.Windows;
using System.Windows.Input;
using System.Windows.Shell;
namespace Foyer;

// The window's own shape, full screen and keys.
public partial class MainWindow
{
    [DllImport("user32.dll")]
    static extern bool SetWindowPos(IntPtr h, IntPtr after, int x, int y, int cx, int cy, uint flags);

    void Layout()
    {
        // What changes while the window is away waits until it is back; otherwise it would pop up by itself, and forget that it was maximised.
        if (WindowState == WindowState.Minimized) return;
        if (!_isFull) _wasMaximised = WindowState == WindowState.Maximized;
        var full = _userFull || _active?.Core?.ContainsFullScreenElement == true;
        if (full != _isFull)
        {
            _isFull = full;
            if (full)
            {
                _beforeFull = WindowState;
                WindowChrome.SetWindowChrome(this, null);
                // Going through Normal makes Windows cover the taskbar as well.
                WindowState = WindowState.Normal;
                WindowStyle = WindowStyle.None;
                ResizeMode = ResizeMode.NoResize;
                WindowState = WindowState.Maximized;
            }
            else
            {
                WindowState = WindowState.Normal;
                ResizeMode = ResizeMode.CanResize;
                WindowStyle = WindowStyle.SingleBorderWindow;
                WindowChrome.SetWindowChrome(this, Chrome());
                WindowState = _beforeFull;
            }
        }
        // The browser surface swallows the mouse, so leave a sliver of window at the edges to resize by.
        // A maximised window hangs over the screen edge by the frame thickness.
        Root.Margin = new(_isFull ? 0 : WindowState == WindowState.Maximized
            ? SystemParameters.WindowResizeBorderThickness.Left + 4 : 4);
        var options = _store.Settings.Options && _active != null;
        var side = _panel != null && !_isFull;
        var width = IsOwn(_panel) ? PhoneWidth : Extension(_panel)?.PanelWidth ?? 0;
        var top = Bar + (options ? OptionStrip : 0) + (_active != null && _active.Service == null ? TabStrip : 0);
        Stage.Margin = _isFull ? new(0) : new(Rail, top, side ? width : 0, 0);
        Side.Visibility = side && !IsOwn(_panel) ? Visibility.Visible : Visibility.Collapsed;
        Side.Width = width;
        foreach (var (k, x) in _panels) x.Ctl.Visibility = k == _panel ? x.Refused ? Visibility.Hidden : Visibility.Visible : Visibility.Collapsed;
        Side.Margin = new(0, top, 0, 0);
        // To the top, above the shell.
        foreach (var v in new[] { _active, side && _panels.TryGetValue(_panel!, out var pv) ? pv : null })
            if (v != null && v.Ctl.Handle != IntPtr.Zero) SetWindowPos(v.Ctl.Handle, IntPtr.Zero, 0, 0, 0, 0, 0x0001 | 0x0002 | 0x0010);
    }

    void OnKey(object _, KeyEventArgs e)
    {
        var key = e.Key == Key.System ? e.SystemKey : e.Key;
        var mod = Keyboard.Modifiers;
        void Do(Action a) { e.Handled = true; Dispatcher.BeginInvoke(a); }
        if (e.IsRepeat && mod != ModifierKeys.None) return;
        if (key == Key.F11) Do(() => _ = GoFull(!_isFull));
        else if (key == Key.Escape && _userFull && _active?.Core?.ContainsFullScreenElement != true)
            Do(() => { _userFull = false; Layout(); StateSoon(); });
        else if (mod == ModifierKeys.Control)
        {
            var n = key - Key.D1;
            if (n >= 0 && n < 9)
            {
                var shown = Shown.ToList();
                if (n < shown.Count) Do(async () => await OpenService(shown[n]));
                else if (n == shown.Count) Do(GoWeb);
            }
            else if (key is Key.K or Key.L) Do(FocusSearch);
            else if (key == Key.H) Do(() => Show(null));
            else if (key == Key.D) Do(async () => await SavePage());
            else if (key == Key.T) Do(() => { NewTabPage(); });
            else if (key == Key.W && _active is { Service: null } t) Do(() => CloseTab(t));
        }
        else if (mod == ModifierKeys.Alt && key == Key.Home) Do(() => Show(null));
    }

    void FocusSearch()
    {
        if (_isFull) { _userFull = false; if (_active?.Core?.ContainsFullScreenElement == true) Show(null, "search"); Layout(); }
        _shell.Focus();
        Post(new { type = "focusSearch" });
    }

    void GoWeb() { if (_tabs.Count > 0) Show(_last?.Service == null && _last != null ? _last : _tabs[^1]); else NewTabPage(); }

    async void NewTabPage()
    {
        var t = NewTab();
        await t.Ready;
        t.Core!.Navigate("https://www.google.com/");
    }
}
