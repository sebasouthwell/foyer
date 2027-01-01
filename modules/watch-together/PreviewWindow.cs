using System.Runtime.InteropServices;
using System.Windows;
using System.Windows.Interop;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.Wpf;
namespace Foyer;

/// <summary>A panel over Foyer that shows a video just picked, to look through before anything is done with it. The page itself is PartyFiles.Look.</summary>
public sealed class PreviewWindow : Window
{
    [DllImport("dwmapi.dll")] static extern int DwmSetWindowAttribute(IntPtr h, int what, ref int value, int size);
    public string Answer { get; private set; } = "no";

    public PreviewWindow(Window over, CoreWebView2Environment browser, string page, string title)
    {
        Owner = over; Title = title; WindowStyle = WindowStyle.None; ResizeMode = ResizeMode.NoResize; ShowInTaskbar = false; WindowStartupLocation = WindowStartupLocation.CenterOwner;
        Width = Math.Clamp(over.ActualWidth * .7, 560, 1100); Height = Math.Clamp(over.ActualHeight * .82, 460, 860); Background = System.Windows.Media.Brushes.Black;
        var web = new WebView2 { DefaultBackgroundColor = System.Drawing.Color.Black }; Content = web;
        SourceInitialized += (_, _) => { var round = 2; DwmSetWindowAttribute(new WindowInteropHelper(this).Handle, 33, ref round, 4); };
        Loaded += async (_, _) =>
        {
            try
            {
                await web.EnsureCoreWebView2Async(browser); var c = web.CoreWebView2;
                c.Settings.AreDefaultContextMenusEnabled = false; c.Settings.AreDevToolsEnabled = false; c.Settings.IsStatusBarEnabled = false; c.Settings.AreHostObjectsAllowed = false;
                c.NavigationStarting += (_, e) => e.Cancel = e.Uri != page; c.NewWindowRequested += (_, e) => e.Handled = true;
                c.WebMessageReceived += (_, e) => { if (e.Source == page && e.TryGetWebMessageAsString() is "play" or "list" or "other" or "no") { Answer = e.TryGetWebMessageAsString(); Close(); } };
                c.Navigate(page); web.Focus();
            }
            catch (Exception e) { Store.Log("preview: " + e.Message); Close(); }
        };
        Closed += (_, _) => web.Dispose();
    }
}
