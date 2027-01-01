using System.IO;
using System.Text.Json.Serialization;
using System.Text.RegularExpressions;
namespace Foyer;

/// <summary>
/// How a skin looks: the "skin" part of its foyer.json. It is data only. There are no scripts and no style sheets in it, so
/// one made by a stranger can change how Foyer looks and nothing else. See docs/app-standard.md.
/// </summary>
[JsonUnmappedMemberHandling(JsonUnmappedMemberHandling.Disallow)]
public class Skin
{
    /// <summary>The seven colours that all of Foyer is drawn with, on the PC and the phone.</summary>
    public Dictionary<string, string> Colours { get; set; } = [];
    /// <summary>The words of the logo, until the user writes their own.</summary>
    public string? Text { get; set; }
    public string Lettering { get; set; } = "plain";
    public string? Font { get; set; } // a file beside foyer.json, for the logo and the headings
    public bool Capitals { get; set; }
    public double Spacing { get; set; } // between letters of the logo, in ems
    public string? Logo { get; set; } // a picture instead of words
    public string? Icon { get; set; } // a square PNG, for the window, the shortcuts and the phone's home screen
    public double Dim { get; set; } // 0 to 0.6: how far posters sink into the dark until they are pointed at
    public Effect[] Effects { get; set; } = [];
    /// <summary>Kinds of title that look like old bound volumes: film, tv, or a kind that a module brings.</summary>
    public string[] Antique { get; set; } = [];
    /// <summary>Kinds of title whose covers hang frozen under a sigil, until they are pointed at.</summary>
    public string[] Held { get; set; } = [];
    /// <summary>Kinds of title that hang like paintings, each in a frame of its own.</summary>
    public string[] Framed { get; set; } = [];
    /// <summary>What changes while a title of that genre is being looked at.</summary>
    public Dictionary<string, Mood> Genres { get; set; } = [];

    [JsonUnmappedMemberHandling(JsonUnmappedMemberHandling.Disallow)]
    public class Mood { public string Colour { get; set; } = ""; public string? Effect { get; set; } }
    public static readonly string[] GenreNames = ["horror", "science-fiction", "fantasy", "crime", "thriller", "romance", "history", "documentary", "family", "comedy", "action", "drama"];

    [JsonUnmappedMemberHandling(JsonUnmappedMemberHandling.Disallow)]
    public class Effect
    {
        public string Kind { get; set; } = "";
        public string? Colour { get; set; }
        public double Amount { get; set; } = .5;
        public double Speed { get; set; } = .5;
    }

    public static readonly string[] ColourNames = ["night", "wall", "velvet", "seam", "paper", "mist", "bulb"];
    public static readonly string[] Letterings = ["plain", "iron", "neon", "marquee", "broadcast"];
    public static readonly string[] EffectKinds = ["mist", "embers", "dust", "rain", "snow", "lightning", "sigils", "glitch", "shatter"];
    static readonly string[] Pictures = [".png", ".jpg", ".webp"], Fonts = [".woff2", ".ttf"];
    /// <summary>The files a skin may have beside its foyer.json.</summary>
    public static bool Allowed(string file) => Regex.IsMatch(file, "^[a-z0-9][a-z0-9-]{0,40}\\.[a-z0-9]+$") && (Pictures.Contains(Path.GetExtension(file)) || Fonts.Contains(Path.GetExtension(file)) || file == "font-licence.txt");

    /// <summary>What is wrong with it, or null.</summary>
    public string? Problem(string dir)
    {
        if (ColourNames.FirstOrDefault(n => !Colours.ContainsKey(n)) is { } missing) return $"\"colours\" needs \"{missing}\"";
        if (Colours.FirstOrDefault(c => !ColourNames.Contains(c.Key) || !Palette.IsColour(c.Value)) is { Key: { } odd }) return $"the colour \"{odd}\" must be one of {string.Join(", ", ColourNames)}, written like #1a2b3c";
        foreach (var (n, least) in new[] { ("paper", 7.0), ("mist", 4.5), ("bulb", 4.5) })
            if (Palette.Contrast(Colours[n], Colours["night"]) < least) return $"\"{n}\" is too hard to read on \"night\": the contrast must be at least {least}";
        if (Palette.Contrast(Colours["paper"], Colours["velvet"]) < 4.5) return "\"paper\" is too hard to read on \"velvet\"";
        if (!Letterings.Contains(Lettering)) return $"\"lettering\" must be one of {string.Join(", ", Letterings)}";
        if (Text is { Length: > Look.MaxText }) return $"\"text\" may have {Look.MaxText} characters at most";
        if (Spacing is < -.1 or > .6) return "\"spacing\" must be from -0.1 to 0.6";
        if (Dim is < 0 or > .6) return "\"dim\" must be from 0 to 0.6";
        foreach (var (what, file, kinds) in new[] { ("font", Font, Fonts), ("logo", Logo, Pictures), ("icon", Icon, new[] { ".png" }) })
            if (file != null && (!Allowed(file) || !kinds.Contains(Path.GetExtension(file)) || !File.Exists(Path.Combine(dir, file)))) return $"\"{what}\" must name a {string.Join(" or ", kinds)} file in the same folder";
        foreach (var e in Effects)
        {
            if (!EffectKinds.Contains(e.Kind)) return $"the effect \"{e.Kind}\" is not one of {string.Join(", ", EffectKinds)}";
            if (e.Colour != null && !Palette.IsColour(e.Colour)) return $"the colour of the effect {e.Kind} must be written like #1a2b3c";
            if (e.Amount is < 0 or > 1 || e.Speed is < 0 or > 1) return $"\"amount\" and \"speed\" of the effect {e.Kind} must be from 0 to 1";
        }
        foreach (var (what, kinds) in new[] { ("antique", Antique), ("held", Held), ("framed", Framed) })
            if (kinds.Length > 5 || kinds.Any(a => !Regex.IsMatch(a, "^[a-z]{1,20}$"))) return $"\"{what}\" must be up to five kinds of title, in small letters";
        foreach (var (g, m) in Genres)
        {
            if (!GenreNames.Contains(g)) return $"the genre \"{g}\" is not one of {string.Join(", ", GenreNames)}";
            if (!Palette.IsColour(m.Colour) || Palette.Contrast(m.Colour, Colours["night"]) < 4.5) return $"the colour of the genre {g} must be written like #1a2b3c, and be easy to read on \"night\"";
            if (m.Effect != null && !EffectKinds.Contains(m.Effect)) return $"the effect of the genre {g} is not one of {string.Join(", ", EffectKinds)}";
        }
        return Effects.Length > 6 ? "it has more than six effects" : null;
    }
}

/// <summary>What the user chose, in Settings > Look. Empty values leave it to the skin.</summary>
public class Look
{
    public const int MaxText = 24;
    public string Skin { get; set; } = "";
    public string Text { get; set; } = "";
    public string Lettering { get; set; } = "";
    public string Night { get; set; } = "";
    public string Bulb { get; set; } = "";
    public string Effect { get; set; } = ""; // one kind of effect instead of the skin's
    public bool Effects { get; set; } = true;
    public bool Shortcut { get; set; } = true;

    /// <summary>Only sensible values, whatever was sent.</summary>
    public Look Clean() => new()
    {
        Skin = Regex.IsMatch(Skin ?? "", "^[a-z0-9-]{0,41}$") ? Skin! : "", Text = new string([.. (Text ?? "").Where(c => !char.IsControl(c)).Take(MaxText)]).Trim(),
        Lettering = Foyer.Skin.Letterings.Contains(Lettering) ? Lettering : "", Effect = Foyer.Skin.EffectKinds.Contains(Effect) ? Effect : "",
        Night = Palette.IsColour(Night) ? Night : "", Bulb = Palette.IsColour(Bulb) ? Bulb : "", Effects = Effects, Shortcut = Shortcut,
    };
}

/// <summary>Works with colours written like #1a2b3c.</summary>
public static class Palette
{
    public static bool IsColour(string? c) => c != null && Regex.IsMatch(c, "^#[0-9a-fA-F]{6}$");
    static double[] Rgb(string c) => [Convert.ToInt32(c[1..3], 16), Convert.ToInt32(c[3..5], 16), Convert.ToInt32(c[5..7], 16)];
    public static string Mix(string a, string b, double of) { var (x, y) = (Rgb(a), Rgb(b)); return "#" + string.Concat(x.Zip(y, (p, q) => ((int)Math.Round(p + (q - p) * of)).ToString("x2"))); }
    static double Light(string c) => Rgb(c).Select(v => v / 255).Select(v => v <= .04045 ? v / 12.92 : Math.Pow((v + .055) / 1.055, 2.4)).Zip([.2126, .7152, .0722], (v, w) => v * w).Sum();
    public static double Contrast(string a, string b) { var (x, y) = (Light(a), Light(b)); return (Math.Max(x, y) + .05) / (Math.Min(x, y) + .05); }

    /// <summary>A whole set from the user's own background or accent. Either is moved as far as it must be for text to stay readable.</summary>
    public static Dictionary<string, string> From(Dictionary<string, string> skin, string night, string bulb)
    {
        if (night == "" && bulb == "") return skin;
        var n = night == "" ? skin["night"] : night; var b = bulb == "" ? skin["bulb"] : bulb;
        while (Contrast("#ffffff", n) < 14) n = Mix(n, "#000000", .12);
        while (Contrast(b, n) < 5) b = Mix(b, "#ffffff", .12);
        var paper = Mix("#ffffff", b, .05);
        return new() { ["night"] = n, ["wall"] = Mix(Mix(n, "#ffffff", .05), b, .05), ["velvet"] = Mix(Mix(n, "#ffffff", .08), b, .14), ["seam"] = Mix(Mix(n, "#ffffff", .12), b, .24), ["paper"] = paper, ["mist"] = Mix(paper, n, .34), ["bulb"] = b };
    }
}
