using System.Windows;
using Microsoft.Web.WebView2.Core;
namespace Foyer;

// Which screen Foyer is on, and where its sound goes.
public partial class MainWindow
{
    List<int> SoundProcesses() => _env == null ? [] : [.. _env.GetProcessInfos().Where(p => p.Kind is CoreWebView2ProcessKind.Browser or CoreWebView2ProcessKind.Utility).Select(p => p.ProcessId).ToList() is var own ? own.Concat(Outputs.Helpers(own)) : []];
    HashSet<int> _helpers = [];
    /// <summary>Protected video plays its sound from a program of Windows' own, which comes and goes with the video. Each new one is sent the same way.</summary>
    void SendHelpers()
    {
        if (_env == null) return;
        var now = Outputs.Helpers([.. _env.GetProcessInfos().Where(p => p.Kind == CoreWebView2ProcessKind.Utility).Select(p => p.ProcessId)]);
        // Windows remembers the choice by program, so one that should follow Windows is told so too.
        if (now.Exists(p => !_helpers.Contains(p))) Outputs.Send(now, Outputs.Sounds().Find(s => s.Id == _store.Settings.Sound)?.Id);
        _helpers = [.. now];
    }
    void SendSound()
    {
        // A device that is switched off is left alone, and is used again once it is back.
        if (_store.Settings.Sound is { } id && Outputs.Sounds().Any(s => s.Id == id)) Outputs.Send(SoundProcesses(), id);
    }
    object OutputList()
    {
        var sounds = Outputs.Sounds(); var here = Outputs.ScreenOf(new System.Windows.Interop.WindowInteropHelper(this).Handle);
        var chosen = sounds.Any(s => s.Id == _store.Settings.Sound) ? _store.Settings.Sound : null;
        return new
        {
            screens = Outputs.Screens().Select(s => new { s.Id, s.Name, current = s.Id == here, sound = Outputs.Of(s, sounds) != null }),
            sounds = sounds.Select(s => new { s.Id, s.Name, current = s.Id == chosen }), usual = Outputs.Usual()?.Name, automatic = chosen == null,
        };
    }
    /// <summary>Moves Foyer to a screen, or its sound to an output ("" follows Windows). Returns what went wrong, if anything.</summary>
    string? ChooseOutput(string? screen, string? sound)
    {
        var set = _store.Settings; var sounds = Outputs.Sounds(); string? moved = null;
        if (screen != null)
        {
            if (Outputs.Screens().Find(s => s.Id == screen) is not { } to) return Say("That screen is no longer connected.");
            MoveTo(to); moved = to.Name;
            // A television brings its own sound; leaving it puts the sound back.
            if (sound == null)
            {
                if (Outputs.Of(to, sounds) is { } own) { if (own.Id != set.Sound) { set.SoundBefore ??= set.Sound ?? ""; sound = own.Id; } }
                else if (set.SoundBefore != null) { sound = set.SoundBefore; set.SoundBefore = null; }
            }
            else set.SoundBefore = null;
        }
        else set.SoundBefore = null;
        if (sound != null)
        {
            var to = sounds.Find(s => s.Id == sound);
            if (sound != "" && to == null) { if (screen == null) return Say("That sound output is no longer connected."); sound = ""; }
            if (!Outputs.Send(SoundProcesses(), to?.Id)) return Say("Windows would not move the sound.");
            set.Sound = to?.Id;
            moved = moved == null ? to?.Name ?? Say("Sound follows Windows again") : to != null && set.SoundBefore != null ? Say($"{moved}, with its own sound") : moved;
        }
        _store.Save(); PushOutputs();
        if (moved != null) Toast(moved);
        return null;
    }
    void PushOutputs() => Post(new { type = "outputs", outputs = OutputList() });
    void MoveTo(Outputs.Screen s)
    {
        var h = new System.Windows.Interop.WindowInteropHelper(this).Handle;
        if (Outputs.ScreenOf(h) == s.Id && WindowState != WindowState.Minimized) return;
        var big = WindowState != WindowState.Normal; // full screen is a maximised window too
        if (big) WindowState = WindowState.Normal;
        double wide = ActualWidth, tall = ActualHeight;
        // First across, which can change the scaling and with it the window's size; then the size that fits there.
        SetWindowPos(h, IntPtr.Zero, s.X + 40, s.Y + 40, 0, 0, 0x0001 | 0x0004 | 0x0010);
        var scale = GetDpiForWindow(h) / 96.0;
        int w = (int)Math.Min(wide * scale, s.Width * .96), t = (int)Math.Min(tall * scale, s.Height * .96);
        SetWindowPos(h, IntPtr.Zero, s.X + (s.Width - w) / 2, s.Y + (s.Height - t) / 2, w, t, 0x0004 | 0x0010);
        if (big) WindowState = WindowState.Maximized;
        Layout();
        if (_isFull && _active != null) _ = _active.Fetch("window.__foyer?.fill()");
    }
}
