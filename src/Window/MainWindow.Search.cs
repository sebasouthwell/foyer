using System.Text.Json.Nodes;
namespace Foyer;

// Searching and browsing, for the window and the phone.
public partial class MainWindow
{
    async Task Find(JsonObject m)
    {
        var id = (string?)m["request"];
        var q = (string?)m["q"];
        CancellationToken ct = default;
        if (!string.IsNullOrWhiteSpace(q)) { _search?.Cancel(); _search = new(); ct = _search.Token; }
        var only = (string?)m["service"];
        try
        {
            var kind = (string?)m["kind"] ?? "all";
            var own = OwnTitles(q, kind, only);
            var items = !InCatalogue(kind) ? [] : await _catalogue.Find(q, kind, Shown.Where(s => only is null or "" || s.Id == only),
                _store.Settings.Region, (int?)m["count"] ?? 30, ct);
            if (own.Count > 0) items = [.. own, .. items];
            var known = string.IsNullOrWhiteSpace(q) || !_store.Settings.GroupSeries || _series.Fill(items);
            Post(new { type = "found", request = id, items });
            if (known) return;
            // Results first; the grouping follows when Wikidata answers. Without it the plain list simply stays.
            try
            {
                await _series.LookUp(items); // not cancelled by further typing: the answer is kept for next time
                _series.Fill(items);
                Post(new { type = "series", request = id, items });
            }
            catch (Exception e) { Store.Log("series: " + e.Message); }
        }
        catch (OperationCanceledException) when (ct.IsCancellationRequested) { }
        catch (Exception e)
        {
            Store.Log("find: " + e.Message);
            Post(new { type = "found", request = id, error = Say("The film and TV catalogue could not be reached. Check your connection, or search a service directly.") });
        }
    }

    /// <summary>The series and franchises of a title, with what is in them on the user's services, this title among it, oldest first.</summary>
    async Task<object> Together(string key)
    {
        try
        {
            if (ByKey(key) is not { Imdb: { } imdb }) return new { groups = Array.Empty<object>() };
            var groups = await _series.Together(imdb); var seen = new HashSet<string>(); var all = new List<object>();
            foreach (var g in groups)
            {
                var items = await _catalogue.Known([.. g.Members.Select(m => (m.Imdb, m.Title))], Shown, _store.Settings.Region);
                // A trilogy inside a franchise is there already.
                items = [.. items.Where(i => seen.Add(i.Key) || i.Key == key).OrderBy(i => i.Year ?? 9999)];
                if (items.Any(i => i.Key != key)) all.Add(new { name = g.Name, items });
            }
            return new { groups = all };
        }
        catch (Exception e) when (e is System.Net.Http.HttpRequestException or TaskCanceledException or System.Text.Json.JsonException) { Store.Log("together: " + e.Message); return new { groups = Array.Empty<object>(), failed = true }; }
    }

    /// <summary>Popular titles, or a search, narrowed by type and service. Grouping by series can take a moment longer, so it is asked for separately.</summary>
    async Task<(int, object)> Browse(JsonObject b)
    {
        string? q = ((string?)b["q"])?.Trim(), only = (string?)b["service"], kind = (string?)b["kind"] ?? "all";
        if (q?.Length > 100) return (400, new { error = Say("That is too long to search for.") });
        var count = Math.Clamp((int?)b["count"] ?? 40, 1, 100);
        var own = OwnTitles(q, kind, only);
        List<Item> found;
        try { found = !InCatalogue(kind) ? [] : await _catalogue.Find(q, kind, Shown.Where(s => only is null or "" || s.Id == only), _store.Settings.Region, count); }
        catch (Exception e) when (e is System.Net.Http.HttpRequestException or TaskCanceledException or InvalidOperationException)
        { Store.Log("browse: " + e.Message); return (502, new { error = Say("The film and TV catalogue could not be reached. Try again in a moment.") }); }
        var known = string.IsNullOrEmpty(q) || !_store.Settings.GroupSeries || _series.Fill(found);
        if (!known && (bool?)b["series"] == true)
            try { await _series.LookUp(found); _series.Fill(found); known = true; }
            catch (Exception e) { Store.Log("series: " + e.Message); }
        return (200, new { items = own.Concat(found), group = _store.Settings.GroupSeries, more = !known });
    }
}
