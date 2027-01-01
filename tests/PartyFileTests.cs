using System.Collections.Concurrent;
using System.IO;
using System.Net;
using System.Net.Http;
using System.Net.Http.Headers;
using System.Text.Json;
using Xunit;
namespace Foyer.Tests;

/// <summary>Videos from the host's PC or phone: who can read what, parts that come through the party, and what is left behind.</summary>
public sealed class PartyFileTests : IDisposable
{
    readonly string _dir = Directory.CreateTempSubdirectory("foyer-files").FullName; readonly byte[] _bytes = new byte[PartyFiles.Block * 9 + 1234];
    string Film => Path.Combine(_dir, "Our holiday.mp4"); string Borrowed => Path.Combine(_dir, "from-phone");
    public PartyFileTests() { new Random(4).NextBytes(_bytes); File.WriteAllBytes(Film, _bytes); }
    public void Dispose() { try { Directory.Delete(_dir, true); } catch (IOException) { } }

    static JsonElement J(object? o) => JsonSerializer.SerializeToElement(o);
    static HttpClient Player() => new(new HttpClientHandler { CookieContainer = new() }) { Timeout = TimeSpan.FromSeconds(20) };
    static async Task<(HttpStatusCode Code, byte[] Bytes)> Part(HttpClient c, string url, long? from, long? to)
    { using var q = new HttpRequestMessage(HttpMethod.Get, url); q.Headers.Range = new RangeHeaderValue(from, to); using var r = await c.SendAsync(q); return (r.StatusCode, await r.Content.ReadAsByteArrayAsync()); }

    /// <summary>A host and a guest whose party is this function.</summary>
    (PartyFiles Host, PartyFiles Guest, string Id, ConcurrentQueue<int> Asked) Pair(Func<int, bool>? comes = null)
    {
        PartyFiles host = new(_ => { }), guest = null!; var asked = new ConcurrentQueue<int>();
        guest = new(o => { var n = J(o).GetProperty("need"); var (id, i) = (n.GetProperty("id").GetString()!, n.GetProperty("i").GetInt32()); asked.Enqueue(i); if (comes?.Invoke(i) != false) Task.Run(async () => guest.Came(id, i, (await host.Read(id, i))!)); });
        var file = J(host.Add(Film)); Assert.Equal("Our holiday", file.GetProperty("title").GetString()); Assert.DoesNotContain(_dir, file.GetRawText().Replace("\\\\", "\\"));
        var number = file.GetProperty("id").GetString()!; Assert.True(guest.Away(number, "Our holiday", file.GetProperty("size").GetInt64(), true)); return (host, guest, number, asked);
    }

    [Fact]
    public async Task A_guest_gets_exactly_what_is_in_the_file()
    {
        var (host, guest, id, asked) = Pair(); using var _ = host; using var __ = guest; using var player = Player(); var page = guest.Page(id)!;
        Assert.Contains("nodownload", await player.GetStringAsync(page));
        Assert.Equal(_bytes, await player.GetByteArrayAsync(page + "/video")); Assert.Equal(10, asked.Distinct().Count());
        var (code, some) = await Part(player, page + "/video", PartyFiles.Block - 10, PartyFiles.Block + 9); Assert.Equal(HttpStatusCode.PartialContent, code); Assert.Equal(_bytes[(PartyFiles.Block - 10)..(PartyFiles.Block + 10)], some);
        Assert.Equal(_bytes[^50..], (await Part(player, page + "/video", null, 50)).Bytes);
        Assert.Equal(HttpStatusCode.RequestedRangeNotSatisfiable, (await Part(player, page + "/video", _bytes.Length, null)).Code);
        Assert.Equal(10, asked.Count); // the rest came from memory
        Assert.Empty(Directory.GetDirectories(_dir)); // and nothing was written
    }
    [Fact]
    public async Task The_address_is_of_no_use_to_anyone_but_the_player()
    {
        var (host, guest, id, _) = Pair(); using var _1 = host; using var _2 = guest; using Player2 two = new(); var page = guest.Page(id)!;
        Assert.Equal(HttpStatusCode.NotFound, (await two.B.GetAsync(page + "/video")).StatusCode); // before the page was opened
        Assert.Equal(HttpStatusCode.OK, (await two.A.GetAsync(page)).StatusCode); Assert.Equal(HttpStatusCode.OK, (await two.A.GetAsync(page)).StatusCode); // again after a reload
        Assert.Equal(HttpStatusCode.NotFound, (await two.B.GetAsync(page)).StatusCode); Assert.Equal(HttpStatusCode.NotFound, (await two.B.GetAsync(page + "/video")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await two.A.GetAsync(page.Replace(id, "0123456789abcdef"))).StatusCode);
        using var other = new HttpRequestMessage(HttpMethod.Get, page + "/video"); other.Headers.Add("Sec-Fetch-Site", "cross-site"); Assert.Equal(HttpStatusCode.NotFound, (await two.A.SendAsync(other)).StatusCode);
    }
    sealed class Player2 : IDisposable { public readonly HttpClient A = Player(), B = Player(); public void Dispose() { A.Dispose(); B.Dispose(); } }
    [Fact]
    public async Task It_stops_when_the_party_ends()
    {
        var (host, guest, id, _) = Pair(i => i < 2); using var _1 = host; using var _2 = guest; using var player = Player(); var page = guest.Page(id)!; await player.GetAsync(page);
        var all = player.GetByteArrayAsync(page + "/video"); await Task.Delay(300); Assert.False(all.IsCompleted); guest.Leave();
        await Assert.ThrowsAnyAsync<Exception>(() => all); Assert.Null(guest.Page(id));
    }
    [Fact]
    public async Task Only_what_was_picked_is_read_and_only_what_was_asked_for_is_taken()
    {
        var (host, guest, id, asked) = Pair(_ => false); using var _1 = host; using var _2 = guest;
        Assert.Null(await host.Read("0123456789abcdef", 0)); Assert.Null(await host.Read(id, -1)); Assert.Null(await host.Read(id, 10)); Assert.Equal(1234, (await host.Read(id, 9))!.Length);
        Assert.Null(await guest.Read(id, 0)); // a guest has no file to give
        Assert.False(guest.Away("../../etc", "x", 5)); Assert.False(guest.Away("0123456789abcdef", "x", 0)); Assert.False(host.Away(id, "x", 5)); // nor can a host's own be replaced
        guest.Came(id, 3, new byte[PartyFiles.Block]); // nobody asked
        using var player = Player(); var page = guest.Page(id)!; await player.GetAsync(page); var first = Part(player, page + "/video", 0, 9); while (asked.IsEmpty) await Task.Delay(20);
        guest.Came(id, 0, new byte[7]); await Task.Delay(150); Assert.False(first.IsCompleted); guest.Came(id, 0, (await host.Read(id, 0))!); Assert.Equal(_bytes[..10], (await first).Bytes);
    }
    [Fact]
    public void Other_kinds_of_file_are_refused()
    { var text = Path.Combine(_dir, "passwords.txt"); File.WriteAllText(text, "x"); using var host = new PartyFiles(_ => { }); Assert.Throws<InvalidDataException>(() => host.Add(text)); Assert.Throws<InvalidDataException>(() => host.Add(Path.Combine(_dir, "gone.mp4"))); }

    [Fact]
    public async Task A_video_from_the_phone_is_put_together_and_deleted_afterwards()
    {
        using var host = new PartyFiles(_ => { }, Borrowed); var id = host.Expect(@"..\..\IMG_0001.MOV", _bytes.Length);
        Assert.Equal(1_000_000, await host.Take(id, 0, new MemoryStream(_bytes[..1_000_000]))); Assert.Null(host.Whole(id));
        Assert.Equal(1_000_000, await host.Take(id, 0, new MemoryStream(_bytes[..1_000_000]))); // sent again by a phone that did not hear the answer
        Assert.Equal(_bytes.Length, await host.Take(id, 1_000_000, new MemoryStream([.. _bytes[1_000_000..], 1, 2, 3]))); // no more than it said
        var file = J(host.Whole(id)); Assert.Equal("IMG_0001", file.GetProperty("title").GetString()); Assert.True(file.GetProperty("temp").GetBoolean());
        Assert.Equal(_bytes[..PartyFiles.Block], await host.Read(id, 0)); Assert.Equal(Borrowed, Path.GetDirectoryName(Assert.Single(Directory.GetFiles(Borrowed))));
        host.Forget(id); Assert.Empty(Directory.GetFiles(Borrowed)); Assert.Null(await host.Read(id, 0));
        var half = host.Expect("b.mp4", 500); await host.Take(half, 0, new MemoryStream(new byte[100])); host.Forget(half); Assert.Empty(Directory.GetFiles(Borrowed)); Assert.Null(await host.Take(half, 100, new MemoryStream(new byte[100])));
        Assert.Throws<InvalidDataException>(() => host.Expect("virus.exe", 5)); Assert.Throws<InvalidDataException>(() => host.Expect("a.mp4", long.MaxValue / 2));
        var own = J(host.Add(Film)).GetProperty("id").GetString()!; host.Forget(own); Assert.True(File.Exists(Film)); // one's own file is never deleted
    }
    [Fact]
    public async Task What_was_left_is_gone_at_the_next_start()
    { using (var old = new PartyFiles(_ => { }, Borrowed)) { var id = old.Expect("a.mp4", 10); await old.Take(id, 0, new MemoryStream(new byte[10])); } Assert.Empty(Directory.GetFiles(Borrowed)); }
}
