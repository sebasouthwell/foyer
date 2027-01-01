using System.IO;
using Xunit;
namespace Foyer.Tests;

/// <summary>The optional extras: what may be in their list and the rules of the virtual cinema (cinema.js).</summary>
public sealed class ExtrasTests : IClassFixture<PageTests.Edge>
{
    readonly PageTests.Edge _edge; public ExtrasTests(PageTests.Edge edge) => _edge = edge;

    static List<Extras.Extra> From(string json) { var f = Path.GetTempFileName(); try { File.WriteAllText(f, json); return Extras.Read(f); } finally { File.Delete(f); } }
    static string One(string id = "thing", string file = "thing-1.0.0.zip", string version = "1.0.0", string size = "1000", string? sha = null) =>
        $$"""[{ "id": "{{id}}", "name": "Thing", "version": "{{version}}", "description": "A thing", "file": "{{file}}", "size": {{size}}, "sha256": "{{sha ?? new string('a', 64)}}" }]""";

    [Fact] public void A_good_list_is_read() => Assert.Equal("thing", Assert.Single(From(One())).Id);
    [Fact]
    public void Anything_odd_is_left_out()
    {
        foreach (var bad in new[] { One(id: "../x"), One(file: "../x.zip"), One(file: "a/b.zip"), One(file: "x.exe"), One(version: "1"), One(size: "0"), One(size: "99000000"), One(sha: ""), One(sha: "xyz"), "[{}]", "[]", "{", "" }) Assert.Empty(From(bad));
        Assert.Empty(Extras.Read(Path.Combine(Path.GetTempPath(), "not-there.json")));
    }

    [Fact]
    public async Task Cinema_rules_hold()
    {
        var root = AppContext.BaseDirectory;
        await using var context = await _edge.Browser.NewContextAsync();
        var page = await context.NewPageAsync();
        await page.AddScriptTagAsync(new() { Content = File.ReadAllText(Path.Combine(root, "extras", "virtual-cinema", "rules.js")) + ";window.CinemaRules=CinemaRules" });
        await page.AddScriptTagAsync(new() { Content = File.ReadAllText(Path.Combine(root, "extras", "virtual-cinema", "games.js")) + ";window.CinemaGames=CinemaGames" });
        await page.AddScriptTagAsync(new() { Content = File.ReadAllText(Path.Combine(root, "extras", "virtual-cinema", "pads.js")) + ";window.CinemaPads=CinemaPads" });
        Assert.Empty(await page.EvaluateAsync<string[]>(File.ReadAllText(Path.Combine(root, "cinema.js"))));
    }
}
