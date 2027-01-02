using System.IO;
using System.Security.Cryptography;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.Json.Serialization;
namespace Foyer;

/// <param name="Via">The add-on it needs, such as Paramount+ through Prime Video.</param>
public record Offer(string Service, string Url, string? Via = null);

/// <summary>A film, a TV show, or a plain saved page.</summary>
public class Item
{
    public string Key { get; set; } = "";
    public string Kind { get; set; } = "page"; // film | tv | page, or a module's own
    public string Title { get; set; } = "";
    public int? Year { get; set; }
    public int? Runtime { get; set; }
    public int? Seasons { get; set; }
    public string? Age { get; set; }
    public double? Score { get; set; }
    public string? Text { get; set; }
    // For kinds of title that modules bring.
    public string? Author { get; set; }
    public string? Note { get; set; }
    public string? Part { get; set; }
    public bool Finished { get; set; }
    public string? Poster { get; set; }
    public string? Backdrop { get; set; }
    public List<string> Genres { get; set; } = [];
    public List<Offer> Offers { get; set; } = [];
    public string? Region { get; set; } // the country Offers were looked up for
    public string? Url { get; set; }
    public string? LastService { get; set; }
    public string? Imdb { get; set; }
    // Where the user got to, for titles seen playing.
    public double? Position { get; set; }
    public double? Duration { get; set; }
    public string? ResumeUrl { get; set; }
    public DateTime? At { get; set; }
    public string? Episode { get; set; } // its id in the catalogue
    public string? EpisodeName { get; set; } // "S2 E3"
    public List<string> Series { get; set; } = [];
}

public class Settings
{
    // With AutoRegion on, Region is simply where the PC last appeared to be.
    public bool AutoRegion { get; set; } = true;
    public string Region { get; set; } = "GB";
    public List<string> Hidden { get; set; } = [];
    public bool FullOnPlay { get; set; } = true;
    public bool Links { get; set; } = true; // foyer:// links open here
    public bool SkipAds { get; set; } = true;
    public bool SkipIntros { get; set; } = true;
    public bool NextEpisode { get; set; }
    public string YoutubeKey { get; set; } = ""; // the user's own, for finding videos
    public bool Preload { get; set; } = true;
    public bool GroupSeries { get; set; } = true;
    public bool Track { get; set; } = true;
    public List<string> Used { get; set; } = [];
    public bool Options { get; set; }
    public bool Api { get; set; } = true;
    public int ApiPort { get; set; } = 38470;
    public string ApiToken { get; set; } = NewToken();
    public string Language { get; set; } = ""; // a file in languages/; "" follows Windows
    public Look Look { get; set; } = new(); // the skin and what the user changed about it
    public bool Welcomed { get; set; } // the tour in ui/welcome.js has been seen or skipped
    public bool Remote { get; set; }
    public bool Controller { get; set; } = true;
    public bool Updates { get; set; } = true; // look for a newer version once a day
    public DateTime? LookedForUpdate { get; set; }
    public string? LastVersion { get; set; } // the one that ran last, to say so after an update
    public int RemotePort { get; set; } = 38480;
    public List<RemoteDevice> Devices { get; set; } = [];
    public string? Sound { get; set; } // a sound output's id; null follows Windows
    public string? SoundBefore { get; set; } // what to go back to after a screen brought its own sound; "" is Windows' choice
    public double[]? Window { get; set; }
    public bool Maximised { get; set; }

    /// <summary>The modules' settings, side by side with the ones above. Those of a module that is not built in stay as they are.</summary>
    // Not a JsonObject: .NET 8 writes one of those here as broken JSON.
    [JsonExtensionData] public Dictionary<string, JsonElement>? More { get; set; }
    JsonElement? Extra(string key, JsonValueKind kind) => More != null && More.TryGetValue(key, out var v) && v.ValueKind == kind ? v : null;
    public bool Has(string key) => More?.ContainsKey(key) == true;
    public bool IsOn(string key) => Extra(key, JsonValueKind.True) != null;
    public string Text(string key) => Extra(key, JsonValueKind.String)?.GetString() ?? "";
    public List<string> Names(string key) => Extra(key, JsonValueKind.Array)?.EnumerateArray().Where(x => x.ValueKind == JsonValueKind.String).Select(x => x.GetString()!).ToList() ?? [];
    public void Put(string key, JsonNode? value) => (More ??= [])[key] = JsonSerializer.SerializeToElement(value);

    public static string NewToken() => Convert.ToHexString(RandomNumberGenerator.GetBytes(20)).ToLowerInvariant();
}

public class Store
{
    public static readonly string DataDir = Environment.GetEnvironmentVariable("FOYER_DATA")
        ?? Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Foyer");
    public static readonly JsonSerializerOptions Json = new()
    { PropertyNamingPolicy = JsonNamingPolicy.CamelCase, PropertyNameCaseInsensitive = true, WriteIndented = false,
      DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull };

    public List<Item> Favourites { get; set; } = [];
    public List<Item> Recent { get; set; } = [];
    public Settings Settings { get; set; } = new();

    static string FilePath => Path.Combine(DataDir, "library.json");
    /// <summary>That one setting, for before the window and its store are there.</summary>
    public static bool LooksForUpdates()
    {
        try { return JsonNode.Parse(File.ReadAllText(FilePath))?["settings"]?["updates"] is not JsonValue v || !v.TryGetValue<bool>(out var on) || on; }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException or JsonException or InvalidOperationException) { return false; }
    }

    /// <summary>
    /// Gives modules' settings their first values. local.json, an optional file that stays out of a public copy, can hold
    /// other ones, for addresses and folders that are the user's own business.
    /// </summary>
    public void Fill(IEnumerable<KeyValuePair<string, JsonNode>> defaults)
    {
        JsonObject? local = null;
        try { if (File.Exists(LocalPath)) local = JsonNode.Parse(File.ReadAllText(LocalPath)) as JsonObject; }
        catch (JsonException e) { Log("local.json: " + e.Message); }
        foreach (var (k, v) in defaults)
            if (!Settings.Has(k)) Settings.Put(k, local?[k] ?? v);
    }
    static string LocalPath => Path.Combine(AppContext.BaseDirectory, "local.json");

    public static Store Load()
    {
        Directory.CreateDirectory(DataDir);
        try
        {
            if (File.Exists(FilePath))
                return JsonSerializer.Deserialize<Store>(File.ReadAllText(FilePath), Json) ?? new();
        }
        catch (Exception e)
        {
            // Never overwrite a library that failed to parse: keep it beside the new one.
            Log("library.json unreadable: " + e.Message);
            File.Copy(FilePath, FilePath + $".broken-{DateTime.Now:yyyyMMddHHmmss}", true);
        }
        return new();
    }

    public void Save()
    {
        var tmp = FilePath + ".tmp";
        File.WriteAllText(tmp, JsonSerializer.Serialize(this, new JsonSerializerOptions(Json) { WriteIndented = true }));
        // Antivirus or a backup may be reading the old file for a moment.
        for (var i = 0; ; i++)
            try { File.Move(tmp, FilePath, true); return; }
            catch (Exception e) when (i < 8 && e is (UnauthorizedAccessException or IOException)) { Thread.Sleep(25); }
    }

    public bool ToggleFavourite(Item i)
    {
        var removed = Favourites.RemoveAll(f => f.Key == i.Key) > 0;
        if (!removed) Favourites.Insert(0, i);
        Save();
        return !removed;
    }

    public void Opened(Item i, string? service)
    {
        // Opening a title again must not forget how far it was watched.
        if (Recent.Find(r => r.Key == i.Key) is { } old && old.LastService == service && i.Position == null)
            (i.Position, i.Duration, i.ResumeUrl, i.Episode, i.EpisodeName) = (old.Position, old.Duration, old.ResumeUrl, old.Episode, old.EpisodeName);
        Recent.RemoveAll(r => r.Key == i.Key);
        i.LastService = service;
        i.At = DateTime.UtcNow;
        Recent.Insert(0, i);
        if (Recent.Count > 24) Recent.RemoveRange(24, Recent.Count - 24);
        Save();
    }

    public static void Log(string s)
    {
        try
        {
            var p = Path.Combine(DataDir, "foyer.log");
            if (File.Exists(p) && new FileInfo(p).Length > 1_000_000) File.Delete(p);
            File.AppendAllText(p, $"{DateTime.Now:s} {s}\n");
        }
        catch { }
    }
}
