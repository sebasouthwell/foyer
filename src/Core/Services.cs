using System.IO;
using System.Text.Json.Serialization;
using System.Text.RegularExpressions;
namespace Foyer;

/// <summary>A streaming service that gets its own permanent view. Each is a folder in services/, described in the "service" part of its foyer.json.</summary>
[JsonUnmappedMemberHandling(JsonUnmappedMemberHandling.Disallow)]
public class Service
{
    public string Id { get; set; } = ""; // the folder's name
    public string Name { get; set; } = "";
    public int Order { get; set; } = 100;
    public string Home { get; set; } = "";
    public string SignIn { get; set; } = "";
    public string Search { get; set; } = ""; // the search words go on the end; empty when the site has no such address
    public string[] Hosts { get; set; } = [];
    public string[] CookieDomains { get; set; } = [];
    public string[] Packages { get; set; } = []; // JustWatch's codes for it; without any, it is not in the film catalogue
    public string Icon { get; set; } = ""; // usually empty: the site's own icon is used, see Icons.cs
    public bool NoIcon { get; set; } // show its first letter, and never fetch its icon; the user can still choose a picture
    public string? IconBack { get; set; } // the colour behind an icon that is see-through, such as #000000; white without it
    public string? Only { get; set; } // a pattern for which addresses on those hosts are the service itself
    public string[] PageNames { get; set; } = []; // more names that its page titles end in, as patterns
    public string? SignOutNote { get; set; }
    public string[][] FixLinks { get; set; } = []; // [pattern, replacement] for catalogue links that should go elsewhere
    // Episodes. WholeShow: the catalogue links only to the show. Then either episodes.js in the folder lists them, giving
    // the id for EpisodeLink, or PickEpisodeOnPage has Foyer choose the episode by name on the show's own page.
    public bool WholeShow { get; set; }
    public string? ShowId { get; set; }
    public string? EpisodeLink { get; set; }
    public bool PickEpisodeOnPage { get; set; }
    public string[]? PlayLink { get; set; } // [pattern, replacement] that turns a title's address into one that plays
    // For a site where the address says which video it is after the "?": a pattern whose first group is that video's id.
    public string? VideoIn { get; set; }
    public string? Picture { get; set; } // the address of the picture of a video, with {id} where its id goes
    // For a site that is only used by pasting a link: [pattern, replacement] that turns the link of a video into the address that plays it.
    public string[]? PasteLink { get; set; }
    public Dictionary<string, string> Player { get; set; } = []; // selectors for its buttons, see ui/player.js

    // For services that a module brings along.
    public string? Module { get; set; }
    public bool Audio { get; set; } // sound without a picture: it goes on playing behind Foyer's own screens and never fills the screen

    /// <summary>The import it came with (see Modules/Imports.cs), or null when it is Foyer's own.</summary>
    [JsonIgnore] public string? From { get; private set; }
    string _folder = "";
    public string? Script(string name)
    {
        var file = Path.Combine(_folder, name);
        return _folder != "" && File.Exists(file) ? File.ReadAllText(file) : null;
    }

    public static Service Read(string dir)
    {
        var m = Manifest.Read(dir);
        var s = m.Service!;
        (s.Id, s.Name, s._folder) = (m.Id, m.Name, dir);
        if (s.SignIn == "") s.SignIn = s.Home;
        if (s.CookieDomains.Length == 0) s.CookieDomains = s.Hosts;
        return s;
    }

    /// <summary>The id of the video at an address, for a service that has VideoIn.</summary>
    public string? Video(string? url) => VideoIn != null && url != null && Regex.Match(url, VideoIn) is { Success: true } m ? m.Groups[1].Value : null;

    public string? PictureOf(string? url) => Picture != null && Video(url) is { } id ? Picture.Replace("{id}", id) : null;

    /// <summary>An address without what does not matter for what it shows.</summary>
    public static string Place(Service? s, string url) => url.Split('?', '#')[0] + (s?.VideoIn != null && Regex.Match(url, s.VideoIn) is { Success: true } m ? "?" + m.Value.TrimStart('?', '&') : "");

    /// <summary>The address that plays what a pasted link leads to, or null when that is not one of its videos.</summary>
    public string? Pasted(string? link)
    {
        link = link?.Trim(); if (PasteLink is not [var from, var to] || link is not { Length: > 0 and < 2000 }) return null;
        if (!Regex.IsMatch(link, "^https?://", RegexOptions.IgnoreCase)) link = "https://" + link;
        return Services.ForUrl(link) == this && Regex.IsMatch(link, from) ? Regex.Replace(link, from, to) : null;
    }

    /// <summary>Whether the two are the same service, or want the same site.</summary>
    public bool Clashes(Service o) => Id == o.Id || Hosts.Concat(CookieDomains).Any(h => o.Hosts.Concat(o.CookieDomains).Any(x => Services.HostIs(h, x) || Services.HostIs(x, h)));

    /// <summary>Whether an address is on a site that is not this service's, such as an advertiser's.</summary>
    public bool LeadsAway(string? url) => Uri.TryCreate(url, UriKind.Absolute, out var to) && to.Scheme is "http" or "https"
        && !Hosts.Concat(CookieDomains).Any(h => Services.HostIs(to.Host, h));

    public static List<Service> FromFolders()
    {
        var all = new List<Service>();
        var own = Path.Combine(AppContext.BaseDirectory, "services");
        void Take(IEnumerable<string> dirs, bool imported)
        {
            foreach (var dir in dirs)
                try
                {
                    var s = Read(dir);
                    if (imported)
                    {
                        s.From = Path.GetFileName(Path.GetDirectoryName(Path.GetDirectoryName(dir)));
                        if (all.Find(s.Clashes) is { } o) throw new InvalidDataException(Say($"{o.Name} is already there"));
                    }
                    all.Add(s);
                }
                catch (Exception e) { Imports.Trouble[Path.GetFileName(dir)] = e is InvalidDataException ? e.Message : Say("It may be made for another version of Foyer."); Store.Log($"service {Path.GetFileName(dir)} left out: {e.Message}"); }
        }
        Take(Directory.Exists(own) ? Directory.GetDirectories(own) : [], false);
        Take(Imports.Folders("services"), true);
        return all;
    }
}

public static class Services
{
    public static Service[] All { get; private set; } = [];
    static readonly List<Service> Own = Service.FromFolders();

    /// <summary>Puts the services in services/ together with any that modules bring.</summary>
    public static void Load(IEnumerable<Service> fromModules) => All = [.. Own.Concat(fromModules).OrderBy(s => s.Order)];

    public static Service? Get(string? id) => All.FirstOrDefault(s => s.Id == id);

    public static bool HostIs(string host, string domain) =>
        host.Equals(domain, StringComparison.OrdinalIgnoreCase) ||
        host.EndsWith("." + domain, StringComparison.OrdinalIgnoreCase);

    /// <summary>Which service a URL belongs to. Plain Amazon shopping pages, for one, are not Prime Video.</summary>
    public static Service? ForUrl(string? url) => !Uri.TryCreate(url, UriKind.Absolute, out var u) ? null
        : All.FirstOrDefault(s => s.Hosts.Any(h => HostIs(u.Host, h)) && (s.Only == null || Regex.IsMatch(u.GetLeftPart(UriPartial.Path), s.Only)));

    public static bool IsWeb(string? url) =>
        Uri.TryCreate(url, UriKind.Absolute, out var u) && (u.Scheme is "http" or "https");

    public static string FixLink(string url)
    {
        foreach (var s in Own)
            foreach (var f in s.FixLinks)
                // An imported service may only change links into ones of its own.
                if (Regex.IsMatch(url, f[0]) && Regex.Replace(url, f[0], f[1]) is var to && (s.From == null || ForUrl(to) == s)) return to;
        return url;
    }
}
