using Xunit;
namespace Foyer.Tests;

/// <summary>What is playing stays on the screen when an advert in it is pressed.</summary>
public class WatchedTests
{
    static readonly Service Itv = new() { Id = "itvx", Hosts = ["itv.com"], CookieDomains = ["itv.com", "itvx.example"] };
    const string Page = "https://www.itv.com/watch/night-ferry/1a1";

    [Theory]
    [InlineData("https://shop.example/offer", true)]
    [InlineData("https://notitv.com/", true)] // ends the same, and is somebody else's
    [InlineData("https://shop.example/?from=www.itv.com", true)]
    [InlineData("https://www.itv.com/watch/day-ferry/2a2", false)]
    [InlineData("https://itvx.example/signin", false)]
    [InlineData("about:blank", false)]
    [InlineData("not an address", false)]
    [InlineData(null, false)]
    public void Leads_away(string? url, bool away) => Assert.Equal(away, Itv.LeadsAway(url));

    [Fact] public void A_page_that_plays_is_kept() => Assert.True(View.Keeps(Itv, Page, Page));
    [Fact] public void One_where_nothing_has_played_is_not() => Assert.False(View.Keeps(Itv, null, Page));
    [Fact] public void Nor_the_next_page_of_the_service() => Assert.False(View.Keeps(Itv, Page, "https://www.itv.com/"));
    [Fact] public void Nor_a_browser_tab() => Assert.False(View.Keeps(null, Page, Page));
}
