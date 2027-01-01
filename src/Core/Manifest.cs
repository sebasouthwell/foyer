using System.IO;
using System.Reflection;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.Json.Serialization;
using System.Text.RegularExpressions;
namespace Foyer;

/// <summary>
/// What an app for Foyer says about itself, in the foyer.json of its folder. Foyer's own and imported ones follow the same
/// standard and pass the same checks. It is written down in docs/app-standard.md and docs/foyer.schema.json: change all three
/// together, and raise Standard when apps made for the old one would stop working.
/// </summary>
[JsonUnmappedMemberHandling(JsonUnmappedMemberHandling.Disallow)]
public class Manifest
{
    public const int Standard = 1;

    [JsonPropertyName("$schema")] public string? Schema { get; set; }
    /// <summary>The version of the standard it follows.</summary>
    public int Foyer { get; set; }
    public string Id { get; set; } = "";
    public string Kind { get; set; } = ""; // service | module | extension | skin
    public string Name { get; set; } = "";
    public string Version { get; set; } = "";
    /// <summary>The oldest version of Foyer itself that it works with, such as 1.2.0. Any, when it does not say.</summary>
    [JsonPropertyName("needs")] public string? NeedsFoyer { get; set; }
    public string Description { get; set; } = "";
    public string? Author { get; set; }
    public string? Homepage { get; set; }
    /// <summary>What it needs or touches, from the list in Uses.</summary>
    [JsonPropertyName("uses")] public string[] Needs { get; set; } = [];
    /// <summary>For a service: its sites and buttons.</summary>
    public Service? Service { get; set; }
    /// <summary>For a skin: its colours, letters and effects.</summary>
    public Skin? Skin { get; set; }
    /// <summary>For a module or extension: the class that Foyer starts.</summary>
    public string? Class { get; set; }
    /// <summary>For a module or extension: settings people may change, with what they start as.</summary>
    public Dictionary<string, JsonNode> Settings { get; set; } = [];

    /// <summary>Everything "uses" may hold. Checked ones are refused if they are done without being declared; for the others
    /// there is only the author's word, since a module is a program and Foyer cannot see all that it does.</summary>
    public static readonly Dictionary<string, (string Says, bool Checked)> Uses = new()
    {
        ["pages"] = ("runs scripts or presses buttons in the pages you open", true),
        ["titles"] = ("adds titles of its own to search and home", true),
        ["offers"] = ("adds more places to watch to the catalogue", true),
        ["phone"] = ("shows on the phone remote", true),
        ["localApi"] = ("adds commands to the local API", true),
        ["signIns"] = ("reads pages of services you are signed in to", false),
        ["internet"] = ("contacts other sites by itself", false),
        ["files"] = ("reads or writes files on this PC", false),
    };

    static readonly JsonSerializerOptions Strict = new(JsonSerializerDefaults.Web) { ReadCommentHandling = JsonCommentHandling.Skip, AllowTrailingCommas = true };

    /// <summary>Reads and checks the foyer.json in a folder. Anything wrong is an InvalidDataException that says what to change.</summary>
    public static Manifest Read(string dir)
    {
        var id = Path.GetFileName(dir);
        InvalidDataException Bad(string why) => new($"{id}: {why}");
        var file = Path.Combine(dir, "foyer.json");
        if (!File.Exists(file)) throw Bad("it has no foyer.json");
        Manifest m;
        try
        {
            var text = File.ReadAllText(file);
            // The version comes first: a later standard may have fields that this one does not know.
            var o = JsonNode.Parse(text, null, new JsonDocumentOptions { CommentHandling = JsonCommentHandling.Skip, AllowTrailingCommas = true }) as JsonObject ?? throw Bad("foyer.json is not an object");
            if (o["foyer"] is not JsonValue v || !v.TryGetValue(out int standard) || standard < 1) throw Bad($"foyer.json needs \"foyer\": {Standard}, the version of the standard");
            if (standard > Standard) throw Bad("it was made for a newer Foyer, so update Foyer first");
            // This too, since what is new in that version may include fields.
            if (o["needs"] is { } least)
            {
                if (least is not JsonValue w || !w.TryGetValue(out string? version) || !Regex.IsMatch(version, @"^\d{1,4}\.\d{1,4}\.\d{1,4}$")) throw Bad("\"needs\" must be a version of Foyer, such as 1.0.0");
                if (!Updates.AtLeast(version)) throw Bad($"it needs Foyer {version}, and this is {Updates.Version}, so update Foyer first");
            }
            m = JsonSerializer.Deserialize<Manifest>(text, Strict)!;
        }
        catch (JsonException e) { throw Bad("foyer.json: " + Regex.Replace(e.Message, @"^The JSON property '([^']+)' could not be mapped.*$", "\"$1\" is not a field of the standard").Replace("System.Text.Json.", "")); }

        if (!Regex.IsMatch(id, "^[a-z0-9][a-z0-9-]{0,40}$")) throw Bad("the folder's name may have only small letters, digits and hyphens");
        if (m.Id != id) throw Bad($"\"id\" must be the folder's name, but it is \"{m.Id}\"");
        if (m.Kind is not ("service" or "module" or "extension" or "skin")) throw Bad("\"kind\" must be service, module, extension or skin");
        var folder = Path.GetFileName(Path.GetDirectoryName(dir));
        if (FolderOf(m.Kind) != folder) throw Bad($"a {m.Kind} does not belong in {folder}/");
        if (m.Name.Trim() is "" or { Length: > 40 }) throw Bad("\"name\" must have 1 to 40 characters");
        if (!Regex.IsMatch(m.Version, @"^\d+\.\d+\.\d+$")) throw Bad("\"version\" must look like 1.0.0");
        if (m.Description.Trim() is "" or { Length: > 200 }) throw Bad("\"description\" must have 1 to 200 characters");
        if (m.Homepage != null && !Services.IsWeb(m.Homepage)) throw Bad("\"homepage\" must be a web address");
        if (m.Needs.FirstOrDefault(u => !Uses.ContainsKey(u)) is { } odd) throw Bad($"\"uses\" has \"{odd}\", which is not one of {string.Join(", ", Uses.Keys)}");

        if (m.Kind == "skin")
        {
            if (m.Skin is not { } look) throw Bad("a skin needs \"skin\"");
            if (m.Service != null || m.Class != null || m.Settings.Count > 0 || m.Needs.Length > 0) throw Bad("a skin is only a look: it cannot have \"service\", \"class\", \"settings\" or \"uses\"");
            if (look.Problem(dir) is { } wrong) throw Bad(wrong);
            return m;
        }
        if (m.Skin != null) throw Bad("only a skin has \"skin\"");
        if (m.Kind == "service")
        {
            if (m.Service is not { } s) throw Bad("a service needs \"service\", with at least home and hosts");
            if (m.Class != null || m.Settings.Count > 0) throw Bad("a service cannot have \"class\" or \"settings\"; those are for modules");
            if (!Services.IsWeb(s.Home) || s.Hosts.Length == 0 || s.Hosts.Any(h => !h.Contains('.') || h.Contains('/'))) throw Bad("\"service\" needs a home address, and hosts such as example.com");
            if (s.IconBack != null && !Regex.IsMatch(s.IconBack, "^#[0-9a-fA-F]{6}$")) throw Bad("\"iconBack\" must be a colour such as #000000");
            if (s.VideoIn != null && !Pattern(s.VideoIn)) throw Bad("\"videoIn\" must be a pattern with one group, such as [?&]v=(\\w+)");
            if (s.Picture != null && !(s.Picture.StartsWith("https://") && s.Picture.Contains("{id}") && s.VideoIn != null)) throw Bad("\"picture\" must be an https address with {id} in it, and needs \"videoIn\"");
            if (s.PasteLink != null && (s.PasteLink.Length != 2 || !Compiles(s.PasteLink[0]) || !s.PasteLink[1].StartsWith("https://"))) throw Bad("\"pasteLink\" must be a pattern and the https address it becomes");
            if (s.Id != "" || s.Name != "" || s.Module != null) throw Bad("id and name belong at the top of foyer.json, not in \"service\"");
            if ((s.Player.Count > 0 || File.Exists(Path.Combine(dir, "player.js")) || File.Exists(Path.Combine(dir, "episodes.js"))) && !m.Needs.Contains("pages")) throw Bad(Undeclared("pages"));
        }
        else
        {
            if (m.Service != null) throw Bad("only a service has \"service\"");
            if (string.IsNullOrWhiteSpace(m.Class)) throw Bad("\"class\" must name the class that Foyer starts");
            foreach (var (k, v) in m.Settings)
            {
                if (!Regex.IsMatch(k, "^[a-z][A-Za-z0-9]{2,40}$")) throw Bad($"the setting \"{k}\" must be a camelCase name");
                if (typeof(Settings).GetProperties().Any(p => p.Name.Equals(k, StringComparison.OrdinalIgnoreCase))) throw Bad($"the setting \"{k}\" is one of Foyer's own");
                if (v == null || v is JsonObject) throw Bad($"the setting \"{k}\" must start as a text, a number, true, false or a list");
            }
            if (File.Exists(Path.Combine(dir, "ui", "page.js")) && !m.Needs.Contains("pages")) throw Bad(Undeclared("pages"));
            if (File.Exists(Path.Combine(dir, "ui", "phone.js")) && !m.Needs.Contains("phone")) throw Bad(Undeclared("phone"));
        }
        return m;
    }
    static bool Compiles(string p) { try { _ = new Regex(p); return true; } catch (ArgumentException) { return false; } }
    static bool Pattern(string p) { try { return new Regex(p).GetGroupNumbers().Length == 2; } catch (ArgumentException) { return false; } }
    public static string FolderOf(string kind) => kind switch { "service" => "services", "skin" => "skins", _ => "modules" };
    static string Undeclared(string use) => $"it {Uses[use].Says}, so \"uses\" must have \"{use}\"";

    /// <summary>Starts the module's class, and checks that it does no more than it declares.</summary>
    public Module Start(Assembly code, string ui, string? from)
    {
        InvalidDataException Bad(string why) => new($"{Id}: {why}");
        var type = code.GetTypes().FirstOrDefault(t => (t.Name == Class || t.FullName == Class) && t.IsSubclassOf(typeof(Module)) && !t.IsAbstract) ?? throw Bad($"there is no module class called {Class}");
        if (type.IsSubclassOf(typeof(ExtensionModule)) != (Kind == "extension")) throw Bad(Kind == "extension" ? $"{Class} must derive from ExtensionModule" : $"{Class} is a browser extension, so \"kind\" must be extension");
        var m = (Module)Activator.CreateInstance(type)!;
        m.Declare(this, ui, from);
        foreach (var (use, does) in new[] { ("pages", m is ExtensionModule), ("titles", m.Kind != null), ("offers", m is IMoreOffers), ("phone", m.PhoneRoutes.Length + m.PhoneSwitches.Length > 0), ("localApi", m.Routes.Length > 0) })
            if (does && !Needs.Contains(use)) throw Bad(Undeclared(use));
        if (m.PhoneSwitches.FirstOrDefault(p => !Settings.ContainsKey(p)) is { } sw) throw Bad($"the phone switch {sw} is not in \"settings\"");
        if (m.PhoneRoutes.Except(m.Routes).FirstOrDefault() is { } r) throw Bad($"{r} is offered to phones but is not one of its commands");
        return m;
    }

    /// <summary>Foyer.exe --check: every app in a folder laid out like the project. Returns what is wrong.</summary>
    public static List<string> Check(string root)
    {
        var wrong = new List<string>(); var seen = 0;
        foreach (var dir in new[] { "services", "modules", "skins" }.Select(k => Path.Combine(root, k)).Where(Directory.Exists).SelectMany(Directory.GetDirectories))
            try
            {
                seen++;
                var m = Read(dir);
                if (m.Class != null && Directory.GetFiles(dir, "*.dll") is { Length: > 0 } dll)
                    m.Start(dll.Length == 1 ? Assembly.Load(File.ReadAllBytes(dll[0])) : throw new InvalidDataException($"{m.Id}: it has more than one .dll"), Path.Combine(dir, "ui"), null);
            }
            catch (Exception e) { wrong.Add(e is InvalidDataException ? e.Message : $"{Path.GetFileName(dir)}: {e.Message}"); }
        if (seen == 0) wrong.Add("There are no apps here: they go in services/<id>/, modules/<id>/ and skins/<id>/.");
        return wrong;
    }
}
