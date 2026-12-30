global using static Foyer.Words;
using System.Globalization;
using System.IO;
using System.Runtime.CompilerServices;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
namespace Foyer;

/// <summary>
/// Foyer's words in the chosen language. The English text is the key, and languages/&lt;code&gt;.json holds what it is in another
/// language; what is missing there stays in English. A new file is a new language in the list. ui/words.js does the same for the screens.
/// <code>Say("Nothing is playing")     Say($"Signed out of {s.Name}"), whose key is "Signed out of {0}"</code>
/// Logs, and what only someone writing a program for Foyer reads, stay in English.
/// </summary>
public static partial class Words
{
    public record Language(string Code, string Name);
    record Pack(string? Language, Dictionary<string, string>? Words);
    static Dictionary<string, string> _words = [];
    static string? _script;

    /// <summary>The language in use, such as "fr". It is never empty.</summary>
    public static string Code { get; private set; } = "en";
    /// <summary>For people's own languages and corrections. What is in here wins.</summary>
    public static string Own => Path.Combine(Store.DataDir, "languages");
    static string Main => Path.Combine(AppContext.BaseDirectory, "languages");

    [GeneratedRegex(@"^[a-z]{2,3}(-[A-Za-z]{2,4})?\.json$")] public static partial Regex FileName();

    static IEnumerable<string> Files(string folder) => Directory.Exists(folder) ? Directory.GetFiles(folder).Where(f => FileName().IsMatch(Path.GetFileName(f))) : [];
    static Pack? Read(string file)
    {
        try { return new FileInfo(file).Length > 2_000_000 ? null : JsonSerializer.Deserialize<Pack>(File.ReadAllText(file), Store.Json); }
        catch (Exception e) when (e is JsonException or IOException or UnauthorizedAccessException) { Store.Log($"language {file} left out: {e.Message}"); return null; }
    }

    public static List<Language> All()
    {
        var all = new Dictionary<string, string> { ["en"] = "English" };
        foreach (var f in Files(Main).Concat(Files(Own))) if (Path.GetFileNameWithoutExtension(f) is var code && code != "en" && Read(f) is { } p) all[code] = p.Language is { Length: > 0 and < 40 } n ? n : code;
        return [.. all.Select(l => new Language(l.Key, l.Value)).OrderBy(l => l.Name, StringComparer.InvariantCulture)];
    }

    /// <summary>Changes the language; "" is the one Windows has, or English when Foyer does not have that. Returns whether it is another one than before.</summary>
    public static bool Use(string? wanted)
    {
        var was = Code; var have = All().Select(l => l.Code).ToList(); var windows = CultureInfo.InstalledUICulture; try { windows = CultureInfo.GetCultureInfo(Windows()); } catch (CultureNotFoundException) { }
        Code = have.Find(c => c == wanted) ?? (string.IsNullOrEmpty(wanted) ? have.Find(c => c == windows.Name) ?? have.Find(c => c == windows.TwoLetterISOLanguageName) : null) ?? "en";
        var words = new Dictionary<string, string>();
        void Take(string folder, bool over) { if (Read(Path.Combine(folder, Code + ".json")) is { Words: { } own }) foreach (var (k, v) in own) if (!string.IsNullOrWhiteSpace(v)) { if (over) words[k] = v; else words.TryAdd(k, v); } }
        void Try(string folder, bool over) { if (File.Exists(Path.Combine(folder, Code + ".json"))) Take(folder, over); }
        if (Code != "en") Try(Main, false);
        // A module, service or skin brings the words of its own, and cannot change Foyer's.
        foreach (var root in Directory.Exists(Imports.Folder) ? Directory.GetDirectories(Imports.Folder).Prepend(AppContext.BaseDirectory) : [AppContext.BaseDirectory])
            foreach (var kind in new[] { "modules", "services", "skins" })
                if (Directory.Exists(Path.Combine(root, kind))) foreach (var app in Directory.GetDirectories(Path.Combine(root, kind))) Try(Path.Combine(app, "languages"), false);
        Try(Own, true);
        _words = words; _script = null;
        return was != Code;
    }
    static string Windows() => Environment.GetEnvironmentVariable("FOYER_LANGUAGE") ?? CultureInfo.CurrentUICulture.Name;

    /// <summary>What ui/words.js reads, on the PC and the phone.</summary>
    public static string Script => _script ??= $"window.foyerWords = {JsonSerializer.Serialize(new { code = Code, words = _words })};";

    public static string Say(string text) => _words.GetValueOrDefault(text, text);
    public static string Say(Line line) => line.ToString();
    /// <summary>For something there may be one or more of: Many(3, "{0} film", "{0} films").</summary>
    public static string Many(int n, string one, string more) => Say(n == 1 || n == 0 && Code.StartsWith("fr") ? one : more).Replace("{0}", n.ToString());
    /// <summary>Only for tools/words.ps1, which collects the texts: this one is looked up where it is shown.</summary>
    public static string Later(string text) => text;
    /// <summary>A country in the chosen language. .NET only knows its English name and its own, so this asks the tables Windows has.</summary>
    public static string CountryName(string code)
    {
        try { var name = new char[80]; var n = uloc_getDisplayCountry("und_" + code, Code == "en" ? "en-GB" : Code, name, name.Length, out var wrong); if (wrong <= 0 && n is > 0 and < 80) return new(name, 0, n); }
        catch (Exception e) when (e is DllNotFoundException or EntryPointNotFoundException) { }
        try { return new RegionInfo(code).EnglishName; } catch (ArgumentException) { return code; }
    }
    [DllImport("icu.dll", CallingConvention = CallingConvention.Cdecl, CharSet = CharSet.Unicode)]
    static extern int uloc_getDisplayCountry([MarshalAs(UnmanagedType.LPStr)] string locale, [MarshalAs(UnmanagedType.LPStr)] string language, [Out, MarshalAs(UnmanagedType.LPArray)] char[] name, int length, out int wrong);

    /// <summary>Lets Say($"...") see the sentence and what goes into it apart, as the order may be another one in another language.</summary>
    [InterpolatedStringHandler]
    public readonly struct Line(int letters, int holes)
    {
        readonly StringBuilder _key = new(letters + holes * 3);
        readonly List<string> _holes = new(holes);
        public void AppendLiteral(string s) => _key.Append(s);
        public void AppendFormatted<T>(T value) { _key.Append('{').Append(_holes.Count).Append('}'); _holes.Add(value?.ToString() ?? ""); }
        public override string ToString() { var holes = _holes; return Hole().Replace(Say(_key.ToString()), m => int.Parse(m.Groups[1].Value) is var n && n < holes.Count ? holes[n] : ""); }
    }
    [GeneratedRegex(@"\{(\d)\}")] private static partial Regex Hole();
}
