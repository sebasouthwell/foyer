using System.IO;
using System.Text.Json;
using System.Windows.Media;
using System.Windows.Media.Imaging;
namespace Foyer;

/// <summary>The skins there are, the one in use, and the files and icons it brings.</summary>
public static class Skins
{
    /// <summary>What the screens need to dress themselves: ui/skin.js, on the PC and the phone.</summary>
    public record Dress(string Id, string Text, string Lettering, bool Capitals, double Spacing, string? Font, string? Logo, double Dim, Dictionary<string, string> Colours, Skin.Effect[] Effects, string[] Antique, string[] Held, string[] Framed, Dictionary<string, Skin.Mood> Genres);

    static readonly Skin Plain = new()
    {
        Colours = new() { ["night"] = "#0c2226", ["wall"] = "#12333a", ["velvet"] = "#1d4a52", ["seam"] = "#2c5f68", ["paper"] = "#eef4ee", ["mist"] = "#a5c2c0", ["bulb"] = "#ffc65c" },
    };
    static readonly string Own = Path.Combine(AppContext.BaseDirectory, "skins");

    /// <summary>Foyer's own and imported ones. Read afresh each time, so a new one can be used at once.</summary>
    public static List<(Manifest It, string Dir)> All()
    {
        var all = new List<(Manifest It, string Dir)>();
        foreach (var dir in (Directory.Exists(Own) ? Directory.GetDirectories(Own) : []).Concat(Imports.Folders("skins")))
            try { var m = Manifest.Read(dir); if (all.All(x => x.It.Id != m.Id)) all.Add((m, dir)); }
            catch (Exception e) { Imports.Trouble[Path.GetFileName(dir)] = e is InvalidDataException ? e.Message : Say("It may be made for another version of Foyer."); Store.Log($"skin {Path.GetFileName(dir)} left out: {e.Message}"); }
        return [.. all.OrderBy(x => x.It.Name)];
    }

    public static Dress Now { get; private set; } = null!;
    static string? _dir;
    static string? _icon;
    public static string Name => Now.Text;

    public static void Use(Look look)
    {
        var (it, dir) = look.Skin == "" ? default : All().Find(x => x.It.Id == look.Skin);
        var s = it?.Skin ?? Plain;
        (_dir, _icon) = (it == null ? null : dir, s.Icon);
        var colours = Palette.From(s.Colours, look.Night, look.Bulb);
        Skin.Effect[] effects = !look.Effects ? [] : look.Effect == "" ? s.Effects : s.Effects.Where(e => e.Kind == look.Effect).Take(1).ToArray() is { Length: 1 } own ? own : [new() { Kind = look.Effect, Amount = .6 }];
        // An effect in the skin's own colour follows when the user picks another accent.
        if (look.Bulb != "") effects = [.. effects.Select(e => new Skin.Effect { Kind = e.Kind, Amount = e.Amount, Speed = e.Speed, Colour = colours["bulb"] })];
        Now = new(it?.Id ?? "", look.Text != "" ? look.Text : s.Text ?? "Foyer", look.Lettering != "" ? look.Lettering : s.Lettering, s.Capitals, s.Spacing, s.Font, look.Text != "" ? null : s.Logo, s.Dim, colours, effects, s.Antique, s.Held, s.Framed,
            // An accent the user chose stays, whatever the genre.
            look.Bulb != "" ? [] : look.Effects && look.Effect == "" ? s.Genres : s.Genres.ToDictionary(g => g.Key, g => new Skin.Mood { Colour = g.Value.Colour }));
        // Drawn here, on the window's thread, and not when a phone asks.
        _phone = new() { ["/icon.png"] = Icon(180), ["/app-180.png"] = Icon(180), ["/app-512.png"] = Icon(512), ["/app-mask.png"] = Icon(512, .1) };
    }

    /// <summary>What Settings and the phone list.</summary>
    public static object[] List() => [.. All().Select(x => new { x.It.Id, x.It.Name, x.It.Description, x.It.Author, night = x.It.Skin!.Colours["night"], velvet = x.It.Skin.Colours["velvet"], bulb = x.It.Skin.Colours["bulb"], paper = x.It.Skin.Colours["paper"] })];

    /// <summary>A file of the skin in use. The name is looked up in what a skin may have, and never used as a path.</summary>
    public static (string Type, byte[] Bytes)? File(string id, string file)
    {
        if (_dir is not { } dir || id != Now.Id || !Skin.Allowed(file) || !System.IO.File.Exists(Path.Combine(dir, file))) return null;
        return (Path.GetExtension(file) switch { ".png" => "image/png", ".jpg" => "image/jpeg", ".webp" => "image/webp", ".woff2" => "font/woff2", ".ttf" => "font/ttf", _ => "text/plain" }, System.IO.File.ReadAllBytes(Path.Combine(dir, file)));
    }

    /// <summary>The skin's icon at a size, or null when it has none. room is the part left free around it, for Android's round masks.</summary>
    public static byte[]? Icon(int size, double room = 0)
    {
        if (_dir is not { } dir || _icon is not { } name) return null;
        try
        {
            var pic = new BitmapImage();
            pic.BeginInit(); pic.CacheOption = BitmapCacheOption.OnLoad; pic.StreamSource = new MemoryStream(System.IO.File.ReadAllBytes(Path.Combine(dir, name))); pic.EndInit(); pic.Freeze();
            var v = new DrawingVisual();
            RenderOptions.SetBitmapScalingMode(v, BitmapScalingMode.HighQuality);
            using (var d = v.RenderOpen())
            {
                if (room > 0) d.DrawRectangle(new SolidColorBrush((Color)ColorConverter.ConvertFromString(Now.Colours["night"])), null, new(0, 0, size, size));
                d.DrawImage(pic, new(size * room, size * room, size * (1 - 2 * room), size * (1 - 2 * room)));
            }
            var b = new RenderTargetBitmap(size, size, 96, 96, PixelFormats.Pbgra32); b.Render(v);
            var png = new PngBitmapEncoder(); png.Frames.Add(BitmapFrame.Create(b));
            using var m = new MemoryStream(); png.Save(m);
            return m.ToArray();
        }
        catch (Exception e) { Store.Log("skin icon: " + e.Message); return null; }
    }

    /// <summary>The icon as a Windows .ico file in the data folder, or null for Foyer's own.</summary>
    public static string? IconFile()
    {
        int[] sizes = [16, 24, 32, 48, 64, 128, 256];
        var pics = sizes.Select(s => Icon(s)).ToArray();
        if (pics.Any(p => p == null)) return null;
        using var m = new MemoryStream(); using var w = new BinaryWriter(m);
        w.Write((short)0); w.Write((short)1); w.Write((short)sizes.Length);
        var at = 6 + 16 * sizes.Length;
        for (var i = 0; i < sizes.Length; i++)
        {
            w.Write((byte)(sizes[i] % 256)); w.Write((byte)(sizes[i] % 256)); w.Write((short)0); w.Write((short)1); w.Write((short)32); w.Write(pics[i]!.Length); w.Write(at);
            at += pics[i]!.Length;
        }
        foreach (var p in pics) w.Write(p!);
        // Windows remembers icons by file name, so another picture needs another name.
        var bytes = m.ToArray();
        var file = Path.Combine(Store.DataDir, "look", $"{Now.Id}-{Convert.ToHexString(System.Security.Cryptography.SHA256.HashData(bytes))[..8].ToLowerInvariant()}.ico");
        if (!System.IO.File.Exists(file)) { Directory.CreateDirectory(Path.GetDirectoryName(file)!); System.IO.File.WriteAllBytes(file, bytes); }
        return file;
    }

    static Dictionary<string, byte[]?> _phone = [];
    /// <summary>The skin's icon in place of one of the phone page's, or null to use Foyer's.</summary>
    public static byte[]? PhoneIcon(string path) => _phone.GetValueOrDefault(path);

    /// <summary>What the phone keeps on its home screen.</summary>
    public static string PhoneManifest() => JsonSerializer.Serialize(new
    {
        id = "/", name = Name, short_name = Name, description = Say("Controls Foyer on the PC"), start_url = "/", scope = "/", display = "standalone", orientation = "portrait",
        background_color = Now.Colours["night"], theme_color = Now.Colours["night"],
        icons = new object[] { new { src = "/app-180.png", sizes = "180x180", type = "image/png" }, new { src = "/app-512.png", sizes = "512x512", type = "image/png" }, new { src = "/app-mask.png", sizes = "512x512", type = "image/png", purpose = "maskable" } },
    });
}
