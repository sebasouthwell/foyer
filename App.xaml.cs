using System.Windows;
namespace Foyer;

public partial class App : Application
{
    Mutex? _mutex;
    EventWaitHandle? _wake;

    protected override void OnStartup(StartupEventArgs e)
    {
        base.OnStartup(e);
        // Foyer.exe --check <folder> <report file>: whether the apps in it follow the standard. Used by tools/pack-module.ps1.
        if (e.Args is ["--check", var root, var report])
        {
            var wrong = Manifest.Check(System.IO.Path.GetFullPath(root));
            System.IO.File.WriteAllLines(report, wrong);
            Shutdown(wrong.Count == 0 ? 0 : 1);
            return;
        }
        // For the uninstaller, since a skin may have given them other names.
        if (e.Args is ["--remove-shortcuts"]) { Shortcuts.Remove(); Link.Register(false); Shutdown(); return; }
        // Windows opens a foyer:// link this way. Whatever else came with it is not looked at.
        var link = e.Args is ["--link", var asked, ..] ? asked : null;
        // One window per data folder: a second launch brings the first one forward.
        var id = Convert.ToHexString(System.Security.Cryptography.SHA256.HashData(
            System.Text.Encoding.UTF8.GetBytes(Store.DataDir.ToLowerInvariant())))[..16];
        _wake = new EventWaitHandle(false, EventResetMode.AutoReset, "Foyer-wake-" + id);
        _mutex = new Mutex(true, "Foyer-" + id, out var first);
        if (!first) { if (link != null) Link.Leave(link); _wake.Set(); Shutdown(); return; }

        DispatcherUnhandledException += (_, x) => { Store.Log(x.Exception.ToString()); x.Handled = true; };
        Extras.Along();
        var w = new MainWindow();
        MainWindow = w;
        w.Show();
        Link.Take(); // one left by a Foyer that closed just then
        if (link != null) _ = w.OpenLink(link);
        new Thread(() => { while (true) { _wake.WaitOne(); Dispatcher.BeginInvoke(() => { w.BringForward(); if (Link.Take() is { } l) _ = w.OpenLink(l); }); } })
        { IsBackground = true }.Start();
    }
}
