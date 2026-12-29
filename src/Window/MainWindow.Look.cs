using System.Windows.Media;
using System.Windows.Media.Imaging;
namespace Foyer;

// Wearing a skin: the window's own colours, title and icon, and the shortcuts. The screens do the rest (ui/skin.js).
public partial class MainWindow
{
    void DressUp(bool shortcuts = true)
    {
        var look = _store.Settings.Look;
        Skins.Use(look);
        var night = (Color)ColorConverter.ConvertFromString(Skins.Now.Colours["night"]);
        Background = Root.Background = new SolidColorBrush(night);
        _shell.DefaultBackgroundColor = System.Drawing.Color.FromArgb(night.R, night.G, night.B);
        Title = Skins.Name;
        string? icon = null;
        try { icon = Skins.IconFile(); } catch (Exception e) { Store.Log("skin icon: " + e.Message); }
        Icon = BitmapFrame.Create(icon == null ? new Uri("pack://application:,,,/foyer.ico") : new Uri(icon), BitmapCreateOptions.None, BitmapCacheOption.OnLoad);
        if (shortcuts) Shortcuts.Dress(look.Shortcut ? icon : null, look.Shortcut ? Skins.Name : "Foyer");
    }

    protected override void OnSourceInitialized(EventArgs e)
    {
        base.OnSourceInitialized(e);
        StartControllers();
        _ = WatchForUpdates();
        Taskbar.Identify(new System.Windows.Interop.WindowInteropHelper(this).Handle);
    }
}
