using System.Text.Json;
using Xunit;
namespace Foyer.Tests;

/// <summary>The other titles in a series or franchise, from an answer in the form Wikidata gives.</summary>
public class TogetherTests
{
    static JsonElement Answer(params (string Group, string Imdb, string Title, int Known)[] rows) => JsonSerializer.SerializeToElement(new
    {
        results = new { bindings = rows.Select(r => new { gLabel = new { value = r.Group }, imdb = new { value = r.Imdb }, mLabel = new { value = r.Title }, n = new { value = r.Known.ToString() }, y = new { value = "2020" } }) },
    });
    static Item T(string key, int? year = null) => new() { Key = key, Title = key, Year = year };

    [Fact]
    public void The_best_known_come_first_after_the_title_itself()
    {
        var g = Assert.Single(SeriesFinder.Groups(Answer(("Ferries", "tt2", "Day Ferry", 5), ("Ferries", "tt3", "Last Ferry", 40), ("Ferries", "tt1", "Night Ferry", 1)), "tt1"));
        Assert.Equal(["tt1", "tt3", "tt2"], g.Members.Select(m => m.Imdb));
    }
    [Fact]
    public void A_large_franchise_is_cut_short_but_keeps_the_title()
    {
        var rows = Enumerable.Range(2, 80).Select(i => ("Ferries", "tt" + i, "Ferry " + i, 100)).Append(("Ferries", "tt1", "Night Ferry", 0)).ToArray();
        var g = Assert.Single(SeriesFinder.Groups(Answer(rows), "tt1"));
        Assert.Equal(48, g.Members.Count);
        Assert.Contains(g.Members, m => m.Imdb == "tt1");
    }
    [Fact]
    public void Names_that_are_missing_or_no_series_are_left_out() =>
        Assert.Empty(SeriesFinder.Groups(Answer(("Q123", "tt2", "Day Ferry", 5), ("List of ferry films", "tt3", "Last Ferry", 5), ("Ferries", "tt4", "Q99", 5)), "tt1"));
    [Fact]
    public void One_title_under_two_spellings_of_a_group_is_there_once()
    {
        var g = Assert.Single(SeriesFinder.Groups(Answer(("Ferries", "tt2", "Day Ferry", 5), ("Ferries (film series)", "tt2", "Day Ferry", 5)), "tt1"));
        Assert.Equal("Ferries", g.Name); Assert.Single(g.Members);
    }
    [Fact]
    public void They_are_in_the_order_they_came_out() =>
        Assert.Equal(["b", "a", "c"], Assert.Single(SeriesFinder.Arrange([("Ferries", [T("a", 2010), T("c"), T("b", 2001)])], "a")).Items.Select(i => i.Key));
    [Fact]
    public void A_trilogy_inside_a_franchise_is_not_shown_again() =>
        Assert.Equal("Ferries", Assert.Single(SeriesFinder.Arrange([("Ferries", [T("a"), T("b"), T("c")]), ("Trilogy", [T("a"), T("b")])], "a")).Name);
    [Fact]
    public void A_group_with_only_the_title_is_none() => Assert.Empty(SeriesFinder.Arrange([("Ferries", [T("a")])], "a"));
}
