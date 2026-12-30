using System.Windows;
using System.Windows.Controls;
using System.Windows.Controls.Primitives;
using System.Windows.Input;
using System.Windows.Media;
using System.Windows.Threading;
namespace Foyer;

/// <summary>What the bell has to say, under it and above whatever is on screen: a service's page would cover anything the shell drew there.</summary>
public sealed class NewsPopup : Popup
{
    static Brush B(string colour) => (Brush)new BrushConverter().ConvertFromString(Skins.Now.Colours[colour])!;
    const double Wide = 320;

    /// <param name="right">Where its right edge goes, and <paramref name="top"/> its top, within <paramref name="on"/>.</param>
    public NewsPopup(UIElement on, double right, double top, string title, string text, Action follow)
    {
        PlacementTarget = on; Placement = PlacementMode.Relative; AllowsTransparency = true; StaysOpen = true;
        PopupAnimation = SystemParameters.MenuAnimation ? PopupAnimation.Fade : PopupAnimation.None;
        HorizontalOffset = right - Wide; VerticalOffset = top;
        var words = new StackPanel { Children =
        {
            new TextBlock { Text = title, Foreground = B("paper"), FontSize = 16, FontWeight = FontWeights.SemiBold, TextWrapping = TextWrapping.Wrap },
            new TextBlock { Text = text, Foreground = B("mist"), FontSize = 14, TextWrapping = TextWrapping.Wrap, Margin = new(0, 4, 0, 0) },
        } };
        var face = new FrameworkElementFactory(typeof(Border), "face");
        face.SetValue(Border.CornerRadiusProperty, new CornerRadius(14)); face.SetValue(Border.PaddingProperty, new Thickness(18, 14, 18, 15)); face.SetValue(Border.BorderThicknessProperty, new Thickness(1));
        face.SetValue(Border.BackgroundProperty, B("wall")); face.SetValue(Border.BorderBrushProperty, B("seam"));
        face.AppendChild(new FrameworkElementFactory(typeof(ContentPresenter)));
        var look = new ControlTemplate(typeof(Button)) { VisualTree = face };
        look.Triggers.Add(new Trigger { Property = UIElement.IsMouseOverProperty, Value = true, Setters = { new Setter(Border.BackgroundProperty, B("velvet"), "face") } });
        var all = new Button { Width = Wide, Content = words, Template = look, Cursor = Cursors.Hand };
        System.Windows.Automation.AutomationProperties.SetName(all, title + ". " + text);
        all.Click += (_, _) => { IsOpen = false; follow(); };
        Child = all;
        // Goes by itself, but not while someone is pointing at it.
        var t = new DispatcherTimer { Interval = TimeSpan.FromSeconds(10) };
        t.Tick += (_, _) => { if (!all.IsMouseOver) IsOpen = false; };
        Opened += (_, _) => t.Start(); Closed += (_, _) => t.Stop();
    }
}
