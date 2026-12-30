using System.Collections.Concurrent;
using System.IO;
using System.Net.Http;
using System.Text.Json;
using System.Text.RegularExpressions;
namespace Foyer;

/// <summary>Finds which series or franchise a title belongs to, from Wikidata, matched by IMDb id.</summary>
public class SeriesFinder
{
    public record Entry(DateTime At, List<string> Names);
    static readonly HttpClient Http = new() { Timeout = TimeSpan.FromSeconds(12) };
    static string FilePath => Path.Combine(Store.DataDir, "series.json");
    readonly ConcurrentDictionary<string, Entry> _known;
    readonly SemaphoreSlim _writing = new(1);

    public SeriesFinder()
    {
        Http.DefaultRequestHeaders.UserAgent.ParseAdd("personal-media-library/1.0");
        Dictionary<string, Entry>? saved = null;
        try { if (File.Exists(FilePath)) saved = JsonSerializer.Deserialize<Dictionary<string, Entry>>(File.ReadAllText(FilePath)); }
        catch (Exception e) { Store.Log("series.json: " + e.Message); }
        _known = new(saved ?? []);
    }

    bool Fresh(string id) => _known.TryGetValue(id, out var e) && DateTime.UtcNow - e.At < TimeSpan.FromDays(30);

    /// <summary>Fills in what is already known. Returns true when nothing is left to look up.</summary>
    public bool Fill(IEnumerable<Item> items)
    {
        var all = true;
        foreach (var i in items)
            if (i.Imdb == null) continue;
            else if (Fresh(i.Imdb)) i.Series = _known[i.Imdb].Names;
            else all = false;
        return all;
    }

    public async Task LookUp(IEnumerable<Item> items)
    {
        var ids = items.Select(i => i.Imdb).OfType<string>().Where(i => Regex.IsMatch(i, @"^tt\d+$") && !Fresh(i)).Distinct().Take(100).ToList();
        if (ids.Count == 0) return;
        // P345 IMDb id, P179 part of the series, P8345 media franchise
        var sparql = "SELECT ?imdb ?gLabel WHERE{VALUES ?imdb{" + string.Join(' ', ids.Select(i => $"\"{i}\"")) +
            "} ?i wdt:P345 ?imdb. {?i wdt:P179 ?g} UNION {?i wdt:P8345 ?g} SERVICE wikibase:label{bd:serviceParam wikibase:language \"en,mul\".}}";
        var json = await Http.GetStringAsync("https://query.wikidata.org/sparql?format=json&query=" + Uri.EscapeDataString(sparql));
        using var doc = JsonDocument.Parse(json);
        var found = ids.ToDictionary(i => i, _ => new List<string>());
        foreach (var b in doc.RootElement.GetProperty("results").GetProperty("bindings").EnumerateArray())
        {
            var name = Clean(b.GetProperty("gLabel").GetProperty("value").GetString()!);
            if (name != null && found.TryGetValue(b.GetProperty("imdb").GetProperty("value").GetString()!, out var l) && !l.Contains(name)) l.Add(name);
        }
        foreach (var (id, names) in found) _known[id] = new(DateTime.UtcNow, names);
        await _writing.WaitAsync();
        try
        {
            var tmp = FilePath + ".tmp";
            await File.WriteAllTextAsync(tmp, JsonSerializer.Serialize(_known));
            File.Move(tmp, FilePath, true);
        }
        finally { _writing.Release(); }
    }

    public record Member(string Imdb, string Title, int? Year);
    public record Group(string Name, List<Member> Members);
    readonly ConcurrentDictionary<string, (DateTime At, List<Group> Groups)> _groups = new();

    /// <summary>The series and franchises a title belongs to, each with the best known of its titles, this one among them.</summary>
    public async Task<List<Group>> Together(string imdb)
    {
        if (!Regex.IsMatch(imdb, @"^tt\d+$")) return [];
        if (_groups.TryGetValue(imdb, out var hit) && DateTime.UtcNow - hit.At < TimeSpan.FromDays(1)) return hit.Groups;
        // How many Wikipedias write about a title tells films and shows from single episodes and films about their making.
        var sparql = "SELECT ?g ?gLabel ?imdb ?mLabel ?n ?y WHERE{{SELECT ?g ?m (SAMPLE(?x) AS ?imdb) (MAX(?s) AS ?n) (MIN(YEAR(?z)) AS ?y) WHERE{" +
            $"?i wdt:P345 \"{imdb}\". ?i wdt:P179|wdt:P8345 ?g. ?m wdt:P179|wdt:P8345 ?g. ?m wdt:P345 ?x. ?m wikibase:sitelinks ?s. OPTIONAL{{?m wdt:P577|wdt:P580 ?z.}} FILTER(STRSTARTS(?x,\"tt\"))}}" +
            " GROUP BY ?g ?m ORDER BY DESC(?n) LIMIT 150} SERVICE wikibase:label{bd:serviceParam wikibase:language \"en,mul\".}}";
        using var doc = JsonDocument.Parse(await Http.GetStringAsync("https://query.wikidata.org/sparql?format=json&query=" + Uri.EscapeDataString(sparql)));
        string? Of(JsonElement b, string k) => b.TryGetProperty(k, out var v) ? v.GetProperty("value").GetString() : null;
        var groups = doc.RootElement.GetProperty("results").GetProperty("bindings").EnumerateArray()
            .Select(b => (Name: Clean(Of(b, "gLabel") ?? ""), Known: int.TryParse(Of(b, "n"), out var n) ? n : 0, It: new Member(Of(b, "imdb")!, Of(b, "mLabel") ?? "", int.TryParse(Of(b, "y"), out var y) ? y : null)))
            // The title itself always stays, however little is written about it.
            .Where(b => b.Name != null && !Regex.IsMatch(b.It.Title, @"^(Q\d+)?$"))
            .GroupBy(b => b.Name!, StringComparer.OrdinalIgnoreCase)
            .Select(g => new Group(g.Key, [.. g.OrderByDescending(b => b.It.Imdb == imdb).ThenByDescending(b => b.Known).Select(b => b.It).DistinctBy(m => m.Imdb).Take(48)]))
            .OrderByDescending(g => g.Members.Count).Take(3).ToList();
        if (_groups.Count > 200) _groups.Clear();
        _groups[imdb] = (DateTime.UtcNow, groups);
        return groups;
    }

    /// <summary>Drops studio line-ups and unnamed entries, and tidies "Spider-Man in film" to "Spider-Man".</summary>
    static string? Clean(string s)
    {
        if (Regex.IsMatch(s, @"^Q\d+$|feature films|^list of|\bPhase \w+$|filmography|animated features|Classics$", RegexOptions.IgnoreCase)) return null;
        s = Regex.Replace(s, @"\s*\((film|TV|television|media|anime|franchise)[^)]*\)$|\s+(in film|film series|franchise|film franchise|media franchise)$", "", RegexOptions.IgnoreCase).Trim();
        return s.Length > 1 ? s : null;
    }
}
