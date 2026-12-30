using System.IO;
using System.Net.Http;
using System.Text.Json;
namespace Foyer;

// The version, and the Update button in Settings (ui/updates.js).
public partial class MainWindow
{
    Updates.Found? _found; string _updating = "", _updateError = ""; int _updatePercent; // updating: "", looking, downloading or installing
    void PushAbout() => Post(new
    {
        type = "about", version = Updates.Version, own = Updates.Own, installed = Updates.Installed, repository = Updates.Repository, support = Updates.Support != null, state = _updating, percent = _updatePercent, error = _updateError,
        looked = _store.Settings.LookedForUpdate, found = _found == null ? null : new { _found.Version, _found.Notes, _found.Page, _found.Released, ready = _found.Setup != "" },
    });

    NewsPopup? _news;
    /// <summary>The bell was pressed: shows what it is about, or puts that away again. Pressing the message itself leads to where it is dealt with.</summary>
    void ShowNews(string title, string text, string tab, double right, double top)
    {
        if (_news is { IsOpen: true }) { _news.IsOpen = false; return; }
        _news = new(ShellHost, right, top, title, text, () => Post(new { type = "news", tab }));
        _news.IsOpen = true;
    }
    // A pop-up is a window of its own, so it has to be told when Foyer is moved, left or used elsewhere.
    void HideNews() { if (_news != null) _news.IsOpen = false; }

    async Task WatchForUpdates()
    {
        Updates.Tidy();
        var s = _store.Settings;
        if (s.LastVersion != Updates.Version)
        {
            if (s.LastVersion != null && Version.TryParse(s.LastVersion, out var was) && was < Version.Parse(Updates.Version)) Toast(Say($"Foyer is now version {Updates.Version}"));
            s.LastVersion = Updates.Version; _store.Save();
        }
        while (true)
        {
            // Once a day, and not in the first moments, when everything else is starting.
            await Task.Delay(TimeSpan.FromSeconds(20));
            if (_store.Settings.Updates && Updates.Repository != "" && DateTime.UtcNow - (_store.Settings.LookedForUpdate ?? default) > TimeSpan.FromHours(24)) await LookForUpdate(false);
            await Task.Delay(TimeSpan.FromHours(1));
        }
    }
    async Task LookForUpdate(bool asked)
    {
        if (_updating != "") return;
        (_updating, _updateError) = ("looking", ""); PushAbout();
        try { _found = await Updates.Look(); _store.Settings.LookedForUpdate = DateTime.UtcNow; _store.Save(); }
        catch (Exception e) when (e is HttpRequestException or OperationCanceledException or JsonException or KeyNotFoundException or InvalidOperationException)
        { Store.Log("update check: " + e.Message); if (asked) _updateError = e is Updates.Limited { Clock: var clock } ? Say($"GitHub answers only so many checks an hour from one home. Try again after {clock}.") : Say("GitHub could not be reached. Try again in a moment."); }
        await Imports.Watch();
        _updating = ""; PushAbout(); PushSettings();
    }
    async Task Update()
    {
        if (_updating != "" || _found is not { Setup: not "" } f || Updates.Own || !Updates.Installed) return;
        (_updating, _updateError, _updatePercent) = ("downloading", "", 0); PushAbout();
        try
        {
            var setup = await Updates.Download(f, p => Dispatcher.BeginInvoke(() => { _updatePercent = p; PushAbout(); }), CancellationToken.None);
            _updating = "installing"; PushAbout();
            await Task.Delay(400); // long enough to be read
            Updates.Install(setup);
            Close();
        }
        catch (Exception e)
        {
            Store.Log("update: " + e.Message);
            (_updating, _updateError) = ("", e is InvalidDataException ? e.Message : e is HttpRequestException or OperationCanceledException ? Say("The download stopped. Try again.") : Say($"The update did not start: {e.Message}"));
            PushAbout();
        }
    }
    // In the usual browser, where people are signed in to pay, and not inside Foyer.
    void OpenSupport() { if (Updates.Support is { } at) System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo(at) { UseShellExecute = true }); }
    void OpenReleases() => System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo(_found?.Page ?? $"https://github.com/{Updates.Repository}/releases") { UseShellExecute = true });
}
