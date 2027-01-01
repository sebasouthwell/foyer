using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
namespace Foyer;

/// <summary>The episode a page is playing, and its neighbours that the same service has.</summary>
public record EpisodeNow(string Id, int Season, int Number, string? Title, string? Previous, string? Next);

// Working out which episode is playing, and going to the one before or after it.
public partial class MainWindow
{
    static string Plain(string s) => " " + Regex.Replace(s.ToLowerInvariant(), "[^a-z0-9]+", " ").Trim() + " ";

    /// <summary>Called about once a second for a service that is playing. What it finds is in v.Episode; null when it cannot be told.</summary>
    async Task FollowEpisode(View v, JsonObject status)
    {
        if (v.Service is { Module: not null } own) { await FollowPart(v, own, status); return; }
        if (v.Service is not { Module: null } s || v.Core == null || v.FindingEpisode) return;
        if (((double?)status["duration"] ?? 0) < 240) return; // an advert says nothing about the episode
        if (s.VideoIn != null) return; // somebody's own video has no episodes
        var url = v.Core.Source.Split('?', '#')[0];
        if (url != v.EpisodeUrl) { v.Episode = null; v.EpisodeUrl = url; v.EpisodeSaid = null; v.EpisodeTurn = 0; }
        if (v.EpisodeTurn++ % 3 != 0) return;
        v.FindingEpisode = true;
        var ask = v.EpisodeAsk;
        try
        {
            var page = (await v.Ask("f.page()")).Select(x => x.Value).OfType<JsonObject>().FirstOrDefault();
            var texts = (page?["episode"] as JsonArray ?? []).Select(x => (string?)x).OfType<string>().Where(t => t.Length is > 1 and < 300).Distinct().ToList();
            var said = string.Join('\n', texts);
            if (said != v.EpisodeSaid) { v.EpisodeSaid = said; v.EpisodeTries = 0; }
            if (v.EpisodeTries > 0 && v.Episode != null || v.EpisodeTries >= 8) return;
            v.EpisodeTries++;
            if (v.Wanted is { } old && DateTime.UtcNow - old.At > TimeSpan.FromMinutes(5)) v.Wanted = null;

            var known = new[] { v.PlayingUrl == url ? v.Playing : null, v.Opened }.Where(i => i?.Kind == "tv").Select(i => i!).ToList();
            foreach (var show in known.DistinctBy(i => i.Key))
                if (await ByAddress(v, s, show, url) is { } sure) { Set(show, sure); return; }
            // From here on the page's words count, so the show has to be the one they name.
            var item = (await Identify(v)).Item ?? known.Find(i => texts.Any(t => Plain(t).Contains(Plain(i.Title))));
            if (item?.Kind != "tv")
            {
                // The page names nothing, but Foyer was asked for this very episode.
                if (v.EpisodeTries > 2 && v.Wanted is { } w && known.Find(i => i.Key == w.Key) is { } asked && await Seasons(asked) is var all && all.SelectMany(x => x.Episodes).Any(e => e.Id == w.Episode)) Set(asked, (all, w.Episode));
                return;
            }
            if (await ByAddress(v, s, item, url) is { } hit) { Set(item, hit); return; }
            var seasons = await Seasons(item);
            var id = ByWords(seasons, item.Title, texts) ?? (v.EpisodeTries > 2 && v.Wanted is { } a && a.Key == item.Key ? a.Episode : null);
            if (id != null) Set(item, (seasons, id));
        }
        catch (Exception e) when (e is System.Net.Http.HttpRequestException or TaskCanceledException or JsonException or InvalidOperationException) { Store.Log("episode: " + e.Message); }
        finally { v.FindingEpisode = false; }

        void Set(Item show, (List<Catalogue.Season> Seasons, string Id) at)
        {
            if (ask != v.EpisodeAsk || v.Core?.Source.Split('?', '#')[0] != url) return; // it moved on meanwhile
            // Specials come in no order, so there is nothing before or after them.
            var line = at.Seasons.Where(x => x.Number > 0).SelectMany(x => x.Episodes.Select(e => (x.Number, E: e))).Where(x => x.E.Offers.Any(o => o.Service == s.Id)).ToList();
            var n = line.FindIndex(x => x.E.Id == at.Id);
            var (season, e) = at.Seasons.SelectMany(x => x.Episodes.Select(e => (x.Number, e))).First(x => x.e.Id == at.Id);
            v.EpisodeShow = show;
            // What was asked for is playing, so it says nothing about whatever plays next.
            if (v.Wanted?.Episode == at.Id) v.Wanted = null;
            v.Episode = new(at.Id, season, e.Number, e.Title, n > 0 ? line[n - 1].E.Id : null, n >= 0 && n < line.Count - 1 ? line[n + 1].E.Id : null);
            StateSoon();
        }
    }

    /// <summary>A module's own title says itself which of its parts plays.</summary>
    async Task FollowPart(View v, Service s, JsonObject status)
    {
        if (v.FindingEpisode || _modules.Find(m => m.Id == s.Module) is not { } module) return;
        string? part = (string?)status["part"], title = (string?)status["partTitle"];
        if (((string?)status["name"] is { } name ? module.Named(name) : null) is not { } item || part == null && title == null) { v.Episode = null; return; }
        v.FindingEpisode = true;
        try
        {
            var line = (await module.Parts(item) ?? []).SelectMany(x => x.Episodes.Select(e => (x.Number, E: e))).ToList();
            var n = part != null ? line.FindIndex(x => x.E.Id == part) : line.Count(x => x.E.Title == title) == 1 ? line.FindIndex(x => x.E.Title == title) : -1;
            var was = v.Episode;
            v.EpisodeUrl = v.Core?.Source.Split('?', '#')[0]; v.EpisodeShow = item;
            v.Episode = n < 0 ? null : new(line[n].E.Id, line[n].Number, line[n].E.Number, line[n].E.Title, n > 0 ? line[n - 1].E.Id : null, n < line.Count - 1 ? line[n + 1].E.Id : null);
            if (v.Episode is { } on) module.PartPlays(item, on.Id);
            if (was != v.Episode) StateSoon();
        }
        finally { v.FindingEpisode = false; }
    }

    /// <summary>The episodes of a show, or the parts of a module's own title, and which of them is next.</summary>
    async Task<(List<Catalogue.Season> Seasons, string? At)> PartsOf(string key)
    {
        foreach (var m in _modules.Where(m => m.Kind != null))
            if (m.ByKey(key) is { } own) { var parts = await m.Parts(own); return (parts ?? [], own.Episode); }
        return (await _catalogue.Seasons(key, Searched, _store.Settings.Region), null);
    }

    Task<List<Catalogue.Season>> Seasons(Item show) => _catalogue.Seasons(show.Key, Shown, _store.Settings.Region);

    /// <summary>The surest way: the address belongs to one episode only, in the catalogue or in the service's own list.</summary>
    async Task<(List<Catalogue.Season>, string)?> ByAddress(View v, Service s, Item show, string url)
    {
        var seasons = await Seasons(show);
        var here = Uri.TryCreate(url, UriKind.Absolute, out var u) ? u.AbsolutePath.ToLowerInvariant().Split('/', StringSplitOptions.RemoveEmptyEntries) : [];
        var all = seasons.SelectMany(x => x.Episodes).ToList();
        if (!s.WholeShow)
        {
            static bool IsId(string p) => p.Length >= 6 && p.Any(char.IsDigit);
            var parts = all.Select(e => (e.Id, Ids: e.Offers.Where(o => o.Service == s.Id && Uri.TryCreate(o.Url, UriKind.Absolute, out _)).SelectMany(o => new Uri(o.Url).AbsolutePath.ToLowerInvariant().Split('/')).Where(IsId).ToHashSet())).ToList();
            foreach (var p in here.Where(IsId).Reverse())
                if (parts.Where(x => x.Ids.Contains(p)).ToList() is [var one]) return (seasons, one.Id);
        }
        else if (s.EpisodeLink != null && all.SelectMany(e => e.Offers).FirstOrDefault(o => o.Service == s.Id) is { } any && here.Length > 0
            && (await OwnEpisodes(s, any.Url))?.Find(x => x.Id.Equals(here[^1], StringComparison.OrdinalIgnoreCase)) is { Id: not null } mine)
        {
            var season = seasons.Find(x => x.Number == mine.Season);
            var e = season?.Episodes.Find(e => e.Title != null && Catalogue.SameTitle(e.Title, mine.Title)) ?? season?.Episodes.Find(e => e.Number == mine.Number);
            if (e != null) return (seasons, e.Id);
        }
        return null;
    }

    /// <summary>From words such as "S2 E3 The Title". Where the name and the numbers disagree, the name decides, since services number things differently.</summary>
    static string? ByWords(List<Catalogue.Season> seasons, string show, List<string> texts)
    {
        var all = seasons.SelectMany(x => x.Episodes.Select(e => (Season: x.Number, E: e))).ToList();
        var words = texts.Select(Plain).ToList();
        var both = texts.Select(t => Regex.Match(t, @"\bS(?:eason|eries)?[\s.]*(\d{1,2})\s*[,:·.–-]?\s*E(?:p(?:isode)?)?[\s.]*(\d{1,3})\b", RegexOptions.IgnoreCase)).FirstOrDefault(m => m.Success);
        var alone = texts.Select(t => Regex.Match(t, @"\bE(?:p(?:isode)?)?[\s.]*(\d{1,3})\b", RegexOptions.IgnoreCase)).FirstOrDefault(m => m.Success);
        int? season = both != null ? int.Parse(both.Groups[1].Value) : null, number = both != null ? int.Parse(both.Groups[2].Value) : alone != null ? int.Parse(alone.Groups[1].Value) : null;
        var named = all.Where(x => x.E.Title is { } t && Plain(t).Length > 5 && !Regex.IsMatch(t, @"^(episode|chapter|part)\s*\S+$", RegexOptions.IgnoreCase) && Plain(t) != Plain(show) && words.Any(w => w.Contains(Plain(t)))).ToList();
        if (named.Count > 1) named = named.Where(x => (season == null || x.Season == season) && (number == null || x.E.Number == number)).ToList();
        if (named.Count == 1) return named[0].E.Id;
        if (number == null || season == null && seasons.Count(x => x.Number > 0) != 1) return null;
        return all.Find(x => (season == null ? x.Season > 0 : x.Season == season) && x.E.Number == number).E?.Id;
    }

    int _keepFull = -1;
    /// <summary>Goes to a neighbouring episode on the same service, and stays full screen if it was.</summary>
    async Task<bool> Hop(View v, string? episode)
    {
        if (episode == null || v.EpisodeShow is not { } show || v.Service is not { } s) return false;
        var item = JsonSerializer.Deserialize<Item>(JsonSerializer.Serialize(show, Store.Json), Store.Json)!;
        var full = _isFull;
        await OpenItem(item, s.Id, true, episode);
        if (full) _keepFull = _starting;
        return true;
    }
}
