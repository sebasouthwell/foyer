using System.Text.Json;
using System.Text.Json.Nodes;
using System.Windows;
using System.Windows.Controls;
using Microsoft.Web.WebView2.Core;
namespace Foyer;

// What the window offers its modules, and how it asks them things. See Modules/Module.cs.
public partial class MainWindow : IHost
{
    // Replaced, never changed in place: something may be going through it.
    List<Module> _modules = [.. Module.FindAll(), .. AddedExtension.All()];
    IEnumerable<ExtensionModule> Extensions => _modules.OfType<ExtensionModule>();
    ExtensionModule? Extension(string? id) => Extensions.FirstOrDefault(x => x.Id == id);
    Module? ModuleFor(Item i) => _modules.Find(m => m.Kind != null && m.Kind == i.Kind);

    void PlugIn()
    {
        foreach (var m in _modules) m.Host = this;
        _store.Fill(_modules.SelectMany(m => m.Settings));
        _catalogue.More = [.. _modules.OfType<IMoreOffers>()];
        Services.Load(_modules.SelectMany(m => m.Services));
    }

    /// <summary>One module failing must not take the others, or Foyer, with it.</summary>
    void Each(Action<Module> act)
    {
        foreach (var m in _modules) try { act(m); } catch (Exception e) { Store.Log($"module {m.Id}: {e}"); }
    }

    /// <summary>What modules find in titles of their own, if this search is for them.</summary>
    List<Item> OwnTitles(string? q, string kind, string? only) => string.IsNullOrWhiteSpace(q) ? [] :
        [.. _modules.Where(m => m.Kind != null && (kind == "all" || kind == m.Kind) && Shown.Any(s => s.Module == m.Id && (only is null or "" || s.Id == only))).SelectMany(m => m.Search(q))];
    static bool InCatalogue(string kind) => kind is "all" or "film" or "tv";

    async Task<(string Type, byte[] Bytes)?> Picture(string path)
    {
        var at = path.Trim('/').Split('/');
        if (at is ["icons", var id]) return Icons.Read(id);
        return at.Length == 2 && _modules.Find(m => m.PicturePath == at[0]) is { } m ? await m.Picture(at[1]) : null;
    }

    // ---- IHost ----
    CoreWebView2Environment IHost.Browser => _env;
    CoreWebView2Profile IHost.Profile => _keeper.CoreWebView2.Profile;
    Window IHost.Window => this;
    Panel IHost.Hidden => Stage;
    Settings IHost.Settings => _store.Settings;
    Catalogue IHost.Catalogue => _catalogue;
    IEnumerable<Service> IHost.Shown => Shown;
    async Task<bool> IHost.Playing() => (bool?)JsonSerializer.SerializeToNode(await PlayerStatus(), Store.Json)?["playing"] == true;
    void IHost.Toast(string text) => Toast(text);
    void IHost.SettingsSaved() { _store.Save(); PushSettings(); }
    void IHost.Send(Module to, object data) => Post(new { type = "module", id = to.Id, data });
    void IHost.ClosePanel(string id) { if (_panel == id) ShowPanel(null); }
    async Task<object> IHost.Now()
    {
        var player = await PlayerStatus();
        var v = player == null ? null : _playerView;
        if (v is { Service: null, Core: { } tab }) return new { player, page = new { url = tab.Source, title = tab.DocumentTitle } };
        if (v?.Service is not { Module: null }) v = null;
        // Nothing plays yet, but it was asked for a moment ago.
        if (player == null && _active is { Service.Module: null, Opened: { } coming } next && DateTime.UtcNow - next.Starting < TimeSpan.FromSeconds(30)) return new { player, opening = new { coming.Key, coming.Title } };
        var (i, sure) = v?.Now(((double?)player?["duration"] ?? 0) > 90) ?? default;
        // A video that is in no catalogue has only its address.
        if (i == null && v is { Service: { VideoIn: not null } s, Core: { } at } && s.Video(at.Source) != null) return new { player, service = s.Id, page = new { url = Service.Place(s, at.Source), title = PageTitle(v), picture = s.PictureOf(at.Source) } };
        return new { player, service = v?.Service?.Id, place = v?.Here, sure, item = i is { Kind: "film" or "tv" } ? new { i.Key, i.Kind, i.Title, i.Year, i.Poster } : null };
    }
    async Task<string?> IHost.Open(Item item, string service, string? episode, bool play)
    {
        if (Shown.All(s => s.Id != service)) return "service";
        await RefreshOffers([item]);
        if (item.Offers.All(o => o.Service != service)) return "title";
        await OpenItem(item, service, play, episode);
        return null;
    }
    async Task<string?> IHost.Start(Item item)
    {
        await RefreshOffers([item]);
        item.Offers = [.. item.Offers.Where(o => Searched.Any(s => s.Id == o.Service))];
        if (item.Offers.Count == 0) return "title";
        if (item.Kind == "tv") { Show(null); Post(new { type = "choose", item }); }
        else await OpenItem(item, item.Offers[0].Service, true);
        return null;
    }
    async Task IHost.OpenPage(string url) { if (Services.IsWeb(url)) await OpenUrl(url); }
    async Task<JsonNode?> IHost.OnPage(Module from, string script) => from.Manifest.Needs.Contains("pages") && _active is { } v ? await v.Fetch(script) : null;
    List<string>? _only;
    /// <summary>The services that searches and lists look in: those shown, or fewer while something narrows them.</summary>
    IEnumerable<Service> Searched => _only == null ? Shown : Shown.Where(s => s.Module != null || _only.Contains(s.Id));
    void IHost.Narrow(IReadOnlyCollection<string>? services) { _only = services?.ToList(); PushSettings(); }
    volatile Module? _padOwner;
    void IHost.OwnController(Module by, bool on) { if (on) _padOwner = by; else if (_padOwner == by) _padOwner = null; }
    async Task IHost.Over(string? who, string text)
    {
        if (_active?.Core is { } c) try { await c.ExecuteScriptAsync($"window.__foyer?.over?.({JsonSerializer.Serialize(who ?? "")},{JsonSerializer.Serialize(text)})"); } catch (Exception e) { Store.Log("over: " + e.Message); }
    }
    void IHost.ServicesChanged(string close)
    {
        Services.Load(_modules.SelectMany(m => m.Services));
        CloseService(close);
        PushSettings();
    }
    async Task IHost.OffersChanged()
    {
        var kept = _store.Favourites.Concat(_store.Recent).ToList();
        foreach (var i in kept) i.Region = null;
        await RefreshOffers(kept);
    }
}
