using System.Text.Json.Nodes;
using System.Windows;
using System.Windows.Threading;
namespace Foyer;

/// <summary>Brings in what the services show this account: what is being watched, recommendations and their charts.</summary>
public class ListsModule : Module
{
    readonly Lists _lists = new();
    readonly DispatcherTimer _tick = new() { Interval = TimeSpan.FromMinutes(10) };
    readonly Dictionary<string, DateTime> _tried = [];
    readonly HashSet<string> _due = []; // something was watched there since its lists were read
    bool _busy, _started;

    public override string[] PhoneSwitches => ["lists"];
    // Up to version 1.0.5 this was on without asking. Whoever has it from then is asked when Foyer opens (ask in ui/pc.js), and nothing is read until they answer.
    bool On => Host.Settings.IsOn("lists") && Host.Settings.IsOn("listsAsked");
    string Region => Host.Settings.Region;

    public override async void Settled()
    {
        await Task.Delay(Lists.Quick ? 0 : 10000);
        _started = true;
        _tick.Tick += (_, _) => _ = Refresh();
        _tick.Start();
        await Refresh();
    }
    public override void ScreensReady() => Push();
    public override void Watched(Service s) => _due.Add(s.Id); // updated at the next look, once nothing is playing
    public override void SignedOut(Service s) { _lists.Remove(s.Id); Push(); }
    public override void CountryChanged() { Push(); if (_started) _ = Refresh(); }
    public override Task Message(string act, JsonObject m) => act == "read" && Host.Settings.IsOn("listsAsked") ? Refresh(true) : Task.CompletedTask;
    public override Task SettingsChanged(IReadOnlySet<string> asked)
    {
        if (asked.Contains("lists")) { if (!Host.Settings.IsOn("listsAsked")) { Host.Settings.Put("listsAsked", true); Host.SettingsSaved(); } if (On) _ = Refresh(true); else _lists.Clear(); }
        Push(); // which services are shown may have changed
        return Task.CompletedTask;
    }

    /// <summary>
    /// Updates each used service's own rows about four times a day, and within ten minutes of watching something there,
    /// one service at a time, and never while something plays or Foyer is minimised. With now, updates all of them
    /// whatever their age.
    /// </summary>
    async Task Refresh(bool now = false)
    {
        Lists.Ui = Ui;
        if (_busy || !On) return;
        _busy = true;
        try
        {
            var region = Region;
            foreach (var s in Host.Shown.Where(s => Lists.Reads(s.Id) && Host.Settings.Used.Contains(s.Id)).ToList())
            {
                var due = _due.Contains(s.Id);
                var fresh = !due && _lists.Get(s.Id, region) is { } had && DateTime.UtcNow - had.At < TimeSpan.FromHours(6);
                if (!now && (fresh || !due && _tried.TryGetValue(s.Id + region, out var at) && DateTime.UtcNow - at < TimeSpan.FromHours(1))) continue;
                if (!now && (Host.Window.WindowState == WindowState.Minimized || await Host.Playing())) return;
                _tried[s.Id + region] = DateTime.UtcNow;
                _due.Remove(s.Id);
                try { await _lists.Read(s, Host.Browser, Host.Window, Host.Catalogue, Host.Shown.ToList(), region); }
                catch (Exception e) { Store.Log($"lists, {s.Id}: {e.Message}"); }
                if (!On) { _lists.Clear(); Push(); return; } // switched off meanwhile
                Push();
            }
        }
        finally { _busy = false; Push(); }
    }

    /// <summary>The lists that fit the country and the services in use now.</summary>
    Dictionary<string, ServiceLists> Now() => Host.Shown.Where(s => _lists.Get(s.Id, Region) != null).ToDictionary(s => s.Id, s => _lists.Get(s.Id, Region)!);
    object ForScreens() => Now().ToDictionary(l => l.Key, l => new { l.Value.At, l.Value.HotAt, l.Value.Going, l.Value.Watched, l.Value.ForYou, l.Value.Hot });
    void Push() => Host.Send(this, new { lists = ForScreens(), reading = _busy });

    public override string? Mark => string.Join(',', Now().Select(l => l.Key + l.Value.At.Ticks));
    public override Item? ByKey(string key) => _lists.ByKey(key);
    public override string[] Routes => ["GET /v1/lists"];
    public override string[] PhoneRoutes => Routes;
    public override Task<(int, object)> Api(string route, JsonObject body, string? q) => Task.FromResult<(int, object)>((200, new { lists = ForScreens() }));
}
