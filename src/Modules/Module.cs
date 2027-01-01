using System.IO;
using System.Reflection;
using System.Text.Json.Nodes;
using System.Windows;
using System.Windows.Controls;
using Microsoft.Web.WebView2.Core;
namespace Foyer;

/// <summary>
/// An optional part of Foyer, in a folder of its own under modules/. Its foyer.json names the class that derives from this, so
/// deleting the folder and building again leaves the feature out, and nothing else has to change. A module may talk to
/// Foyer only through Host, and Foyer to it only through what is below; every member has a do-nothing default.
/// Its scripts go in the module's ui folder: pc.js for Foyer's window and phone.js for the phone page (see ui/modules.js).
/// </summary>
public abstract class Module
{
    public IHost Host { get; set; } = null!;
    /// <summary>What its foyer.json says: its name, settings and what it uses. See docs/app-standard.md.</summary>
    public Manifest Manifest { get; private set; } = null!;
    /// <summary>Where its scripts are.</summary>
    public string Ui { get; private set; } = "";
    /// <summary>The import it came with (see Imports.cs), or null when it was built in.</summary>
    public string? From { get; private set; }
    internal void Declare(Manifest m, string ui, string? from) => (Manifest, Ui, From) = (m, ui, from);
    public string Id => Manifest.Id;

    // ---- settings: declared in foyer.json, and kept in library.json beside Foyer's own ----
    public Dictionary<string, JsonNode> Settings => Manifest.Settings;
    /// <summary>On/off settings that the phone may change too.</summary>
    public virtual string[] PhoneSwitches => [];
    /// <summary>Some settings were just set. asked holds the names, whether or not the value differs.</summary>
    public virtual Task SettingsChanged(IReadOnlySet<string> asked) => Task.CompletedTask;

    // ---- when things happen ----
    /// <summary>The browser is ready, but no page has been opened. Return quickly; first pages wait for extensions only.</summary>
    public virtual void Start() { }
    /// <summary>Foyer has finished starting and the usual services are open in the background.</summary>
    public virtual void Settled() { }
    /// <summary>Foyer's own screens have loaded: send them what they should show.</summary>
    public virtual void ScreensReady() { }
    public virtual void HomeShown() { }
    public virtual void ServiceOpened(Service s) { }
    public virtual void SignedOut(Service s) { }
    public virtual void CountryChanged() { }
    /// <summary>Something really played on a service for a while. Called again every quarter of a minute.</summary>
    public virtual void Watched(Service s) { }

    // ---- what it adds ----
    /// <summary>It has a panel of its own beside the page, which pc.js draws and which gets a button in the side menu (panel in ui/modules.js).</summary>
    public virtual bool OwnPanel => false;
    /// <summary>Other places the phone page may load pictures from, as origins.</summary>
    public virtual string[] PictureSites => [];
    /// <summary>Services of its own, with Module set to Id. Asked again after Host.ServicesChanged.</summary>
    public virtual IEnumerable<Service> Services => [];
    /// <summary>A kind of title of its own, such as "concert", searched only through this module.</summary>
    public virtual string? Kind => null;
    public virtual IEnumerable<Item> Search(string q) => [];
    public virtual Item? ByKey(string key) => null;
    /// <summary>The title a page on the module's own service is about, by one of the names the page gives.</summary>
    public virtual Item? Named(string name) => null;
    /// <summary>
    /// The parts of one of its titles, in groups, listed as a show's episodes are; null when it has none. An offer's address opens that part.
    /// Sets the title's Episode to the part that is next. For previous and next, its page.js says { name, part, partTitle } in status().
    /// </summary>
    public virtual Task<List<Catalogue.Season>?> Parts(Item i) => Task.FromResult<List<Catalogue.Season>?>(null);
    /// <summary>This part of a title plays now; called about once a second.</summary>
    public virtual void PartPlays(Item i, string part) { }
    /// <summary>What this module's part of the screens needs with the settings: for example whether it is connected.</summary>
    public virtual object? Status => null;
    /// <summary>A short text that changes when there is something new to fetch, for the phone.</summary>
    public virtual string? Mark => null;
    /// <summary>A message from the module's own pc.js: tell(id, act, {...}).</summary>
    public virtual Task Message(string act, JsonObject m) => Task.CompletedTask;
    /// <summary>Commands for the local API, as "GET /v1/name".</summary>
    public virtual string[] Routes => [];
    /// <summary>Those of the Routes that a paired phone may use as well.</summary>
    public virtual string[] PhoneRoutes => [];
    public virtual Task<(int, object)> Api(string route, JsonObject body, string? q) => Task.FromResult<(int, object)>((404, new { error = "No such command." }));
    /// <summary>Where a paired phone may PUT a file in pieces, as {UploadPath}?id=…&at=…, each at most 4 MB. Not called on the window's thread.</summary>
    public virtual string? UploadPath => null;
    public virtual Task<(int, object)> Upload(string id, long at, System.IO.Stream from, System.Threading.CancellationToken gone) => Task.FromResult<(int, object)>((404, new { error = "No such command." }));
    /// <summary>First part of the address of pictures only the module can fetch: /{PicturePath}/{name}.</summary>
    public virtual string? PicturePath => null;
    public virtual Task<(string Type, byte[] Bytes)?> Picture(string name) => Task.FromResult<(string, byte[])?>(null);

    static readonly string OwnFolder = Path.Combine(AppContext.BaseDirectory, "modules");
    static string[] OwnFolders => Directory.Exists(OwnFolder) ? Directory.GetDirectories(OwnFolder) : [];
    public static IEnumerable<string> BuiltIn => OwnFolders.Select(d => Path.GetFileName(d));

    /// <summary>One of each module that was built in or imported, in order of name. One that breaks the standard is left out.</summary>
    public static List<Module> FindAll()
    {
        var all = new List<Module>();
        foreach (var dir in OwnFolders) Take(all, dir, () => typeof(Module).Assembly, Path.Combine(AppContext.BaseDirectory, "ui", "modules", Path.GetFileName(dir)), null);
        foreach (var dir in Imports.Folders("modules")) TakeAdded(all, dir);
        return [.. all.OrderBy(m => m.Id, StringComparer.Ordinal)];
    }
    /// <summary>One that was added while Foyer runs, or null if it cannot be used.</summary>
    public static Module? Late(string id, IEnumerable<Module> there)
    {
        var all = there.ToList(); var had = all.Count;
        if (Imports.Folders("modules").FirstOrDefault(d => Path.GetFileName(d) == id) is { } dir) TakeAdded(all, dir);
        return all.Count > had ? all[^1] : null;
    }
    // Read into memory first, so that the file can be removed or replaced while Foyer runs.
    static void TakeAdded(List<Module> all, string dir)
    {
        if (Directory.GetFiles(dir, "*.dll") is [var dll]) Take(all, dir, () => Assembly.Load(File.ReadAllBytes(dll)), Path.Combine(dir, "ui"), Path.GetFileName(Path.GetDirectoryName(Path.GetDirectoryName(dir))));
    }
    static void Take(List<Module> all, string dir, Func<Assembly> code, string ui, string? from)
    {
        try
        {
            var it = Manifest.Read(dir);
            if (all.Any(x => x.Id == it.Id)) throw new InvalidDataException("there is one already");
            if (it.Settings.Keys.FirstOrDefault(k => all.Any(x => x.Settings.ContainsKey(k))) is { } k) throw new InvalidDataException($"another module has the setting {k}");
            all.Add(it.Start(code(), ui, from));
        }
        catch (Exception e) { Imports.Trouble[Path.GetFileName(dir)] = e is InvalidDataException ? e.Message : Say("It may be made for another version of Foyer."); Store.Log($"module {Path.GetFileName(dir)} left out: {e.Message}{(e is InvalidDataException ? "" : " It may be made for another version of Foyer.")}"); }
    }
}

/// <summary>What Foyer offers its modules.</summary>
public interface IHost
{
    CoreWebView2Environment Browser { get; }
    CoreWebView2Profile Profile { get; }
    Window Window { get; }
    /// <summary>Somewhere to put a page that should not be seen.</summary>
    Panel Hidden { get; }
    Settings Settings { get; }
    Catalogue Catalogue { get; }
    IEnumerable<Service> Shown { get; }
    Task<bool> Playing();
    void Toast(string text);
    /// <summary>Saves the settings and tells the screens, including every module's Status.</summary>
    void SettingsSaved();
    /// <summary>Sends data to the module's receive() in pc.js.</summary>
    void Send(Module to, object data);
    /// <summary>The module's Services are different now. Also closes the page of the service named, if it is open.</summary>
    void ServicesChanged(string close);
    /// <summary>Titles may be on other services now, so saved links are looked up again.</summary>
    Task OffersChanged();
    void ClosePanel(string id);
    /// <summary>What plays now: { player, service, item }, with the episode in player, or { player, page: { url, title } } in a browser tab. Player is null when nothing does.</summary>
    Task<object> Now();
    /// <summary>Opens a title from the catalogue on one service. Returns why not: "service" when it is not used here, "title" when the title is not on it in this country.</summary>
    Task<string?> Open(Item item, string service, string? episode, bool play);
    /// <summary>Starts a film on whichever service of those searched has it, or shows a series' episodes to choose from. Returns why not, as Open does.</summary>
    Task<string?> Start(Item item);
    /// <summary>Opens a page in the browser. Only for an address that the person has agreed to.</summary>
    Task OpenPage(string url);
    /// <summary>Runs an expression on the page on screen, as if a person had pressed something there, and gives its value. Null when Foyer's own screens show, or when
    /// it fails. Needs "pages" in uses.</summary>
    Task<JsonNode?> OnPage(Module from, string script);
    /// <summary>Searches and lists only these services until called with null.</summary>
    void Narrow(IReadOnlyCollection<string>? services);
    /// <summary>While on, Foyer leaves game controllers to this module, whose part of the screen reads them itself.</summary>
    void OwnController(Module by, bool on);
    /// <summary>Shows a short text over the page on screen for a few seconds.</summary>
    Task Over(string? who, string text);
}

/// <summary>For a module that knows about more places to watch: channels sold through a service, for example.</summary>
public interface IMoreOffers
{
    string ServiceId { get; }
    /// <summary>Changes when the answers below would.</summary>
    string OffersMark { get; }
    /// <summary>More JustWatch package codes to ask for.</summary>
    Task<string[]> Codes(string region);
    /// <summary>What to call this package if the user has it, or null.</summary>
    string? Covers(string? packageName);
}
