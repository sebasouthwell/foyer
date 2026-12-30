using System.Net.Http;
using System.Text.Json;
namespace Foyer;

// Doing what a foyer:// link asks for (Core/Links.cs).
public partial class MainWindow
{
    readonly TaskCompletionSource _screensReady = new();

    public async Task OpenLink(string text)
    {
        if (!_store.Settings.Links) return;
        if (Link.Read(text) is not { } l) { Toast(Say("Foyer does not understand that link.")); return; }
        await _screensReady.Task;
        if (!_store.Settings.Welcomed) return; // the first start asks a few things that decide what can be opened
        try { await Follow(l); }
        catch (Exception e) when (e is HttpRequestException or TaskCanceledException or JsonException or KeyNotFoundException or InvalidOperationException)
        { Store.Log("link: " + e.Message); Toast(Say("The film and TV catalogue could not be reached. Try again in a moment.")); }
    }

    async Task Follow(Link l)
    {
        if (l.Search is { } words) { if (_active != null || _screen == "settings") Show(null); Post(new { type = "typed", text = words, enter = false }); return; }
        var (key, season) = (l.Key, l.Season);
        if (l.Page != null) { (key, var on) = await Catalogue.AtPage(l.Page); season ??= on; }
        if (key?.Contains(':') == true)
        {
            // A module's own title, by the key it gave.
            if (_modules.Where(m => m.Kind != null).Select(m => m.ByKey(key)).FirstOrDefault(i => i != null) is not { } own) { Toast(Say("Foyer does not know that title.")); return; }
            if (l.Play) await OpenItem(own, null, true, l.Part); else Choose(own);
            return;
        }
        if (key == null || await _catalogue.Title(key, Shown, _store.Settings.Region) is not { } found) { Toast(Say("Foyer does not know that title.")); return; }
        // With what is remembered about it, so that it goes on where it was left.
        var item = _store.Recent.Find(i => i.Key == key) ?? found;
        if (!l.Play || item.Kind == "tv" && l.Episode == null) { await RefreshOffers([item]); Choose(item); return; }
        if (item.Kind != "tv") { await OpenItem(item, l.Service ?? item.LastService, true); return; }
        // Without a season, the first one is meant.
        var e = (await Seasons(item)).Find(s => s.Number == (season ?? 1))?.Episodes.Find(e => e.Number == l.Episode);
        if (e == null || e.Offers.Count == 0) { Toast(Say($"That episode of {item.Title} is not on your services.")); Choose(item); return; }
        var offer = e.Offers.Find(o => o.Service == l.Service) ?? e.Offers.Find(o => o.Service == item.LastService) ?? e.Offers[0];
        await OpenItem(item, offer.Service, true, e.Id);

        // On Foyer's home screen, with its episodes if it has any.
        void Choose(Item i) { Show(null); Post(new { type = "choose", item = i, season = l.Episode != null ? season ?? 1 : season, episode = l.Episode }); }
    }
}
