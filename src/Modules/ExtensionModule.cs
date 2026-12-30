using System.IO;
using System.Text.Json.Nodes;
using Microsoft.Web.WebView2.Core;
namespace Foyer;

/// <summary>
/// A browser extension that runs inside Foyer, with a switch, a status line and usually a panel beside the page. A new
/// one needs only what is abstract here; the switch in the options strip, on the phone and the rail button come with it.
/// </summary>
public abstract class ExtensionModule : Module
{
    public string Name => Manifest.Name;
    /// <summary>The on/off setting's name.</summary>
    public abstract string Switch { get; }
    /// <summary>Finds or prepares the unpacked extension. Exactly one of the two answers is null.</summary>
    protected abstract Task<(string? Folder, string? Why)> Find();
    /// <summary>Recognises copies from earlier runs, so that switching off reaches them.</summary>
    protected abstract bool Mine(CoreWebView2BrowserExtension x);
    /// <summary>The panel's address inside the extension; site is the host name of the service on screen.</summary>
    public abstract string PanelPage(string site);

    public virtual string Short => Name[..2]; // on the button when there is no icon
    public virtual string Note => "";
    public virtual string[] On => []; // ids of the services it works on
    public virtual double PanelWidth => 360;
    public virtual string PanelButton => Name + " panel";
    public virtual string? PanelScript => null;
    public virtual bool HasPanel => true;
    /// <summary>True when it works with any page, so its panel is told about browser tabs as well as services.</summary>
    public virtual bool AnySite => false;
    public virtual string? OptionsPage => null;
    /// <summary>The browser's id for it, when known before it is loaded.</summary>
    public virtual string? BrowserId => ExtensionId;
    protected virtual void Added(CoreWebView2BrowserExtension x) { }

    public string State { get; private set; } = Later("Off");
    public string? ExtensionId { get; private set; }
    string? _icon;
    protected string? IconData => _icon;
    public bool Loaded => State == "On";
    public bool Wanted => Host.Settings.IsOn(Switch);
    /// <summary>False only while it is still being loaded for the first time.</summary>
    public bool Decided => State != "Off" || !Wanted;
    public string PanelUrl(string site) => $"chrome-extension://{ExtensionId}/{PanelPage(site)}";

    public override string[] PhoneSwitches => [Switch];
    public override object? Status => new { extension = true, name = Name, @switch = Switch, state = State, icon = _icon, @short = Short, note = Note, on = On, width = PanelWidth, button = PanelButton };

    public override async Task SettingsChanged(IReadOnlySet<string> asked)
    {
        if (!Settings.Keys.Any(asked.Contains)) return;
        await Load();
        Host.Toast(Loaded ? Say($"{Name} is on. Reload any open player.") : $"{Name}: {Say(State)}");
    }

    public async Task Load()
    {
        try
        {
            if (!Wanted)
            {
                // Disabled, not removed: removing it would also wipe its sign-in and saved choices.
                foreach (var x in (await Host.Profile.GetBrowserExtensionsAsync()).Where(Mine)) await x.EnableAsync(false);
                State = "Off";
                Host.ClosePanel(Id);
                return;
            }
            var (dir, why) = await Find();
            if (dir == null) { State = why!; return; }
            var wasOff = (await Host.Profile.GetBrowserExtensionsAsync()).Any(x => Mine(x) && !x.IsEnabled);
            var ext = await Host.Profile.AddBrowserExtensionAsync(dir);
            // Added again after being switched off, it says that it is on while its pages are still refused, until it is really switched.
            if (wasOff) await ext.EnableAsync(false);
            if (wasOff || !ext.IsEnabled) await ext.EnableAsync(true);
            ExtensionId = ext.Id;
            Added(ext);
            _icon = Icon(dir);
            State = Later("On");
        }
        catch (Exception e) { State = Say($"Could not load: {e.Message}"); Store.Log($"{Name}: {e}"); }
    }

    /// <summary>Switches it off and on again, for when its pages are refused.</summary>
    public async Task Restart()
    {
        foreach (var x in await Host.Profile.GetBrowserExtensionsAsync()) if (x.Id == ExtensionId) { await x.EnableAsync(false); await x.EnableAsync(true); }
    }

    protected static string? Icon(string dir)
    {
        try
        {
            var icons = JsonNode.Parse(File.ReadAllText(Path.Combine(dir, "manifest.json")))?["icons"]?.AsObject();
            var file = icons?.OrderByDescending(k => int.Parse(k.Key)).Select(k => (string?)k.Value).FirstOrDefault();
            return file == null ? null : "data:image/png;base64," + Convert.ToBase64String(File.ReadAllBytes(Path.Combine(dir, file.TrimStart('/'))));
        }
        catch (Exception e) { Store.Log("icon: " + e.Message); return null; }
    }

    // WebView2 has no toolbar and gives each view its own window, so an extension's idea of "the active tab" finds nothing.
    // Teleparty's copy on disk is made from TabsShim, so a change to it needs a new ShimVersion there.
    protected const string TabsShim = """
    // Added by Foyer. Each view is its own window here, so "the active tab" has to mean the streaming page in use.
    (() => {
      const HOSTS = ['netflix.com', 'primevideo.com', 'amazon.co.uk', 'amazon.com', 'disneyplus.com', 'crunchyroll.com', 'youtube.com'];
      const real = chrome.tabs.query.bind(chrome.tabs), contains = chrome.permissions.contains.bind(chrome.permissions);
      const hostOf = u => { try { return new URL(u).hostname; } catch { return ''; } };
      const on = (t, h) => { const x = hostOf(t.url || ''); return x === h || x.endsWith('.' + h); };
      const wanted = globalThis.document ? decodeURIComponent(location.hash.slice(1)) : '';
      if (wanted) chrome.storage.local.set({ foyerHost: wanted });
      const query = async q => {
        if (!q || !q.active) return real(q || {});
        const all = (await real({})).filter(t => HOSTS.some(h => on(t, h)));
        const host = wanted || (await chrome.storage.local.get('foyerHost')).foyerHost;
        const best = all.find(t => host && on(t, host)) || all[0];
        return best ? [best] : real(q);
      };
      chrome.tabs.query = (q, cb) => { const p = query(q); if (cb) { p.then(cb); return; } return p; };
      chrome.permissions.contains = (p, cb) => {
        const r = (p.origins || []).includes('*://*/*') ? Promise.resolve(true) : contains(p);
        if (cb) { r.then(cb); return; } return r;
      };
    })();
    """;

    /// <summary>The same idea for an extension page that is left unmodified: use it as PanelScript.</summary>
    protected static readonly string PanelShim = "if (location.protocol === 'chrome-extension:' && globalThis.chrome?.tabs) {\n" + TabsShim + """

      // Links and "watch" buttons open in Foyer's own views (the panel's window.open is routed there).
      const go = (p, cb) => { if (p?.url) window.open(p.url); const r = Promise.resolve({}); if (cb) r.then(cb); return r; };
      chrome.tabs.create = go;
      const update = chrome.tabs.update.bind(chrome.tabs);
      chrome.tabs.update = (a, b, c) => typeof a === 'object' ? go(a, b) : update(a, b, c);
    }
    """;
}
