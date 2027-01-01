using System.Net;
using System.Net.Http;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
namespace Foyer;

public record Video(string Url, string Title, string By, string Length, string? Image);

/// <summary>
/// Searches YouTube through its own API (developers.google.com/youtube/v3). Google gives everyone a key of their own with about a hundred
/// searches a day, so there is none in Foyer, and nothing is asked without one. Answers are kept for an hour and only in memory.
/// </summary>
public static class Videos
{
    static readonly HttpClient Http = new() { Timeout = TimeSpan.FromSeconds(10) };
    static readonly string From = Environment.GetEnvironmentVariable("FOYER_YOUTUBE") is { } t && Uri.TryCreate(t, UriKind.Absolute, out var u) && u.IsLoopback ? t.TrimEnd('/') : "https://www.googleapis.com";
    static readonly Dictionary<string, (DateTime At, List<Video> Found)> Kept = [];

    public static async Task<(List<Video>? Found, string? Error)> Find(string q, string key, string region)
    {
        q = q.Trim(); if (q.Length is 0 or > 100) return ([], null);
        var mark = region + " " + q.ToLowerInvariant();
        lock (Kept) if (Kept.TryGetValue(mark, out var k) && DateTime.UtcNow - k.At < TimeSpan.FromHours(1)) return (k.Found, null);
        try
        {
            var list = await Ask($"search?part=snippet&type=video&maxResults=12&safeSearch=moderate&regionCode={Uri.EscapeDataString(region)}&relevanceLanguage={Words.Code}&q={Uri.EscapeDataString(q)}", key);
            var ids = (list?["items"]?.AsArray() ?? []).Select(x => (string?)x?["id"]?["videoId"]).Where(x => x != null && Regex.IsMatch(x, @"^[\w-]{11}$")).Distinct().ToList();
            var lengths = ids.Count == 0 ? null : await Ask($"videos?part=contentDetails&id={string.Join(',', ids)}", key);
            var found = Read(list, lengths);
            lock (Kept) { if (Kept.Count > 200) Kept.Clear(); Kept[mark] = (DateTime.UtcNow, found); }
            return (found, null);
        }
        catch (Refused e) { return (null, e.Message); }
        catch (Exception e) when (e is HttpRequestException or TaskCanceledException or JsonException or InvalidOperationException) { Store.Log("videos: " + e.GetType().Name); return (null, Say("YouTube could not be reached.")); }
    }

    class Refused(string why) : Exception(why);
    static async Task<JsonNode?> Ask(string what, string key)
    {
        using var ask = new HttpRequestMessage(HttpMethod.Get, $"{From}/youtube/v3/{what}");
        ask.Headers.TryAddWithoutValidation("X-goog-api-key", key); // not in the address, where logs would keep it
        using var r = await Http.SendAsync(ask);
        var text = await r.Content.ReadAsStringAsync();
        if (r.StatusCode is HttpStatusCode.TooManyRequests || r.StatusCode is HttpStatusCode.Forbidden && text.Contains("quota", StringComparison.OrdinalIgnoreCase)) throw new Refused(Say("YouTube allows no more searches with this key today."));
        if (r.StatusCode is HttpStatusCode.BadRequest or HttpStatusCode.Unauthorized or HttpStatusCode.Forbidden) throw new Refused(Say("YouTube did not accept the key in Settings."));
        r.EnsureSuccessStatusCode();
        return JsonNode.Parse(text);
    }

    public static List<Video> Read(JsonNode? list, JsonNode? lengths)
    {
        var length = (lengths?["items"]?.AsArray() ?? []).Where(x => (string?)x?["id"] != null).GroupBy(x => (string)x!["id"]!).ToDictionary(g => g.Key, g => (string?)g.First()!["contentDetails"]?["duration"]);
        var found = new List<Video>();
        foreach (var x in list?["items"]?.AsArray() ?? [])
        {
            if ((string?)x?["id"]?["videoId"] is not { } id || !Regex.IsMatch(id, @"^[\w-]{11}$") || found.Any(f => f.Url.EndsWith(id)) || x["snippet"] is not { } s) continue;
            var title = WebUtility.HtmlDecode((string?)s["title"] ?? "").Trim(); if (title == "") continue;
            var picture = (string?)(s["thumbnails"]?["medium"] ?? s["thumbnails"]?["default"])?["url"];
            found.Add(new($"https://www.youtube.com/watch?v={id}", title, WebUtility.HtmlDecode((string?)s["channelTitle"] ?? "").Trim(), Clock(length.GetValueOrDefault(id)), picture?.StartsWith("https://i.ytimg.com/") == true ? picture : null));
        }
        return found;
    }

    /// <summary>PT1H2M5S as 1:02:05. Empty for a live broadcast, which has no length.</summary>
    public static string Clock(string? iso)
    {
        try { var t = System.Xml.XmlConvert.ToTimeSpan(iso ?? "PT0S"); return t.TotalSeconds < 1 ? "" : t.TotalHours >= 1 ? $"{(int)t.TotalHours}:{t:mm\\:ss}" : $"{t.Minutes}:{t:ss}"; }
        catch (FormatException) { return ""; }
    }
}
