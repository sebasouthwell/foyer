using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;
using System.Windows.Threading;
namespace Foyer;

/// <summary>The pairing code, shown above everything including a full-screen film, until it is used or runs out.</summary>
public class CodeWindow : Window
{
    static Brush B(string c) => (Brush)new BrushConverter().ConvertFromString(c)!;

    public CodeWindow(string code, string name, DateTime ends, Rect over, Action refuse)
    {
        WindowStyle = WindowStyle.None; AllowsTransparency = true; Background = Brushes.Transparent;
        Topmost = true; ShowActivated = false; ShowInTaskbar = false; ResizeMode = ResizeMode.NoResize;
        SizeToContent = SizeToContent.WidthAndHeight; Title = "Foyer pairing code";
        var left = new TextBlock { Foreground = B("#A5C2C0"), FontSize = 15, VerticalAlignment = VerticalAlignment.Center };
        var bar = new ProgressBar { Height = 4, Maximum = RemoteServer.Seconds, Foreground = B("#FFC65C"), Background = B("#1D4A52"), BorderThickness = new(0), Margin = new(0, 14, 0, 14) };
        var no = new Button { Content = "Refuse", Padding = new(16, 7, 16, 7), Background = B("#1D4A52"), Foreground = B("#EEF4EE"), BorderThickness = new(0), FontSize = 15, Cursor = System.Windows.Input.Cursors.Hand };
        no.Click += (_, _) => { refuse(); Close(); };
        var foot = new DockPanel();
        DockPanel.SetDock(no, Dock.Right);
        foot.Children.Add(no); foot.Children.Add(left);
        Content = new Border
        {
            Background = B("#0C2226"), BorderBrush = B("#2C5F68"), BorderThickness = new(1), CornerRadius = new(16), Padding = new(30, 24, 30, 22),
            Child = new StackPanel
            {
                Width = 400,
                Children =
                {
                    new TextBlock { Text = $"{name} wants to control Foyer", Foreground = B("#EEF4EE"), FontSize = 18, FontWeight = FontWeights.SemiBold, TextWrapping = TextWrapping.Wrap },
                    new TextBlock { Text = "Type this code on that device to allow it", Foreground = B("#A5C2C0"), FontSize = 15, Margin = new(0, 3, 0, 8) },
                    new TextBlock { Text = code[..3] + "\u2009 " + code[3..], Foreground = B("#FFC65C"), FontSize = 68, FontWeight = FontWeights.Bold },
                    bar, foot,
                }
            }
        };
        var t = new DispatcherTimer { Interval = TimeSpan.FromMilliseconds(250) };
        void Tick()
        {
            var s = (ends - DateTime.UtcNow).TotalSeconds;
            if (s <= 0) { Close(); return; }
            left.Text = $"Expires in {Math.Ceiling(s)} seconds";
            bar.Value = s;
        }
        t.Tick += (_, _) => Tick();
        Closed += (_, _) => t.Stop();
        Loaded += (_, _) => { Left = over.Left + (over.Width - ActualWidth) / 2; Top = over.Top + 40; };
        Tick();
        t.Start();
    }
}
