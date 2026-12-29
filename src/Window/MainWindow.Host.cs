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
