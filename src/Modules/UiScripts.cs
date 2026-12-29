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

    /// <summary>Every service's selectors for its player's buttons, one list for each kind of button.</summary>
    public static string PlayerRules() => JsonSerializer.Serialize(Services.All.SelectMany(s => s.Player).Where(p => p.Value != "")
        .GroupBy(p => p.Key).ToDictionary(g => g.Key, g => string.Join(',', g.Select(p => p.Value))));

    /// <summary>player.js of services, and page.js of modules: each is one object, see ui/player.js.</summary>
    public static string PlayerSites(IEnumerable<Module> modules) => "[" + string.Join(",\n",
        Services.All.Select(s => s.Script("player.js")).OfType<string>()
        .Concat(modules.Select(m => Path.Combine(Folder(m), "page.js")).Where(File.Exists).Select(File.ReadAllText))
        .Select(t => t.Trim().TrimEnd(';'))) + "]";
}
