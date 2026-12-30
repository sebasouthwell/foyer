using System.IO;
using Microsoft.Playwright;
using Xunit;
namespace Foyer.Tests;

/// <summary>Watch together: signatures as the published examples have them, codes, locking, and who has to catch up with whom (party.js).</summary>
public sealed class PartyTests : IClassFixture<PageTests.Edge>
{
    readonly PageTests.Edge _edge; public PartyTests(PageTests.Edge edge) => _edge = edge;

    [Fact]
    public async Task Party_rules_hold()
    {
        var root = AppContext.BaseDirectory;
        await using var context = await _edge.Browser.NewContextAsync();
        var page = await context.NewPageAsync();
        // Locking needs a page with a safe address; nothing leaves this PC.
        await context.RouteAsync("**/*", r => r.FulfillAsync(new() { ContentType = "text/html", Body = "<title>party</title>" }));
        await page.GotoAsync("https://party.example/");
        foreach (var f in new[] { "link.js", "sync.js" }) await page.AddScriptTagAsync(new() { Content = File.ReadAllText(Path.Combine(root, "ui", "modules", "watch-together", f)) });
        Assert.Empty(await page.EvaluateAsync<string[]>(File.ReadAllText(Path.Combine(root, "party.js"))));
    }
}
