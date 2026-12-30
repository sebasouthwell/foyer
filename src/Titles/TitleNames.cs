using System.Text.RegularExpressions;
namespace Foyer;

/// <summary>Whether two names mean the same film or show. A wrong match opens or records the wrong title, so in doubt there is none. Tested in tests/TitleTests.cs.</summary>
public static class TitleNames
{
    /// <summary>The same letters and digits, whatever the capitals, spaces and punctuation.</summary>
    public static bool Same(string a, string b)
    {
        static string N(string s) => new(s.ToLowerInvariant().Where(char.IsLetterOrDigit).ToArray());
        return N(a).Length > 0 && N(a) == N(b);
    }

    /// <summary>Without the studio, year or country that a service adds to a name.</summary>
    public static string Bare(string s) => Regex.Replace(s, @"^(Marvel Studios['’]|Disney['’]s) |\s*\((19|20)\d\d\)$|\s*\(?U\.?[SK]\.?\)?$", "").Trim();

    /// <summary>A page's title without the name of the site and words such as "Watch".</summary>
    public static string Clean(string t)
    {
        t = Regex.Replace(t, $@"\s*[|–—-]\s*({string.Join('|', Services.All.Where(s => s.Module == null).SelectMany(s => s.PageNames.Prepend(Regex.Escape(s.Name))))}|Watch on .*)(\s.*)?$", "", RegexOptions.IgnoreCase);
        t = Regex.Replace(t, @"^(Watch|Prime Video:|Amazon\.co\.uk:)\s+", "", RegexOptions.IgnoreCase);
        t = Regex.Replace(t, @"\s+(online|Season \d+.*|- Season \d+.*|- Watch .*)$", "", RegexOptions.IgnoreCase);
        return t.Trim();
    }

    /// <summary>The title a service means by a name in one of its rows, out of those the catalogue found for it there. Null when it cannot be told.</summary>
    public static Item? Pick(IReadOnlyList<Item> there, string name)
    {
        var same = there.Where(i => Same(i.Title, name)).ToList();
        if (same.Count == 0)
        {
            // Nearly the same: a year or studio in the name, or a subtitle only the catalogue has. "Ghosts US" could
            // be either Ghosts, so without a year it has to be the only one.
            same = there.Where(i => Same(Bare(i.Title), Bare(name))).ToList();
            if (same.Count == 0) same = there.Where(i => i.Title.StartsWith(name + ":", StringComparison.OrdinalIgnoreCase)).ToList();
            if (same.Count > 1 && !Regex.IsMatch(name, @"\((19|20)\d\d\)$")) return null;
        }
        var year = Regex.Match(name, @"\(((19|20)\d\d)\)$");
        return (year.Success ? same.Find(i => i.Year == int.Parse(year.Groups[1].Value)) : null) ?? same.FirstOrDefault();
    }
}
