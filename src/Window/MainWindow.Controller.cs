using System.IO;
using System.Runtime.InteropServices;
using System.Text.Json.Nodes;
namespace Foyer;

// What a game controller's buttons do. On Foyer's own screens they go to ui/controller.js; over a service they work the
// player, or move a pointer while there is none, since the person holding it sits at this PC.
public partial class MainWindow
{
    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] static extern bool GetCursorPos(out Point p);
    [DllImport("user32.dll")] static extern bool SetCursorPos(int x, int y);
    [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, out Box r);
    [DllImport("user32.dll")] static extern IntPtr WindowFromPoint(Point p);
    [DllImport("user32.dll")] static extern IntPtr GetAncestor(IntPtr h, uint which);
    [DllImport("user32.dll")] static extern void mouse_event(uint flags, uint x, uint y, int data, UIntPtr extra);
    [StructLayout(LayoutKind.Sequential)] struct Point { public int X, Y; }
    [StructLayout(LayoutKind.Sequential)] struct Box { public int Left, Top, Right, Bottom; }

    Controllers? _controllers;
    IntPtr _handle;
    DateTime _lastSeek;
    volatile bool _pointing; // the right stick was used last, so A clicks; any button that moves the selection ends it
    bool _padBusy;
    static readonly string? PadTest = Environment.GetEnvironmentVariable("FOYER_PAD"); // then the mouse is left alone, and what it would do is noted

    void StartControllers()
    {
        _handle = new System.Windows.Interop.WindowInteropHelper(this).Handle;
        var started = DateTime.UtcNow; var had = 0;
        _controllers = new Controllers(() => _padOwner == null && GetForegroundWindow() == _handle) { On = _store.Settings.Controller };
        _controllers.Changed += now => Dispatcher.BeginInvoke(() =>
        {
            // One that was on already is no news.
            if (now.Count > had && DateTime.UtcNow - started > TimeSpan.FromSeconds(6)) Toast(Say($"{now[^1].Name} connected"));
            else if (now.Count < had && _store.Settings.Controller) Toast(Say("Controller disconnected"));
            had = now.Count; PushControllers();
        });
        _controllers.Pressed += (b, held) => Dispatcher.BeginInvoke(async () =>
        {
            if (held && _padBusy || _padOwner != null) return;
            _padBusy = true;
            try { await PadPress(b, held); } catch (Exception e) { Store.Log("controller: " + e.Message); } finally { _padBusy = false; }
        });
        _controllers.Pointed += MovePointer;
        Closing += (_, e) => { if (!e.Cancel) _controllers.Dispose(); };
    }
    void PushControllers() => Post(new { type = "controllers", list = _controllers?.Now ?? [] });

    async Task PadPress(Pad b, bool held)
    {
        if (b is Pad.R3 or Pad.RT || b == Pad.A && _pointing) { Click(); return; }
        // Up and down scroll the page under the pointer, over a service. Everything else is no longer pointing.
        var pointing = _pointing;
        if (_active == null || b is not (Pad.Up or Pad.Down)) UsePointer(false);
        if (b == Pad.Menu) { if (!await Control("toggle", null)) Toast(Say("Nothing is playing")); return; }
        if (_active is not { } v)
        {
            if (b == Pad.View) { if (_last != null) Show(_last); else Show(null); return; }
            if (b is Pad.LT or Pad.L3) return;
            Post(new { type = "pad", key = b switch { Pad.A => "ok", Pad.B => "back", _ => b.ToString().ToLowerInvariant() }, here = true });
            return;
        }
        if (b is Pad.B or Pad.View) { Show(null); return; }
        if (b == Pad.Y) { await GoFull(!_isFull); return; }
        var p = await PlayerStatus();
        var playing = p != null && (bool?)p["onScreen"] == true && ((double?)p["duration"] > 90 || p["audioOnly"] != null || (bool?)p["begun"] == true || (bool?)p["playing"] == true && (bool?)p["muted"] != true);
        if (!playing || pointing && b is Pad.Up or Pad.Down)
        {
            switch (b)
            {
                case Pad.A: Click(); break;
                case Pad.Up: Wheel(120); break;
                case Pad.Down: Wheel(-120); break;
                case Pad.LB: v.Core?.GoBack(); break;
                case Pad.RB: v.Core?.GoForward(); break;
            }
            return;
        }
        double step = (bool?)p!["audioOnly"] == true ? 30 : 10, volume = (double?)p["volume"] ?? 1;
        switch (b)
        {
            case Pad.A: await Control("toggle", null); break;
            case Pad.X: await Control("skip", null); break;
            case Pad.LB: if (!await Control("previous", null)) Toast(Say("There is no episode before this one")); break;
            case Pad.RB: if (!await Control("next", null)) Toast(Say("There is no next episode")); break;
            case Pad.Left or Pad.Right:
                if (held && DateTime.UtcNow - _lastSeek < TimeSpan.FromMilliseconds(330)) break; // a service needs a moment for each
                _lastSeek = DateTime.UtcNow; await Control("seekBy", b == Pad.Left ? -step : step); break;
            case Pad.Up or Pad.Down: await Control("volume", Math.Clamp(volume + (b == Pad.Up ? .05 : -.05), 0, 1)); break;
        }
    }

    // ---- the pointer ----------------------------------------------------------------------------------------

    /// <summary>What A does is whatever was used last: the pointer or the buttons. Foyer's screens hide the selection meanwhile.</summary>
    void UsePointer(bool on)
    {
        if (_pointing == on) return;
        _pointing = on;
        Dispatcher.BeginInvoke(() => Post(new { type = "pointing", on = _pointing }));
    }
    static void Note(string what) => File.AppendAllText(PadTest + ".mouse", what + "\n");
    /// <summary>Moves the mouse pointer, never out of Foyer's window. On the controllers' own thread, so it stays smooth.</summary>
    void MovePointer(int dx, int dy)
    {
        UsePointer(true);
        if (PadTest != null) { Note($"move {dx} {dy}"); return; }
        if (!GetCursorPos(out var p) || !GetWindowRect(_handle, out var w)) return;
        SetCursorPos(Math.Clamp(p.X + dx, w.Left + 4, w.Right - 5), Math.Clamp(p.Y + dy, w.Top + 4, w.Bottom - 5));
    }
    /// <summary>Whether the pointer is over this window and nothing of another program's lies on top of it there.</summary>
    bool Over() => GetCursorPos(out var p) && GetAncestor(WindowFromPoint(p), 2) == _handle;
    void Click()
    {
        if (PadTest != null) { Note("click"); return; }
        if (!Over()) { CentrePointer(); return; }
        mouse_event(2, 0, 0, 0, 0); mouse_event(4, 0, 0, 0, 0);
    }
    void Wheel(int by)
    {
        if (PadTest != null) { Note("wheel " + by); return; }
        if (!Over()) CentrePointer();
        if (Over()) mouse_event(0x800, 0, 0, by, 0);
    }
    void CentrePointer() { if (GetWindowRect(_handle, out var w)) SetCursorPos((w.Left + w.Right) / 2, (w.Top + w.Bottom) / 2); }
}
