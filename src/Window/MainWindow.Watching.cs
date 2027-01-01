using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
namespace Foyer;

// Recognising what a page is about, saving it, and remembering what is watched.
public partial class MainWindow
{
    /// <summary>Works out which film or show a service's page is about. Null when it cannot be told for certain.</summary>
    async Task<(Item? Item, List<string> Names, JsonObject? Page)> Identify(View v)
    {
        var page = (await v.Ask("f.page()"))[0].Value as JsonObject;
        var names = new[] { "player", "media", "heading", "og", "doc" }.Select(k => (string?)page?[k]).OfType<string>()
            .Select(s => TitleNames.Clean(s.Split('\n')[0])).Where(s => s.Length > 1 && !Services.All.Any(x => Catalogue.SameTitle(x.Name, s))).Distinct().ToList();
        if (v.Service is { } s)
            foreach (var n in names.Take(4))
            {
                try
                {
                    if (s.Module != null) { if (_modules.Find(m => m.Id == s.Module)?.Named(n) is { } own) return (own, names, page); continue; }
                    var item = (await _catalogue.Find(n, "all", Shown, _store.Settings.Region, 10))
                        .FirstOrDefault(i => Catalogue.SameTitle(i.Title, n) && i.Offers.Any(o => o.Service == s.Id));
                    if (item != null) return (item, names, page);
                }
                catch (Exception e) { Store.Log("identify: " + e.Message); break; }
            }
        return (null, names, page);
    }

    /// <summary>
    /// Called about once a second for what plays. Finds out its title as soon as the page has moved on to something else, for the remote and for
    /// parties. Nothing is noted down: that is Track, which waits until it has really been watched.
    /// </summary>
    async Task Recognise(View v, JsonObject status)
    {
        if (v.Service is not { Module: null, VideoIn: null } || v.Naming || ((double?)status["duration"] ?? 0) < 240) return;
        var url = v.Here;
        if (url != v.NamedUrl) { v.NamedUrl = url; v.Named = null; v.NamedTurn = 0; }
        if (v.Named != null || v.NamedTurn > 60 || v.NamedTurn++ % (v.NamedTurn < 12 ? 2 : 8) != 0) return;
        if (v.Now(true).Sure) return;
        v.Naming = true;
        try { var item = (await Identify(v)).Item; if (item != null && v.Here == url && v.NamedUrl == url) { v.Named = item; StateSoon(); } }
        catch (Exception e) { Store.Log("recognise: " + e.Message); }
        finally { v.Naming = false; }
    }

    async Task SavePage()
    {
        if (_active is not { } v || v.Core == null) { Toast(Say("Open something first, then save it")); return; }
        var url = v.Core.Source;
        if (!Services.IsWeb(url)) return;
        // Prefer the real film or show, with its artwork and links, over a bare bookmark.
        var (item, names, page) = await Identify(v);
        // The page names nothing, but it is still where a title from Foyer was opened.
        if (item == null && names.Count == 0 && v.Opened != null && Regex.IsMatch(url, "/(watch|play|title|detail|video|entity)")) item = v.Opened;
        item ??= new Item
        {
            Key = "page:" + url, Kind = "page", Url = url, Title = names.FirstOrDefault() ?? v.Core.DocumentTitle,
            Poster = Services.IsWeb((string?)page?["image"]) ? (string?)page?["image"] : null, LastService = v.Service?.Id,
        };
        Toast((_store.ToggleFavourite(item) ? "Saved " : "Removed ") + item.Title);
        PushLibrary();
    }


    /// <summary>
    /// Called about once a second for the service on screen. Notes a title after 20 seconds of real playback, then its
    /// position every 15 seconds. Kept only in library.json on this PC. Browser tabs are never recorded.
    /// </summary>
    async Task Track(View v, JsonObject status)
    {
        if (!_store.Settings.Track || v.Service is null or { Module: not null } || v.Core == null) return;
        var length = (double?)status["duration"] ?? 0;
        // Previews and trailers are short, and menus loop them silently.
        if ((bool?)status["playing"] != true || length < 300) return;
        var url = v.Core.Source.Split('?', '#')[0];
        if (url != v.PlayingUrl) { v.PlayingUrl = url; v.PlayingFor = 0; v.Playing = null; }
        v.PlayingFor++;
        if (v.PlayingFor < 20) return;

        if (v.Playing == null)
        {
            // Some players only name the title while their controls are showing, so keep looking now and then.
            if (v.PlayingFor % 5 != 0 || v.PlayingFor > 1200) return;
            var item = (await Identify(v)).Item;
            if (item == null && v.PlayingFor >= 60) item = v.Opened;
            if (item == null || url != v.PlayingUrl) return;
            v.Playing = JsonSerializer.Deserialize<Item>(JsonSerializer.Serialize(item, Store.Json), Store.Json)!;
        }
        else if (v.PlayingFor % 15 != 0) return;
        if (!_store.Settings.Track) return;
        v.Playing.Position = (double?)status["position"];
        v.Playing.Duration = length;
        v.Playing.ResumeUrl = url;
        var at = v.EpisodeShow?.Key == v.Playing.Key ? v.Episode : null;
        (v.Playing.Episode, v.Playing.EpisodeName) = (at?.Id, at == null ? null : $"S{at.Season} E{at.Number}");
        _store.Opened(v.Playing, v.Service.Id);
        Each(m => m.Watched(v.Service));
        PushLibrary();
    }
}
