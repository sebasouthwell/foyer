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

    [Fact]
    public void A_new_film_never_goes_by_the_name_of_the_last_one()
    {
        Item last = new() { Key = "tm1", Title = "Last" }, next = new() { Key = "tm2", Title = "Next" };
        Assert.Equal((last, true), View.Which("/watch/1", (last, "/watch/1"), (null, null), (null, null), (next, null))); // asked for, but its page has not come yet
        Assert.Equal((next, true), View.Which("/watch/2", (last, "/watch/1"), (null, null), (null, null), (next, "/watch/2")));
        Assert.Equal((next, false), View.Which("/watch/3", (last, "/watch/1"), (null, null), (null, null), (next, "/watch/2"))); // something else was chosen on the page itself
        Assert.Equal((last, true), View.Which("/watch/3", (null, null), (null, null), (last, "/watch/3"), (next, "/watch/2")));
        Assert.Equal((null, false), View.Which("/watch/3", (last, "/watch/1"), (null, null)));
    }
}
