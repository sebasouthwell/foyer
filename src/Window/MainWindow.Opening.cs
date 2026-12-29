using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
namespace Foyer;

// Opening a title or an episode, and getting it to play.
public partial class MainWindow
{
    readonly Dictionary<string, List<(int Season, int Number, string Title, string Id)>> _episodes = [];
    /// <summary>
    /// For a service that the catalogue links to only as whole shows. Its signed-in page can list its own episodes, which
    /// gives each one's address. Null when it will not say, and then the show's page is opened as before.
    /// </summary>
    async Task<string?> EpisodeAddress(Service s, string showUrl, int season, Catalogue.Episode e)
    {
        if (s.ShowId == null || s.EpisodeLink == null || s.Script("episodes.js") is not { } script
            || Regex.Match(showUrl, s.ShowId) is not { Success: true } m || !_services.TryGetValue(s.Id, out var v)) return null;
        var show = m.Groups[1].Value;
        if (!_episodes.TryGetValue(s.Id + show, out var list))
        {
            var got = await v.Fetch(script.TrimEnd().TrimEnd(';') + $"({JsonSerializer.Serialize(show)})");
            if (got is not JsonArray a || a.Count == 0) return null;
            list = _episodes[s.Id + show] = a.Select(x => ((int)x!["s"]!, (int)x["n"]!, (string)x["t"]!, (string)x["id"]!)).ToList();
        }
        // The name decides where the two number things differently.
        var hit = list.Find(x => e.Title != null && Catalogue.SameTitle(x.Title, e.Title) && x.Season == season);
        if (hit.Id == null) hit = list.Find(x => x.Season == season && x.Number == e.Number);
        return hit.Id != null && hit.Id.All(char.IsAsciiLetterOrDigit) ? s.EpisodeLink.Replace("{id}", hit.Id) : null;
    }

    int _starting;
    /// <summary>Gets a title page that was just opened from a remote playing, giving up if the user goes elsewhere.</summary>
    async Task StartPlaying(View v, (int Season, string Title)? episode = null)
    {
        var turn = ++_starting;
        var pressed = 0;
        for (var i = 0; i < 80; i++) // long enough to choose a profile on the way
        {
            await Task.Delay(500);
            if (turn != _starting || _active != v) return;
            if (v.Loading && i < 20) continue;
            var said = (await v.Ask(episode is { } ep ? $"f.startEpisode({ep.Season},{JsonSerializer.Serialize(ep.Title)})" : "f.start()")).Select(x => x.Value?.ToString()).FirstOrDefault(x => x != null);
            if (said == "playing") { await FullOncePlaying(v, turn); return; }
            // A second press only if the first plainly did nothing, so it cannot undo itself.
            if (said == "looking") continue;
            if (said == "pressed")
            {
                if (episode != null || ++pressed == 2) { await FullOncePlaying(v, turn); return; }
                // Six seconds to take effect, before the one other press.
                for (var n = 0; n < 12; n++)
                {
                    await Task.Delay(500);
                    if (turn != _starting || _active != v) return;
                    if (await v.Player() is { } p && (bool?)p.Status["playing"] == true && (bool?)p.Status["muted"] != true) { await FullOncePlaying(v, turn); return; }
                }
            }
        }
    }

    async Task OpenItem(Item i, string? service, bool play = false, string? episode = null)
    {
        if (i.Kind is "film" or "tv")
        {
            await RefreshOffers([i]);
            if (i.Offers.Count == 0) { Toast($"{i.Title} is not on your services in {CountryName(_store.Settings.Region)}"); return; }
            if (service != null && i.Offers.All(o => o.Service != service) && Services.Get(service) is { } gone)
                Toast($"Not on {gone.Name} in {CountryName(_store.Settings.Region)}, so opening {Services.Get(i.Offers[0].Service)?.Name}");
        }
        var offer = i.Offers.FirstOrDefault(o => o.Service == service) ?? i.Offers.FirstOrDefault();
        if (offer != null && Services.Get(offer.Service) is { Module: not null } own)
        {
            // A module's own titles are not part of what is watched; it keeps track of them itself.
            await OpenService(own, offer.Url);
            _services[own.Id].Opened = i;
            if (play) _ = StartPlaying(_services[own.Id]);
        }
        else if (offer != null && Services.Get(offer.Service) is { } s)
        {
            // Reopening something half-watched goes back to that episode; the service itself remembers the minute.
            var resume = i.ResumeUrl != null && i.LastService == s.Id && Services.ForUrl(i.ResumeUrl) == s ? i.ResumeUrl : null;
            _store.Opened(i, s.Id);
            PushLibrary();
            var url = resume ?? offer.Url;
            (int, string)? find = null;
            if (episode != null)
            {
                var season = (await _catalogue.Seasons(i.Key, Shown, _store.Settings.Region)).Find(x => x.Episodes.Any(e => e.Id == episode));
                var e = season?.Episodes.Find(e => e.Id == episode);
                if (e?.Offers.Find(o => o.Service == s.Id) is not { } at) { Toast($"That episode is not on {s.Name} right now"); return; }
                url = at.Url;
                if (s.WholeShow)
                {
                    // Play on the show's page could start some other episode, so that is never pressed.
                    if (await EpisodeAddress(s, at.Url, season!.Number, e) is { } watch) url = watch;
                    else if (s.PickEpisodeOnPage && e.Title != null) find = (season!.Number, e.Title);
                    else play = false;
                }
            }
            if (play && s.PlayLink is [var from, var to]) url = Regex.Replace(url, from, to);
            await OpenService(s, url);
            _services[s.Id].Opened = i;
            if (play) _ = StartPlaying(_services[s.Id], find);
        }
        else if (i.Url != null) await OpenUrl(i.Url);
    }
}
