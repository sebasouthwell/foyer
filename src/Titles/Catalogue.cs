using System.Collections.Concurrent;
using System.IO;
using System.Net.Http;
using System.Net.Http.Json;
using System.Text.Json;
namespace Foyer;

/// <summary>Finds films and TV shows, and where each one streams, using JustWatch's public catalogue.</summary>
public class Catalogue
{
    // One warm, compressed connection: setting up a new one costs more than the search itself.
    static readonly HttpClient Http = new(new SocketsHttpHandler
    { AutomaticDecompression = System.Net.DecompressionMethods.All, PooledConnectionIdleTimeout = TimeSpan.FromMinutes(20) })
    { Timeout = TimeSpan.FromSeconds(15), DefaultRequestVersion = System.Net.HttpVersion.Version20 };
    readonly ConcurrentDictionary<string, (DateTime At, List<Item> Items)> _cache = new();

    // Titles and genres stay English, as series, skins and the services' own pages are matched by them; what a title is about is asked for in Foyer's language too.
    static string Told(string query) => query.Replace("OWN", Words.Code);
    static string? Own(JsonElement e) => e.TryGetProperty("own", out var o) && o.ValueKind == JsonValueKind.Object && Str(o, "shortDescription") is { Length: > 0 } t ? t : null;
    const string Fields = """
        id objectType
        ... on Show{totalSeasonCount}
        content(country:$c,language:"en"){title originalReleaseYear posterUrl shortDescription runtime ageCertification
          genres{translation(language:"en")} scoring{imdbScore} externalIds{imdbId} backdrops{backdropUrl}}
        own:content(country:$c,language:"OWN"){shortDescription}
        offers(country:$c,platform:WEB){monetizationType standardWebURL package{shortName clearName}}
    """;
    const string Query = "query T($c:Country!,$n:Int!,$q:String,$p:[String!],$t:[ObjectType!],$s:PopularTitlesSorting!){" +
        "popularTitles(country:$c,first:$n,sortBy:$s,filter:{searchQuery:$q,packages:$p,objectTypes:$t}){edges{node{" + Fields + "}}}}";

    // Popular lists and episode lists are kept on disk, so they are there at once next time and when the catalogue cannot
    // be reached. Searches are not written down.
    record KeptList(DateTime At, List<Item> Items);
    record KeptShow(DateTime At, List<Season> Seasons);
    record Kept(Dictionary<string, KeptList> Lists, Dictionary<string, KeptShow> Shows);
    static string FilePath => Path.Combine(Store.DataDir, "catalogue.json");
    int _saving;

    public Catalogue()
    {
        try
        {
            if (!File.Exists(FilePath) || JsonSerializer.Deserialize<Kept>(File.ReadAllText(FilePath), Store.Json) is not { } k) return;
            foreach (var (id, l) in k.Lists) _cache[id] = (l.At, l.Items);
            foreach (var (id, s) in k.Shows) _seasons[id] = (s.At, s.Seasons);
        }
        catch (Exception e) { Store.Log("catalogue.json: " + e.Message); }
    }

    /// <summary>Writes the newest lists a few seconds from now, so that several arriving together are written once.</summary>
    async void KeepSoon()
    {
        if (Interlocked.Exchange(ref _saving, 1) == 1) return;
        await Task.Delay(3000);
        _saving = 0;
        try
        {
            var kept = new Kept(
                _cache.Where(c => c.Key.StartsWith('|')).OrderByDescending(c => c.Value.At).Take(40).ToDictionary(c => c.Key, c => new KeptList(c.Value.At, c.Value.Items)),
                _seasons.OrderByDescending(c => c.Value.At).Take(40).ToDictionary(c => c.Key, c => new KeptShow(c.Value.At, c.Value.Seasons)));
            await Task.Run(() => { var tmp = FilePath + ".tmp"; File.WriteAllText(tmp, JsonSerializer.Serialize(kept, Store.Json)); File.Move(tmp, FilePath, true); });
        }
        catch (Exception e) { Store.Log("catalogue.json: " + e.Message); }
    }

    /// <summary>Modules that know of more places to watch, such as channels sold through a service.</summary>
    public IReadOnlyList<IMoreOffers> More = [];
    string Marks => string.Join('|', More.Select(m => m.OffersMark));
    async Task<string[]> MoreCodes(IEnumerable<Service> services, string region) =>
        (await Task.WhenAll(More.Where(m => services.Any(s => s.Id == m.ServiceId)).Select(m => m.Codes(region)))).SelectMany(c => c).ToArray();

    /// <summary>Asks JustWatch's public GraphQL address and returns the data part of the answer.</summary>
    public static async Task<JsonElement> Ask(string query, object variables)
    {
        using var r = await Http.PostAsJsonAsync("https://apis.justwatch.com/graphql", new { query = Told(query), variables });
        r.EnsureSuccessStatusCode();
        using var doc = JsonDocument.Parse(await r.Content.ReadAsStringAsync());
        return doc.RootElement.GetProperty("data").Clone();
    }

    /// <param name="type">all, film or tv</param>
    public async Task<List<Item>> Find(string? q, string type, IEnumerable<Service> services, string region, int count, CancellationToken ct = default)
    {
        q = string.IsNullOrWhiteSpace(q) ? null : q;
        var list = services.Where(s => s.Packages.Length > 0).ToList();
        if (list.Count == 0) return [];
        var key = $"{q?.ToLowerInvariant()}|{type}|{string.Join(',', list.Select(s => s.Id))}|{region}|{count}|{Marks}|{Words.Code}";
        if (_cache.TryGetValue(key, out var hit) && DateTime.UtcNow - hit.At < TimeSpan.FromMinutes(30)) return hit.Items;
        try { return await Ask(); }
        catch (Exception e) when (hit.Items != null && !ct.IsCancellationRequested) { Store.Log("catalogue, using the kept list: " + e.Message); return hit.Items; }

        async Task<List<Item>> Ask()
        {

        var vars = new
        {
            c = region, n = count, q = string.IsNullOrWhiteSpace(q) ? null : q,
            p = list.SelectMany(s => s.Packages).Concat(await MoreCodes(list, region)).ToArray(),
            t = type switch { "film" => new[] { "MOVIE" }, "tv" => ["SHOW"], _ => ["MOVIE", "SHOW"] },
            s = "POPULAR"
        };
        using var r = await Http.PostAsJsonAsync("https://apis.justwatch.com/graphql", new { query = Told(Query), variables = vars }, ct);
        r.EnsureSuccessStatusCode();
        using var doc = JsonDocument.Parse(await r.Content.ReadAsStringAsync(ct));
        if (!doc.RootElement.TryGetProperty("data", out var data) || data.ValueKind != JsonValueKind.Object)
            throw new InvalidOperationException(Say("The catalogue sent back an unexpected answer."));
        var items = new List<Item>();
        foreach (var e in data.GetProperty("popularTitles").GetProperty("edges").EnumerateArray())
            if (Parse(e.GetProperty("node"), list) is { } i) { i.Region = region; items.Add(i); }
        if (_cache.Count > 300) _cache.Clear();
        _cache[key] = (DateTime.UtcNow, items);
        if (q == null) KeepSoon();
        return items;
        }
    }

    /// <param name="Progress">How much of it is done, from 0 to 1, where that is known.</param>
    public record Episode(string Id, int Number, string? Title, string? Text, int? Runtime, List<Offer> Offers, double? Progress = null);
    public record Season(int Number, string? Title, List<Episode> Episodes);
    readonly ConcurrentDictionary<string, (DateTime At, List<Season> Seasons)> _seasons = new();

    /// <summary>Every season of a show with its episodes. Offers point at the episode itself where the service has such links.</summary>
    public async Task<List<Season>> Seasons(string key, IEnumerable<Service> services, string region)
    {
        if (!System.Text.RegularExpressions.Regex.IsMatch(key, "^ts\\d+$")) return [];
        var list = services.Where(s => s.Packages.Length > 0).ToList();
        var id = $"{key}|{region}|{string.Join(',', list.Select(s => s.Id))}|{Marks}|{Words.Code}";
        if (_seasons.TryGetValue(id, out var hit) && DateTime.UtcNow - hit.At < TimeSpan.FromHours(3)) return hit.Seasons;
        try { return await Ask(); }
        catch (Exception e) when (hit.Seasons != null) { Store.Log("catalogue, using the kept episodes: " + e.Message); return hit.Seasons; }

        async Task<List<Season>> Ask()
        {
        const string q = """
        query E($i:ID!,$c:Country!){node(id:$i){... on Show{seasons{content(country:$c,language:"en"){seasonNumber title}
          episodes{id content(country:$c,language:"en"){episodeNumber title shortDescription runtime} own:content(country:$c,language:"OWN"){shortDescription}
            offers(country:$c,platform:WEB){monetizationType standardWebURL package{shortName clearName}}}}}}}
        """;
        using var r = await Http.PostAsJsonAsync("https://apis.justwatch.com/graphql", new { query = Told(q), variables = new { i = key, c = region } });
        r.EnsureSuccessStatusCode();
        using var doc = JsonDocument.Parse(await r.Content.ReadAsStringAsync());
        var seasons = new List<Season>();
        if (doc.RootElement.TryGetProperty("data", out var d) && d.TryGetProperty("node", out var n) && n.ValueKind == JsonValueKind.Object && n.TryGetProperty("seasons", out var ss))
            foreach (var s in ss.EnumerateArray())
            {
                var c = s.GetProperty("content");
                seasons.Add(new(Int(c, "seasonNumber") ?? 0, Str(c, "title"), s.GetProperty("episodes").EnumerateArray().Select(e =>
                {
                    var x = e.GetProperty("content");
                    return new Episode(Str(e, "id")!, Int(x, "episodeNumber") ?? 0, Str(x, "title"), Own(e) ?? Str(x, "shortDescription"), Int(x, "runtime"), OffersIn(e, list));
                }).OrderBy(e => e.Number).ToList()));
            }
        // Specials, numbered 0, go last.
        seasons = [.. seasons.Where(s => s.Episodes.Count > 0).OrderBy(s => s.Number == 0 ? int.MaxValue : s.Number)];
        if (_seasons.Count > 60) _seasons.Clear();
        _seasons[id] = (DateTime.UtcNow, seasons);
        KeepSoon();
        return seasons;
        }
    }

    /// <summary>One title by its JustWatch id, with where it is on these services, which may be nowhere. Null when there is none by that id.</summary>
    public async Task<Item?> Title(string key, IEnumerable<Service> services, string region)
    {
        var list = services.Where(s => s.Packages.Length > 0).ToList();
        var data = await Ask("query I($i:ID!,$c:Country!){node(id:$i){... on MovieOrShow{" + Fields + "}}}", new { i = key, c = region });
        if (data.ValueKind != JsonValueKind.Object || !data.TryGetProperty("node", out var n) || n.ValueKind != JsonValueKind.Object || Str(n, "id") != key) return null;
        var item = Parse(n, list, true)!; item.Region = region;
        return item;
    }

    /// <summary>Which title a page of JustWatch's site is about, from its path, and which season if it is about one.</summary>
    public static async Task<(string? Key, int? Season)> AtPage(string path)
    {
        var data = await Ask("query U($p:String!){urlV2(fullPath:$p){node{__typename id ... on Season{show{id} content(country:GB,language:\"en\"){seasonNumber}}}}}", new { p = path });
        if (data.ValueKind != JsonValueKind.Object || !data.TryGetProperty("urlV2", out var u) || u.ValueKind != JsonValueKind.Object || !u.TryGetProperty("node", out var n) || n.ValueKind != JsonValueKind.Object) return (null, null);
        return Str(n, "__typename") switch { "Movie" or "Show" => (Str(n, "id"), null), "Season" => (Str(n.GetProperty("show"), "id"), Int(n.GetProperty("content"), "seasonNumber")), _ => (null, null) };
    }

    /// <summary>A title from any recent search or list, so a remote can open one by key.</summary>
    public Item? ByKey(string key) => _cache.Values.OrderByDescending(c => c.At).SelectMany(c => c.Items).FirstOrDefault(i => i.Key == key);

    /// <summary>Finds the titles a service names in its own rows. Names the catalogue does not know there are left out.</summary>
    public async Task<Dictionary<string, Item>> Named(IReadOnlyList<string> names, Service on, List<Service> services, string region)
    {
        var list = services.Where(s => s.Packages.Length > 0).ToList();
        var packages = on.Packages.Concat(await MoreCodes([on], region)).ToArray();
        var found = new Dictionary<string, Item>();
        foreach (var some in names.Chunk(12))
        {
            var query = "query N($c:Country!,$p:[String!]," + string.Join(',', some.Select((_, n) => $"$q{n}:String")) + "){" +
                string.Concat(some.Select((_, n) => $"n{n}:popularTitles(country:$c,first:5,filter:{{searchQuery:$q{n},packages:$p}}){{edges{{node{{{Fields}}}}}}}")) + "}";
            var vars = new Dictionary<string, object> { ["c"] = region, ["p"] = packages };
            for (var n = 0; n < some.Length; n++) vars["q" + n] = TitleNames.Bare(some[n]);
            using var r = await Http.PostAsJsonAsync("https://apis.justwatch.com/graphql", new { query = Told(query), variables = vars });
            r.EnsureSuccessStatusCode();
            using var doc = JsonDocument.Parse(await r.Content.ReadAsStringAsync());
            if (!doc.RootElement.TryGetProperty("data", out var data) || data.ValueKind != JsonValueKind.Object) continue;
            for (var n = 0; n < some.Length; n++)
            {
                if (!data.TryGetProperty("n" + n, out var hit) || hit.ValueKind != JsonValueKind.Object) continue;
                var there = hit.GetProperty("edges").EnumerateArray().Select(e => Parse(e.GetProperty("node"), list)).OfType<Item>().Where(i => i.Offers.Any(o => o.Service == on.Id)).ToList();
                var item = TitleNames.Pick(there, some[n]);
                if (item == null) continue;
                item.Region = region;
                found[some[n]] = item;
            }
        }
        return found;
    }

    /// <summary>Finds titles by IMDb id, searching by name. Those that are not on these services are left out.</summary>
    public async Task<List<Item>> Known(IReadOnlyList<(string Imdb, string Title)> titles, IEnumerable<Service> services, string region)
    {
        var list = services.Where(s => s.Packages.Length > 0).ToList();
        if (list.Count == 0 || titles.Count == 0) return [];
        var key = $"together:{string.Join(',', titles.Select(t => t.Imdb))}|{string.Join(',', list.Select(s => s.Id))}|{region}|{Marks}|{Words.Code}";
        if (_cache.TryGetValue(key, out var hit) && DateTime.UtcNow - hit.At < TimeSpan.FromHours(3)) return hit.Items;
        var packages = list.SelectMany(s => s.Packages).Concat(await MoreCodes(list, region)).ToArray();
        var parts = await Task.WhenAll(titles.Chunk(12).Select(async some =>
        {
            var query = "query K($c:Country!,$p:[String!]," + string.Join(',', some.Select((_, n) => $"$q{n}:String")) + "){" +
                string.Concat(some.Select((_, n) => $"n{n}:popularTitles(country:$c,first:4,filter:{{searchQuery:$q{n},packages:$p}}){{edges{{node{{{Fields}}}}}}}")) + "}";
            var vars = new Dictionary<string, object> { ["c"] = region, ["p"] = packages };
            for (var n = 0; n < some.Length; n++) vars["q" + n] = some[n].Title;
            var data = await Ask(query, vars);
            return some.SelectMany((_, n) => data.TryGetProperty("n" + n, out var f) && f.ValueKind == JsonValueKind.Object
                ? f.GetProperty("edges").EnumerateArray().Select(e => Parse(e.GetProperty("node"), list)).OfType<Item>() : []).ToList();
        }));
        var wanted = titles.Select(t => t.Imdb).ToHashSet();
        var items = parts.SelectMany(p => p).Where(i => i.Imdb != null && wanted.Contains(i.Imdb)).DistinctBy(i => i.Key).ToList();
        foreach (var i in items) i.Region = region;
        if (_cache.Count > 300) _cache.Clear();
        _cache[key] = (DateTime.UtcNow, items);
        return items;
    }

    /// <summary>Looks up again where titles stream, for another country. Titles that are not there get an empty list.</summary>
    public async Task<Dictionary<string, List<Offer>>> OffersFor(IEnumerable<string> keys, IEnumerable<Service> services, string region)
    {
        var list = services.Where(s => s.Packages.Length > 0).ToList();
        var found = new Dictionary<string, List<Offer>>();
        foreach (var some in keys.Where(k => System.Text.RegularExpressions.Regex.IsMatch(k, "^t[ms]\\d+$")).Distinct().Chunk(25))
        {
            var query = "query O($c:Country!){" + string.Concat(some.Select(k =>
                $"{k}:node(id:\"{k}\"){{... on MovieOrShow{{offers(country:$c,platform:WEB){{monetizationType standardWebURL package{{shortName clearName}}}}}}}}")) + "}";
            using var r = await Http.PostAsJsonAsync("https://apis.justwatch.com/graphql", new { query, variables = new { c = region } });
            r.EnsureSuccessStatusCode();
            using var doc = JsonDocument.Parse(await r.Content.ReadAsStringAsync());
            if (!doc.RootElement.TryGetProperty("data", out var data) || data.ValueKind != JsonValueKind.Object) continue;
            foreach (var k in some)
                if (data.TryGetProperty(k, out var n) && n.ValueKind == JsonValueKind.Object && n.TryGetProperty("offers", out _)) found[k] = OffersIn(n, list);
        }
        return found;
    }

    List<Offer> OffersIn(JsonElement n, List<Service> services)
    {
        var offers = new List<Offer>();
        foreach (var o in n.GetProperty("offers").EnumerateArray())
        {
            if (Str(o, "monetizationType") is not ("FLATRATE" or "ADS" or "FREE")) continue;
            var pkg = Str(o.GetProperty("package"), "shortName");
            var s = services.FirstOrDefault(s => s.Packages.Contains(pkg));
            var channel = s == null ? Str(o.GetProperty("package"), "clearName") : null;
            var by = s == null ? More.FirstOrDefault(m => m.Covers(channel) != null) : null;
            if (by != null) (s, channel) = (services.FirstOrDefault(s => s.Id == by.ServiceId), by.Covers(channel)); else channel = null;
            var url = Str(o, "standardWebURL");
            if (s == null || !Services.IsWeb(url)) continue;
            // Included with the service itself beats needing an add-on.
            if (offers.Find(x => x.Service == s.Id) is { } had) { if (had.Via == null || channel != null) continue; offers.Remove(had); }
            offers.Add(new(s.Id, Services.FixLink(url!), channel));
        }
        return [.. offers.OrderBy(o => services.FindIndex(s => s.Id == o.Service))];
    }

    Item? Parse(JsonElement n, List<Service> services, bool anywhere = false)
    {
        var c = n.GetProperty("content");
        var offers = OffersIn(n, services);
        if (offers.Count == 0 && !anywhere) return null;
        return new Item
        {
            Key = Str(n, "id")!, Kind = Str(n, "objectType") == "MOVIE" ? "film" : "tv", Title = Str(c, "title") ?? Say("Untitled"),
            Year = Int(c, "originalReleaseYear"), Runtime = Int(c, "runtime"), Seasons = Int(n, "totalSeasonCount"),
            Age = Str(c, "ageCertification"), Text = Own(n) ?? Str(c, "shortDescription"),
            Score = c.TryGetProperty("scoring", out var sc) && sc.ValueKind == JsonValueKind.Object
                && sc.TryGetProperty("imdbScore", out var sv) && sv.ValueKind == JsonValueKind.Number ? sv.GetDouble() : null,
            Imdb = c.TryGetProperty("externalIds", out var x) && x.ValueKind == JsonValueKind.Object ? Str(x, "imdbId") : null,
            Poster = Image(Str(c, "posterUrl"), "s332"),
            Backdrop = c.TryGetProperty("backdrops", out var b) && b.ValueKind == JsonValueKind.Array && b.GetArrayLength() > 0
                ? Image(Str(b[0], "backdropUrl"), "s1440") : null,
            Genres = c.TryGetProperty("genres", out var g) && g.ValueKind == JsonValueKind.Array
                ? g.EnumerateArray().Select(x => Str(x, "translation")).OfType<string>().Take(3).ToList() : [],
            Offers = offers,
        };
    }

    static string? Image(string? path, string size) => path == null ? null
        : "https://images.justwatch.com" + path.Replace("{profile}", size).Replace("{format}", "webp");
    static string? Str(JsonElement e, string p) =>
        e.TryGetProperty(p, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString() : null;
    static int? Int(JsonElement e, string p) =>
        e.TryGetProperty(p, out var v) && v.ValueKind == JsonValueKind.Number ? v.GetInt32() : null;

    /// <summary>Loose title comparison, used to match a page on a service to its catalogue entry.</summary>
    public static bool SameTitle(string a, string b) => TitleNames.Same(a, b);
}
