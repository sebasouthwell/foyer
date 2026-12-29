using System.IO;
using System.Runtime.InteropServices;
namespace Foyer;

/// <summary>Gives the shortcuts that open this copy of Foyer the skin's icon and the logo's words. Others are never touched.</summary>
public static class Shortcuts
{
    [DllImport("shell32.dll")] static extern void SHChangeNotify(int what, uint flags, IntPtr a, IntPtr b);

    static string Done => Path.Combine(Store.DataDir, "look", "shortcuts.txt");

    /// <summary>Deletes the shortcuts on the desktop and in the Start menu that open this copy.</summary>
    public static void Remove()
    {
        try
        {
            dynamic shell = Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell")!)!;
            var places = Environment.GetEnvironmentVariable("FOYER_SHORTCUTS") is { } t ? [t]
                : new[] { Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory), Environment.GetFolderPath(Environment.SpecialFolder.Programs) };
            foreach (var file in places.Where(Directory.Exists).SelectMany(d => Directory.GetFiles(d, "*.lnk")))
                if (string.Equals((string)shell.CreateShortcut(file).TargetPath, Environment.ProcessPath, StringComparison.OrdinalIgnoreCase)) File.Delete(file);
        }
        catch (Exception e) { Store.Log("shortcuts: " + e.Message); }
    }

    /// <summary>Does nothing when it was done before, so a shortcut the user renames afterwards stays as they left it.</summary>
    public static void Dress(string? icon, string name)
    {
        try
        {
            var mark = $"{Environment.ProcessPath}|{icon}|{name}";
            var plain = icon == null && name == "Foyer";
            if (File.Exists(Done) ? File.ReadAllText(Done) == mark : plain) return;
            var me = Environment.ProcessPath!;
            string At(Environment.SpecialFolder f) => Environment.GetFolderPath(f);
            // Tests use a folder of their own.
            var places = Environment.GetEnvironmentVariable("FOYER_SHORTCUTS") is { } t ? [(t, true)]
                : new[] { (At(Environment.SpecialFolder.DesktopDirectory), true), (At(Environment.SpecialFolder.Programs), true),
                    (Path.Combine(At(Environment.SpecialFolder.ApplicationData), @"Microsoft\Internet Explorer\Quick Launch\User Pinned\TaskBar"), false) };
            name = string.Concat(name.Where(c => !Path.GetInvalidFileNameChars().Contains(c))).Trim(' ', '.');
            if (name == "") name = "Foyer";
            dynamic shell = Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell")!)!;
            var changed = false;
            foreach (var (dir, rename) in places.Where(p => Directory.Exists(p.Item1)))
                foreach (var file in Directory.GetFiles(dir, "*.lnk"))
                {
                    dynamic link = shell.CreateShortcut(file);
                    if (!string.Equals((string)link.TargetPath, me, StringComparison.OrdinalIgnoreCase)) continue;
                    var want = icon != null ? icon + ",0" : me + ",0";
                    if ((string)link.IconLocation != want && !((string)link.IconLocation == ",0" && icon == null)) { link.IconLocation = want; link.Save(); changed = true; }
                    var to = Path.Combine(dir, name + ".lnk");
                    // Pinned ones keep their name, since Windows finds them by it.
                    if (rename && !string.Equals(to, file, StringComparison.OrdinalIgnoreCase) && !File.Exists(to)) { File.Move(file, to); changed = true; }
                }
            Directory.CreateDirectory(Path.GetDirectoryName(Done)!);
            File.WriteAllText(Done, mark);
            if (changed) SHChangeNotify(0x08000000, 0, IntPtr.Zero, IntPtr.Zero);
        }
        catch (Exception e) { Store.Log("shortcuts: " + e.Message); }
    }
}
