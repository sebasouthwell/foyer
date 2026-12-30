using Xunit;
namespace Foyer.Tests;

/// <summary>Which title a service's page or row means. A wrong match is worse than none: it opens or records something else.</summary>
public class TitleTests
{
    static Item T(string title, int year = 2020) => new() { Key = title + year, Title = title, Year = year };

    [Theory]
    [InlineData("Spider-Man: No Way Home", "spider man no way home", true)]
    [InlineData("What If...?", "What If", true)]
    [InlineData("Amélie", "AMÉLIE", true)]
    [InlineData("Dark", "Dark Matter", false)]
    [InlineData("Taken", "Taken 2", false)]
    [InlineData("???", "!!!", false)] // nothing left to compare is not a match
    public void Same(string a, string b, bool same) => Assert.Equal(same, TitleNames.Same(a, b));

    [Theory]
    [InlineData("Heat | Netflix", "Heat")]
    [InlineData("Watch Heat | Prime Video", "Heat")]
    [InlineData("Prime Video: Heat", "Heat")]
    [InlineData("Heat - Watch on Crunchyroll", "Heat")]
    [InlineData("Severed Ties Season 2 Episode 3", "Severed Ties")]
    [InlineData("Spider-Man", "Spider-Man")] // a hyphen inside a name stays
    [InlineData("Watchmen", "Watchmen")]
    public void Clean(string page, string title) => Assert.Equal(title, TitleNames.Clean(page));

    [Theory]
    [InlineData("Ghosts (2019)", "Ghosts")]
    [InlineData("The Office (U.S.)", "The Office")]
    [InlineData("The Office US", "The Office")]
    [InlineData("Us", "Us")]
    public void Bare(string name, string bare) => Assert.Equal(bare, TitleNames.Bare(name));

    [Fact]
    public void The_exact_name_beats_a_longer_one() => Assert.Equal("Dark", TitleNames.Pick([T("Dark Matter"), T("Dark")], "Dark")?.Title);
    [Fact]
    public void A_year_chooses_between_two_of_the_same_name() => Assert.Equal(2021, TitleNames.Pick([T("Ghosts", 2019), T("Ghosts", 2021)], "Ghosts (2021)")?.Year);
    [Fact]
    public void A_country_that_fits_two_is_no_match() => Assert.Null(TitleNames.Pick([T("Ghosts", 2019), T("Ghosts", 2021)], "Ghosts US"));
    [Fact]
    public void A_country_that_fits_one_is() => Assert.Equal("Ghosts", TitleNames.Pick([T("Ghosts"), T("Ghosted")], "Ghosts US")?.Title);
    [Fact]
    public void A_subtitle_only_the_catalogue_has() => Assert.Equal("Arcane: League of Legends", TitleNames.Pick([T("Arcane: League of Legends"), T("Arcana")], "Arcane")?.Title);
    [Fact]
    public void Two_subtitles_are_no_match() => Assert.Null(TitleNames.Pick([T("Planet: Sea"), T("Planet: Sky")], "Planet"));
    [Fact]
    public void Something_else_is_no_match() { Assert.Null(TitleNames.Pick([T("Taken 2")], "Taken")); Assert.Null(TitleNames.Pick([], "Taken")); }
}
