using System.IO;
using System.Text.Json;
namespace Foyer;

/// <summary>Gathers the scripts that modules and services add to Foyer's screens and to the pages it opens.</summary>
public static class UiScripts
{
    public const string ImportsHost = "foyer-imports.example"; // the imports folder, for Foyer's own window only
    static string Folder(Module m) => m.Ui;

    /// <summary>Tells ui/modules.js which modules have a script of this name: pc.js or phone.js.</summary>
    public static string List(IEnumerable<Module> modules, string name) =>
        $"window.foyerModules = {JsonSerializer.Serialize(modules.Where(m => File.Exists(Path.Combine(Folder(m), name))).Select(m => m.Id))};" +
        (name == "pc.js" ? $"window.foyerImported = {JsonSerializer.Serialize(modules.Where(m => m.From != null).ToDictionary(m => m.Id, m => $"https://{ImportsHost}/{m.From}/modules/{m.Id}/ui/"))};" : "");

    public static string? PhoneScript(IEnumerable<Module> modules, string id) =>
        modules.FirstOrDefault(m => m.Id == id) is { } m && Path.Combine(Folder(m), "phone.js") is var p && File.Exists(p) ? p : null;

    /// <summary>ui/player.js with what this copy of Foyer puts in it, as it runs in every page.</summary>
    public static string Player(IEnumerable<Module> modules, string config) => File.ReadAllText(Path.Combine(AppContext.BaseDirectory, "ui", "player.js"))
        .Replace("__FOYER_CFG__", config).Replace("__FOYER_RULES__", PlayerRules()).Replace("__FOYER_SITES__", PlayerSites(modules));

    /// <summary>Every service's selectors for its player's buttons, one list for each kind of button.</summary>
    public static string PlayerRules() => JsonSerializer.Serialize(Services.All.SelectMany(s => s.Player).Where(p => p.Value != "")
        .GroupBy(p => p.Key).ToDictionary(g => g.Key, g => string.Join(',', g.Select(p => p.Value))));

    /// <summary>player.js of services, and page.js of modules: each is one object, see ui/player.js.</summary>
    public static string PlayerSites(IEnumerable<Module> modules) => "[" + string.Join(",\n",
        Services.All.Select(s => s.Script("player.js")).OfType<string>()
        .Select(t => t.Trim().TrimEnd(';'))
        .Concat(modules.Where(m => File.Exists(Path.Combine(Folder(m), "page.js"))).Select(m => (m, Text: File.ReadAllText(Path.Combine(Folder(m), "page.js")).Trim().TrimEnd(';')))
            // Only one that says it uses the phone gets a name here, without which its panel is not shown.
            .Select(x => x.m.Manifest.Needs.Contains("phone") ? $"Object.assign(\n{x.Text}\n,{{from:{JsonSerializer.Serialize(x.m.Id)}}})" : x.Text))) + "]";
}
