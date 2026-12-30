using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;
using System.Windows.Threading;
namespace Foyer;

/// <summary>The pairing code, shown above everything including a full-screen film, until it is used or runs out.</summary>
public class CodeWindow : Window
{
    static Brush B(string colour) => (Brush)new BrushConverter().ConvertFromString(Skins.Now.Colours[colour])!;

    public CodeWindow(string code, string name, DateTime ends, Rect over, Action refuse)
    {
        WindowStyle = WindowStyle.None; AllowsTransparency = true; Background = Brushes.Transparent;
        Topmost = true; ShowActivated = false; ShowInTaskbar = false; ResizeMode = ResizeMode.NoResize;
        SizeToContent = SizeToContent.WidthAndHeight; Title = Say("Foyer pairing code");
        var left = new TextBlock { Foreground = B("mist"), FontSize = 15, VerticalAlignment = VerticalAlignment.Center };
        var bar = new ProgressBar { Height = 4, Maximum = RemoteServer.Seconds, Foreground = B("bulb"), Background = B("velvet"), BorderThickness = new(0), Margin = new(0, 14, 0, 14) };
        var no = new Button { Content = Say("Refuse"), Padding = new(16, 7, 16, 7), Background = B("velvet"), Foreground = B("paper"), BorderThickness = new(0), FontSize = 15, Cursor = System.Windows.Input.Cursors.Hand };
        no.Click += (_, _) => { refuse(); Close(); };
        var foot = new DockPanel();
        DockPanel.SetDock(no, Dock.Right);
        foot.Children.Add(no); foot.Children.Add(left);
        Content = new Border
        {
            Background = B("night"), BorderBrush = B("seam"), BorderThickness = new(1), CornerRadius = new(16), Padding = new(30, 24, 30, 22),
            Child = new StackPanel
            {
                Width = 400,
                Children =
                {
                    new TextBlock { Text = Say($"{name} wants to control Foyer"), Foreground = B("paper"), FontSize = 18, FontWeight = FontWeights.SemiBold, TextWrapping = TextWrapping.Wrap },
                    new TextBlock { Text = Say("Type this code on that device to allow it"), Foreground = B("mist"), FontSize = 15, Margin = new(0, 3, 0, 8) },
                    new TextBlock { Text = code[..3] + "\u2009 " + code[3..], Foreground = B("bulb"), FontSize = 68, FontWeight = FontWeights.Bold },
                    bar, foot,
                }
            }
        };
        var t = new DispatcherTimer { Interval = TimeSpan.FromMilliseconds(250) };
        void Tick()
        {
            var s = (ends - DateTime.UtcNow).TotalSeconds;
            if (s <= 0) { Close(); return; }
            left.Text = Many((int)Math.Ceiling(s), Say("Expires in {0} second"), Say("Expires in {0} seconds"));
            bar.Value = s;
        }
        t.Tick += (_, _) => Tick();
        Closed += (_, _) => t.Stop();
        Loaded += (_, _) => { Left = over.Left + (over.Width - ActualWidth) / 2; Top = over.Top + 40; };
        Tick();
        t.Start();
    }
}
