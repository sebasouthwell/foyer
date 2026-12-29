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
        if (e.Args is ["--remove-shortcuts"]) { Shortcuts.Remove(); Shutdown(); return; }
        // One window per data folder: a second launch brings the first one forward.
        var id = Convert.ToHexString(System.Security.Cryptography.SHA256.HashData(
            System.Text.Encoding.UTF8.GetBytes(Store.DataDir.ToLowerInvariant())))[..16];
        _wake = new EventWaitHandle(false, EventResetMode.AutoReset, "Foyer-wake-" + id);
        _mutex = new Mutex(true, "Foyer-" + id, out var first);
        if (!first) { _wake.Set(); Shutdown(); return; }

        DispatcherUnhandledException += (_, x) => { Store.Log(x.Exception.ToString()); x.Handled = true; };
        var w = new MainWindow();
        MainWindow = w;
        w.Show();
        new Thread(() => { while (true) { _wake.WaitOne(); Dispatcher.BeginInvoke(w.BringForward); } })
        { IsBackground = true }.Start();
    }
}
