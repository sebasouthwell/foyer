using System.IO;
using Xunit;
namespace Foyer.Tests;

/// <summary>A site that is used by pasting a link, and where only what comes after the "?" says which video it is.</summary>
public class YouTubeTests
{
    static readonly Service Tube = Service.Read(Path.Combine(AppContext.BaseDirectory, "services", "youtube"));
    const string Plays = "https://www.youtube.com/watch?v=aaaaaaa-_01&";

    [Theory]
    [InlineData("https://www.youtube.com/watch?v=aaaaaaa-_01", Plays)]
    [InlineData("  https://youtu.be/aaaaaaa-_01?si=x\n", Plays)]
    [InlineData("youtu.be/aaaaaaa-_01?t=90", Plays + "t=90")]
    [InlineData("https://m.youtube.com/watch?list=x&v=aaaaaaa-_01&index=2&t=1m5s", Plays + "t=1m5s")]
    [InlineData("https://www.youtube.com/shorts/aaaaaaa-_01", Plays)]
    [InlineData("https://www.youtube.com/live/aaaaaaa-_01?feature=share", Plays)]
    [InlineData("https://www.youtube.com/@somebody", null)]
    [InlineData("https://www.youtube.com/results?search_query=night+ferry", null)]
    [InlineData("https://example.com/watch?v=aaaaaaa-_01", null)]
    [InlineData("https://youtube.com.example.com/watch?v=aaaaaaa-_01", null)]
    [InlineData("javascript:alert(1)//youtu.be/aaaaaaa-_01", null)]
    [InlineData("night ferry", null)]
    [InlineData("", null)]
    [InlineData(null, null)]
    public void A_pasted_link(string? link, string? opens)
    {
        var s = Services.Get("youtube") ?? Tube;
        Assert.Equal(opens, s.Pasted(link));
    }

    [Theory]
    [InlineData("https://www.youtube.com/watch?list=x&v=aaaaaaa-_01&t=5", "aaaaaaa-_01")]
    [InlineData("https://www.youtube.com/", null)]
    [InlineData(null, null)]
    public void Which_video(string? url, string? id) => Assert.Equal(id, Tube.Video(url));

    [Fact] public void The_place_keeps_the_video_and_nothing_else() => Assert.Equal("https://www.youtube.com/watch?v=aaaaaaaaa01", Service.Place(Tube, "https://www.youtube.com/watch?list=x&v=aaaaaaaaa01&t=5#top"));
    [Fact] public void Other_services_keep_only_the_path() => Assert.Equal("https://www.netflix.com/watch/1", Service.Place(new() { Id = "netflix" }, "https://www.netflix.com/watch/1?v=aaaaaaaaa01"));
    [Fact] public void It_is_not_in_the_film_catalogue() => Assert.Empty(Tube.Packages);
}

public class VideosTests
{
    static System.Text.Json.Nodes.JsonNode? J(string s) => System.Text.Json.Nodes.JsonNode.Parse(s);

    [Fact]
    public void Reads_what_YouTube_answers()
    {
        var found = Videos.Read(J("""
            {"items":[
              {"id":{"videoId":"aaaaaaaaa01"},"snippet":{"title":"Night Ferry &amp; friends","channelTitle":"Someone","thumbnails":{"medium":{"url":"https://i.ytimg.com/vi/aaaaaaaaa01/mqdefault.jpg"}}}},
              {"id":{"videoId":"aaaaaaaaa01"},"snippet":{"title":"The same again"}},
              {"id":{"videoId":"../etc"},"snippet":{"title":"Not a video"}},
              {"id":{"channelId":"x"},"snippet":{"title":"A channel"}},
              {"id":{"videoId":"aaaaaaaaa02"},"snippet":{"title":"Live now","channelTitle":"Other","thumbnails":{"medium":{"url":"https://example.com/x.jpg"}}}}]}
            """), J("""{"items":[{"id":"aaaaaaaaa01","contentDetails":{"duration":"PT1H2M5S"}},{"id":"aaaaaaaaa02","contentDetails":{"duration":"P0D"}}]}"""));
        Assert.Equal([new("https://www.youtube.com/watch?v=aaaaaaaaa01", "Night Ferry & friends", "Someone", "1:02:05", "https://i.ytimg.com/vi/aaaaaaaaa01/mqdefault.jpg"), new("https://www.youtube.com/watch?v=aaaaaaaaa02", "Live now", "Other", "", null)], found);
        Assert.Empty(Videos.Read(null, null)); Assert.Empty(Videos.Read(J("""{"items":[]}"""), null));
    }

    [Theory] [InlineData("PT45S", "0:45")] [InlineData("PT10M3S", "10:03")] [InlineData("nonsense", "")] [InlineData(null, "")]
    public void Lengths(string? iso, string shown) => Assert.Equal(shown, Videos.Clock(iso));
}
