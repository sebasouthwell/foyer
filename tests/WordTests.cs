using System.IO;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using Xunit;
namespace Foyer.Tests;

/// <summary>
/// Every text Foyer shows, collected from its source, against languages/. tools/words.ps1 runs these with FOYER_WORDS=write, which
/// brings en.json up to date, adds what a language still misses to its file with "" and drops what is no longer used.
/// </summary>
public class WordTests
{
    static readonly string Root = Find();
    static readonly bool Write = Environment.GetEnvironmentVariable("FOYER_WORDS") == "write";
    // Told by the project, as what is built may be somewhere else.
    static string Find() => Path.GetFullPath(typeof(WordTests).Assembly.GetCustomAttributes(false).OfType<System.Reflection.AssemblyMetadataAttribute>().First(a => a.Key == "Source").Value!);
    record Pack(string Language, SortedDictionary<string, string> Words);
    static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web) { WriteIndented = true, Encoder = System.Text.Encodings.Web.JavaScriptEncoder.UnsafeRelaxedJsonEscaping };

    /// <summary>The folder of an app that keeps its words itself, or "" for Foyer's own.</summary>
    static string Home(string file)
    {
        var at = Path.GetRelativePath(Root, file).Split(Path.DirectorySeparatorChar);
        return at.Length > 2 && at[0] is "modules" or "services" or "skins" or "extras" && Directory.Exists(Path.Combine(Root, at[0], at[1], "languages")) ? Path.Combine(at[0], at[1]) : "";
    }

    static readonly Dictionary<string, SortedSet<string>> Texts = Collect();
    static Dictionary<string, SortedSet<string>> Collect()
    {
        var all = new Dictionary<string, SortedSet<string>> { [""] = new(StringComparer.Ordinal) };
        void Add(string file, string key) { var home = Home(file); if (!all.TryGetValue(home, out var set)) all[home] = set = new(StringComparer.Ordinal); set.Add(key); }
        IEnumerable<string> In(string folder, string kind) => Directory.Exists(Path.Combine(Root, folder)) ? Directory.GetFiles(Path.Combine(Root, folder), kind, SearchOption.AllDirectories).Where(f => !Regex.IsMatch(f, @"[\\/](bin|obj)[\\/]")) : [];
        foreach (var f in In("ui", "*.js").Concat(In("modules", "*.js")).Concat(In("services", "*.js")).Concat(In("src", "*.cs")).Concat(In("modules", "*.cs")).Concat(In("extras", "*.js")).Concat(In("extras", "*.cs")))
            if (Path.GetFileName(f) is not ("words.js" or "Words.cs" or "three.js")) foreach (var k in Calls(File.ReadAllText(f), f.EndsWith(".cs"))) Add(f, k);
        foreach (var f in In("ui", "*.html"))
        {
            var t = Regex.Replace(File.ReadAllText(f), @"<!--.*?-->|<head>.*?</head>|<(script|style|kbd)\b.*?</\1>", "", RegexOptions.Singleline);
            foreach (Match m in Regex.Matches(t, @">([^<]+)<")) if (Regex.IsMatch(m.Groups[1].Value, "[A-Za-z]{2}")) Add(f, System.Net.WebUtility.HtmlDecode(m.Groups[1].Value.Trim()));
            foreach (Match m in Regex.Matches(t, @"\s(?:title|aria-label|placeholder)=""([^""]+)""")) if (Regex.IsMatch(m.Groups[1].Value, "[A-Za-z]{2}")) Add(f, System.Net.WebUtility.HtmlDecode(m.Groups[1].Value));
        }
        foreach (var f in In("modules", "foyer.json").Concat(In("services", "foyer.json")).Concat(In("skins", "foyer.json")))
        {
            var j = JsonDocument.Parse(File.ReadAllText(f)).RootElement;
            if (j.TryGetProperty("description", out var d)) Add(f, d.GetString()!);
            if (j.TryGetProperty("service", out var s) && s.TryGetProperty("signOutNote", out var n)) Add(f, n.GetString()!);
        }
        // An extra is offered before it is there with words of its own.
        foreach (var f in In("extras", "foyer.json")) foreach (var k in new[] { "name", "description" }) all[""].Add(JsonDocument.Parse(File.ReadAllText(f)).RootElement.GetProperty(k).GetString()!);
        foreach (var (says, _) in Manifest.Uses.Values) all[""].Add(says);
        foreach (var (home, set) in all) if (home != "") set.ExceptWith(all[""]);
        return all;
    }

    /// <summary>The texts given to say, many and later: also both sides of say(yes ? "a" : "b"), but not what a condition compares with.</summary>
    static IEnumerable<string> Calls(string t, bool sharp)
    {
        foreach (Match m in Regex.Matches(t, sharp ? @"(?<![\w.""])(?:Say|Many|Later)\(" : @"(?<![\w.])(?:say|many|later)(?:\(|(?=`))"))
        {
            var i = m.Index + m.Length;
            if (t[m.Index + m.Length - 1] != '(') { yield return Text(t, ref i, sharp); continue; }
            for (var deep = 0; i < t.Length && deep >= 0;)
            {
                var c = t[i];
                if (c is '"' or '\'' or '`' && !(sharp && c == '\'') || sharp && c == '$' && t[i + 1] == '"')
                {
                    var compared = Regex.IsMatch(t[Math.Max(0, i - 12)..i], @"(===|!==|==|!=|\bis|\bor|\bnot)\s*$"); var text = Text(t, ref i, sharp);
                    if (deep == 0 && !compared && text != "") yield return text;
                    continue;
                }
                if (sharp && c == '\'') { i += t[i + 1] == '\\' ? 4 : 3; continue; }
                if (c is '(' or '[' or '{') deep++; else if (c is ')' or ']' or '}') deep--;
                i++;
            }
        }
    }
    /// <summary>One text from its opening quote on, with {0}, {1} for what is put into it.</summary>
    static string Text(string t, ref int i, bool sharp)
    {
        var holes = sharp ? t[i] == '$' : t[i] == '`'; if (sharp && holes) i++;
        var end = t[i++]; var s = new StringBuilder(); var n = 0;
        while (t[i] != end)
        {
            if (t[i] == '\\') { if (t[i + 1] == 'u') { s.Append((char)Convert.ToInt32(t.Substring(i + 2, 4), 16)); i += 6; } else { s.Append(t[i + 1] == 'n' ? '\n' : t[i + 1]); i += 2; } continue; }
            if (holes && (sharp ? t[i] == '{' : t[i] == '$' && t[i + 1] == '{'))
            {
                i += sharp ? 1 : 2; s.Append('{').Append(n++).Append('}');
                for (var deep = 0; deep > 0 || t[i] != '}';)
                {
                    if (t[i] is '"' or '`' || !sharp && t[i] == '\'' || sharp && t[i] == '$' && t[i + 1] == '"') { Text(t, ref i, sharp); continue; }
                    if (sharp && t[i] == '\'') { i += t[i + 1] == '\\' ? 4 : 3; continue; }
                    if (t[i] == '{') deep++; else if (t[i] == '}') deep--;
                    i++;
                }
                i++; continue;
            }
            s.Append(t[i++]);
        }
        i++; return s.ToString();
    }

    static string FileOf(string home, string code) => Path.Combine(Root, home, "languages", code + ".json");
    static Pack? Read(string file) => File.Exists(file) ? JsonSerializer.Deserialize<Pack>(File.ReadAllText(file), Json) : null;
    static void Save(string file, string name, IEnumerable<KeyValuePair<string, string>> words)
    {
        Directory.CreateDirectory(Path.GetDirectoryName(file)!);
        File.WriteAllText(file, JsonSerializer.Serialize(new { language = name, words = words.OrderBy(w => w.Key, StringComparer.Ordinal).ToDictionary(w => w.Key, w => w.Value) }, Json).Replace("\r\n", "\n") + "\n");
    }
    /// <summary>Every language there is, for Foyer itself and for each app with words of its own.</summary>
    static IEnumerable<(string Home, string Code)> Packs() => from home in Texts.Keys from code in Directory.Exists(Path.Combine(Root, "languages")) ? Directory.GetFiles(Path.Combine(Root, "languages"), "*.json").Select(f => Path.GetFileNameWithoutExtension(f)) : [] where code != "en" select (home, code);

    [Fact]
    public void English_holds_every_text()
    {
        Assert.True(Texts[""].Count > 300, "Hardly any texts were found."); // so that a broken collector cannot pass
        foreach (var (home, keys) in Texts)
        {
            if (Write) Save(FileOf(home, "en"), "English", keys.Select(k => KeyValuePair.Create(k, k)));
            var missing = keys.Except(Read(FileOf(home, "en"))?.Words.Keys.ToArray() ?? []).ToList();
            Assert.True(missing.Count == 0, $"{Path.Combine(home, "languages", "en.json")} is behind. Run tools\\words.ps1. Missing: {string.Join(" | ", missing.Take(10))}");
        }
    }

    [Fact]
    public void Languages_fit_the_texts()
    {
        var wrong = new List<string>();
        foreach (var (home, code) in Packs())
        {
            var pack = Read(FileOf(home, code)); var keys = Texts[home];
            if (Write)
            {
                var name = pack?.Language ?? Read(FileOf("", code))!.Language;
                Save(FileOf(home, code), name, keys.Select(k => KeyValuePair.Create(k, pack?.Words.GetValueOrDefault(k) ?? ""))); pack = Read(FileOf(home, code));
            }
            foreach (var (k, v) in pack?.Words ?? []) // each {0} has to be one that the English has too
                if (v != "" && Holes(v).Except(Holes(k)).Any()) wrong.Add($"{code}: {v}");
        }
        Assert.Empty(wrong);
        static IEnumerable<string> Holes(string s) => Regex.Matches(s, @"\{\d*\}").Select(m => m.Value);
    }

    /// <summary>French is one of the two languages Foyer comes in, so nothing may be missing. Others may be unfinished, and show English for the rest.</summary>
    [Fact]
    public void French_is_complete()
    {
        var missing = Texts.SelectMany(t => t.Value.Where(k => string.IsNullOrWhiteSpace(Read(FileOf(t.Key, "fr"))?.Words.GetValueOrDefault(k))).Select(k => $"{t.Key} {k}")).ToList();
        Assert.True(missing.Count == 0, $"{missing.Count} texts have no French yet: {string.Join(" | ", missing.Take(10))}");
        // A sentence that puts something in has to put it in in French too.
        Assert.Empty(Texts.SelectMany(t => t.Value.Where(k => Regex.Matches(k, @"\{\d\}").Any(m => !Read(FileOf(t.Key, "fr"))!.Words[k].Contains(m.Value)))));
    }

    [Fact]
    public void Words_are_looked_up()
    {
        try
        {
            Words.Use("fr"); Assert.Equal("fr", Words.Code);
            Assert.Equal("Fermer", Words.Say("Close"));
            var name = "Dark"; Assert.Contains(name, Words.Say($"Saved {name}")); Assert.NotEqual("Saved Dark", Words.Say($"Saved {name}"));
            Assert.Equal("Not a text of Foyer", Words.Say("Not a text of Foyer"));
            Assert.Equal("Allemagne", Words.CountryName("DE"));
            // Someone's own file wins over Foyer's, and a new one is a new language.
            Directory.CreateDirectory(Words.Own); File.WriteAllText(Path.Combine(Words.Own, "fr.json"), """{ "words": { "Close": "Ferme" } }"""); File.WriteAllText(Path.Combine(Words.Own, "cy.json"), """{ "language": "Cymraeg", "words": {} }"""); File.WriteAllText(Path.Combine(Words.Own, "de.json"), "not json");
            Words.Use("fr"); Assert.Equal("Ferme", Words.Say("Close")); Assert.Contains(Words.All(), l => l.Name == "Cymraeg"); Assert.DoesNotContain(Words.All(), l => l.Code == "de");
            Words.Use("xx"); Assert.Equal("en", Words.Code); Assert.Equal("Close", Words.Say("Close"));
        }
        finally { if (Directory.Exists(Words.Own)) Directory.Delete(Words.Own, true); Words.Use("en"); }
    }
}
