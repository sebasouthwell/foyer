using System.IO;
using System.Text.Json.Nodes;
using Microsoft.Web.WebView2.Core;
namespace Foyer;

/// <summary>Loads the user's own RemFluent build as a browser extension, straight from its folder.</summary>
public class RemFluent : ExtensionModule
{
    public override string Switch => "remFluent";
    public override string Short => "Rf";
    public override string Note => Later("Uses your RemFluent credits");
    public override string[] On => ["netflix", "prime", "disney"];
    public override double PanelWidth => 380;
    public override string? PanelScript => PanelShim;
    // Off until a folder is chosen: it is a build of the user's own, so there is no usual place for it.
    protected override bool Mine(CoreWebView2BrowserExtension x) => x.Name.Contains("RemFluent");
    protected override Task<(string?, string?)> Find()
    {
        var dir = Host.Settings.Text("remFluentPath").Trim().Trim('"');
        return Task.FromResult<(string?, string?)>(dir == "" ? (null, Later("Choose the extension's folder first"))
            : File.Exists(Path.Combine(dir, "manifest.json")) ? (dir, null) : (null, Later("No extension found in that folder")));
    }
    public override string PanelPage(string site) => "popup.html#" + Uri.EscapeDataString(site);
}
