using System.Text.Json;
using System.Windows.Threading;
namespace Foyer;

// Following the country the PC appears to be in.
public partial class MainWindow
{
    readonly DispatcherTimer _whereTick = new() { Interval = TimeSpan.FromSeconds(60) };
    DateTime _whereAt;
    Task? _where;

    void NetworkChanged(object? sender, EventArgs e) => Dispatcher.BeginInvoke(async () =>
    {
        // The address changes a moment before traffic really goes the new way.
        foreach (var wait in new[] { 1500, 4000 }) { await Task.Delay(wait); await CheckRegion(TimeSpan.Zero); }
    });

    Task CheckRegion(TimeSpan olderThan)
    {
        if (_where is { IsCompleted: false }) return _where;
        if (!_store.Settings.AutoRegion || DateTime.UtcNow - _whereAt < olderThan) return Task.CompletedTask;
        return _where = Check();
        async Task Check()
        {
            _whereAt = DateTime.UtcNow;
            var now = await Whereabouts.Country();
            if (now == null || now == _store.Settings.Region || !_store.Settings.AutoRegion) return;
            _store.Settings.Region = now;
            _store.Save();
            await RegionChanged(true);
        }
    }

    async Task RegionChanged(bool tell)
    {
        PushSettings();
        Each(m => m.CountryChanged());
        if (tell) Toast($"You appear to be in {CountryName(_store.Settings.Region)}. Showing what is on there.");
        // Pages loaded in the background still show the old country. One with something in the player is left alone.
        foreach (var v in _services.Values.Where(v => v != _active && v.Service?.Audio != true && v.Core != null).ToList())
            if (await v.Player() == null && v != _active) v.Core!.Reload();
        await RefreshOffers(_store.Favourites.Concat(_store.Recent));
    }

    static Item? Copy(Item? i) => i == null ? null : JsonSerializer.Deserialize<Item>(JsonSerializer.Serialize(i, Store.Json), Store.Json);

    static string CountryName(string code)
    { try { return new System.Globalization.RegionInfo(code).EnglishName; } catch (ArgumentException) { return code; } }

    /// <summary>Makes sure these titles' links are for the current country. On failure they keep the ones they have.</summary>
    async Task RefreshOffers(IEnumerable<Item> items)
    {
        var region = _store.Settings.Region;
        var old = items.Where(i => i.Kind is "film" or "tv" && i.Region != region).ToList();
        if (old.Count == 0) return;
        try
        {
            var found = await _catalogue.OffersFor(old.Select(i => i.Key), Shown, region);
            if (region != _store.Settings.Region) return; // moved again meanwhile
            foreach (var i in old) if (found.TryGetValue(i.Key, out var o)) (i.Offers, i.Region) = (o, region);
            _store.Save();
            PushLibrary();
        }
        catch (Exception e) { Store.Log("offers: " + e.Message); }
    }
}
