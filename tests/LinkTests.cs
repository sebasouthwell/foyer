using Xunit;
namespace Foyer.Tests;

/// <summary>foyer:// links. Any website can carry one, so what is refused matters as much as what is understood.</summary>
public class LinkTests
{
    [Fact] public void Film() => Assert.Equal(new Link("tm166964", null, null, null, null, null, "netflix", true), Link.Read("foyer://title/tm166964?service=netflix&play=yes"));
    [Fact] public void Episode() => Assert.Equal(new Link("ts55668", null, null, 1, 2, null, null, false), Link.Read("foyer://title/ts55668/s1e2"));
    [Fact] public void OnlyTheSeason() => Assert.Equal(new Link("ts55668", null, null, 2, null, null, null, false), Link.Read("foyer://title/ts55668/S2/"));
    [Fact] public void OnlyShownUnlessAsked() => Assert.False(Link.Read("foyer://title/tm1?play=no")!.Play || Link.Read("foyer://title/tm1")!.Play);
    [Fact] public void Page() => Assert.Equal(new Link(null, "/uk/tv-series/dark/season-1", null, null, 3, null, null, false), Link.Read("foyer://www.justwatch.com/uk/tv-series/dark/season-1/episode-3"));
    [Fact] public void Search() => Assert.Equal("blade runner", Link.Read("foyer://search/blade%20runner")!.Search);
    [Fact] public void OwnKind() => Assert.Equal(("concert:12", "p3"), (Link.Read("foyer://title/concert:12?part=p3")!.Key, Link.Read("foyer://title/concert:12?part=p3")!.Part));

    [Theory]
    [InlineData(null)] [InlineData("")] [InlineData("foyer:")] [InlineData("foyer://")] [InlineData("foyer://settings/remote")]
    [InlineData("https://www.justwatch.com/uk/movie/dune")]
    [InlineData("foyer://evil.example/uk/movie/dune")]
    [InlineData("foyer://title/https:%2F%2Fevil.example")]
    [InlineData("foyer://title/file:..%5C..%5Cx")]
    [InlineData("foyer://title/tm1/../../x")]
    [InlineData("foyer://title/tm1%22%20--remove-shortcuts")]
    [InlineData("foyer://justwatch/uk/movie/dune/a/b/c")]
    [InlineData("foyer://search/%00%0A")]
    public void Refused(string? text) => Assert.Null(Link.Read(text));
    [Fact] public void TooLong() => Assert.Null(Link.Read("foyer://search/" + new string('a', 700)));
    [Fact] public void OddServiceIsLeftOut() => Assert.Null(Link.Read("foyer://title/tm1?service=../x")!.Service);
}
