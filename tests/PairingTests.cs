using System.Net;
using System.Net.Http;
using System.Net.Http.Json;
using System.Net.Sockets;
using System.Text.Json.Nodes;
using Xunit;
namespace Foyer.Tests;

/// <summary>The phone remote's door: nothing gets through without the code on the PC's screen.</summary>
public sealed class PairingTests : IAsyncLifetime
{
    readonly List<RemoteDevice> _devices = [];
    readonly List<(string Path, JsonObject Body)> _calls = [];
    readonly int _port = FreePort();
    RemoteServer _server = null!;
    string? _code; string _name = ""; Action _refuse = () => { };

    static int FreePort() { using var l = new TcpListener(IPAddress.Loopback, 0); l.Start(); return ((IPEndPoint)l.LocalEndpoint).Port; }

    public async Task InitializeAsync()
    {
        _server = new RemoteServer((_, path, body, _) => { _calls.Add((path, body)); return Task.FromResult<(int, object)>((200, new { ok = true })); },
            (code, name, _, refuse) => { _code = code; if (code != null) (_name, _refuse) = (name, refuse); },
            () => _devices, [], _ => Task.FromResult<(string, byte[])?>(null), d => { _devices.Add(d); return Task.CompletedTask; });
        await _server.Start(_port);
        Assert.Null(_server.Error);
    }
    public Task DisposeAsync() => _server.Stop();

    HttpClient Phone() => new(new HttpClientHandler { CookieContainer = new() }) { BaseAddress = new($"http://127.0.0.1:{_port}") };
    static async Task<(HttpStatusCode Code, JsonObject Body)> Post(HttpClient c, string path, object body)
    { using var r = await c.PostAsJsonAsync(path, body); var t = await r.Content.ReadAsStringAsync(); return (r.StatusCode, t == "" ? [] : JsonNode.Parse(t)!.AsObject()); }
    static async Task<string> Ask(HttpClient c, string name = "My phone") { var (code, b) = await Post(c, "/pair/start", new { name }); Assert.Equal(HttpStatusCode.OK, code); return (string)b["id"]!; }
    string Wrong => _code == "000000" ? "000001" : "000000";

    [Fact]
    public async Task The_right_code_lets_a_phone_in()
    {
        using var phone = Phone(); var id = await Ask(phone);
        Assert.Matches("^[0-9]{6}$", _code); Assert.Equal("My phone", _name);
        Assert.Equal(HttpStatusCode.OK, (await Post(phone, "/pair/finish", new { id, code = _code })).Code);
        Assert.Equal(HttpStatusCode.OK, (await phone.GetAsync("/v1/status")).StatusCode);
        Assert.Null(_code); // gone from the screen
        Assert.DoesNotContain(id, _devices.Single().Hash);
    }

    [Fact]
    public async Task Without_pairing_nothing_answers()
    {
        using var phone = Phone();
        Assert.Equal(HttpStatusCode.Unauthorized, (await phone.GetAsync("/v1/status")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await Post(phone, "/v1/play", new { })).Code);
        phone.DefaultRequestHeaders.Add("Cookie", "foyer=" + new string('A', 64));
        Assert.Equal(HttpStatusCode.Unauthorized, (await phone.GetAsync("/v1/status")).StatusCode);
        Assert.Empty(_calls);
    }

    [Fact]
    public async Task The_answer_never_holds_the_code()
    {
        using var phone = Phone(); using var r = await phone.PostAsJsonAsync("/pair/start", new { name = "x" });
        Assert.DoesNotContain(_code!, await r.Content.ReadAsStringAsync());
    }

    [Fact]
    public async Task Five_wrong_codes_end_it()
    {
        using var phone = Phone(); var id = await Ask(phone); var right = _code; var wrong = Wrong;
        for (var i = 0; i < 4; i++) Assert.Equal(HttpStatusCode.BadRequest, (await Post(phone, "/pair/finish", new { id, code = wrong })).Code);
        Assert.Equal(HttpStatusCode.Gone, (await Post(phone, "/pair/finish", new { id, code = wrong })).Code);
        Assert.Equal(HttpStatusCode.Gone, (await Post(phone, "/pair/finish", new { id, code = right })).Code);
        Assert.Empty(_devices);
    }

    [Fact]
    public async Task A_code_lasts_a_minute_and_works_once()
    {
        using var phone = Phone(); var id = await Ask(phone); var code = _code;
        _server.Now = () => DateTime.UtcNow.AddSeconds(RemoteServer.Seconds + 1);
        Assert.Equal(HttpStatusCode.Gone, (await Post(phone, "/pair/finish", new { id, code })).Code);
        id = await Ask(phone); code = _code;
        Assert.Equal(HttpStatusCode.OK, (await Post(phone, "/pair/finish", new { id, code })).Code);
        Assert.Equal(HttpStatusCode.Gone, (await Post(phone, "/pair/finish", new { id, code })).Code);
        Assert.Single(_devices);
    }

    [Fact]
    public async Task Another_request_makes_the_old_code_useless()
    {
        using var phone = Phone(); var first = await Ask(phone); var code = _code; await Ask(phone);
        Assert.Equal(HttpStatusCode.Gone, (await Post(phone, "/pair/finish", new { id = first, code })).Code);
    }

    [Fact]
    public async Task Refusing_keeps_that_device_out_for_ten_minutes()
    {
        using var phone = Phone(); var id = await Ask(phone); var code = _code; _refuse();
        Assert.Equal(HttpStatusCode.Gone, (await Post(phone, "/pair/finish", new { id, code })).Code);
        Assert.Equal(HttpStatusCode.Forbidden, (await Post(phone, "/pair/start", new { name = "x" })).Code);
        _server.Now = () => DateTime.UtcNow.AddMinutes(11);
        await Ask(phone);
    }

    [Fact]
    public async Task Asking_again_and_again_is_stopped()
    {
        using var phone = Phone(); for (var i = 0; i < 5; i++) await Ask(phone);
        Assert.Equal(HttpStatusCode.TooManyRequests, (await Post(phone, "/pair/start", new { name = "x" })).Code);
    }

    [Fact]
    public async Task Other_sites_cannot_use_the_phones_pairing()
    {
        using var phone = Phone(); var id = await Ask(phone); await Post(phone, "/pair/finish", new { id, code = _code });
        async Task<HttpStatusCode> Send(Action<HttpRequestMessage> change)
        { using var m = new HttpRequestMessage(HttpMethod.Post, "/v1/play") { Content = JsonContent.Create(new { }) }; change(m); using var r = await phone.SendAsync(m); return r.StatusCode; }
        Assert.Equal(HttpStatusCode.OK, await Send(_ => { }));
        Assert.Equal(HttpStatusCode.Forbidden, await Send(m => m.Headers.Add("Origin", "https://example.com")));
        Assert.Equal(HttpStatusCode.Forbidden, await Send(m => m.Headers.Host = "example.com")); // its own name pointed at this PC
        Assert.Equal(HttpStatusCode.Forbidden, await Send(m => m.Content = new StringContent("{}"))); // a plain form
    }

    [Fact]
    public async Task A_paired_phone_gets_only_what_is_meant_for_it()
    {
        using var phone = Phone(); var id = await Ask(phone); await Post(phone, "/pair/finish", new { id, code = _code });
        Assert.Equal(HttpStatusCode.NotFound, (await phone.GetAsync("/v1/settings")).StatusCode);
        await Post(phone, "/v1/open", new { service = "netflix", url = "https://example.com" });
        var open = _calls.Single(c => c.Path == "/v1/open").Body;
        Assert.False(open.ContainsKey("url")); Assert.Equal("netflix", (string?)open["service"]);
        Assert.Equal(HttpStatusCode.NotFound, (await phone.GetAsync("/skins/..%2f..%2flibrary.json/x")).StatusCode);
    }

    sealed class Taker : Module
    {
        public readonly List<(string Id, long At, int Length)> Got = [];
        public override string? UploadPath => "/v1/video";
        public override async Task<(int, object)> Upload(string id, long at, System.IO.Stream from, CancellationToken gone) { var m = new System.IO.MemoryStream(); await from.CopyToAsync(m, gone); Got.Add((id, at, (int)m.Length)); return (200, new { at = at + m.Length }); }
    }
    [Fact]
    public async Task Only_a_paired_phone_may_send_a_file_and_only_in_pieces()
    {
        var taker = new Taker(); var port = FreePort(); string? code = null; var devices = new List<RemoteDevice>();
        using var server = new RemoteServer((_, _, _, _) => Task.FromResult<(int, object)>((200, new { })), (c, _, _, _) => code = c, () => devices, [taker], _ => Task.FromResult<(string, byte[])?>(null), d => { devices.Add(d); return Task.CompletedTask; });
        await server.Start(port); using var phone = new HttpClient(new HttpClientHandler { CookieContainer = new() }) { BaseAddress = new($"http://127.0.0.1:{port}") };
        async Task<HttpStatusCode> Put(int size, string path = "/v1/video?id=ab&at=5", string? origin = null)
        { using var q = new HttpRequestMessage(HttpMethod.Put, path) { Content = new ByteArrayContent(new byte[size]) }; if (origin != null) q.Headers.Add("Origin", origin); try { using var r = await phone.SendAsync(q); return r.StatusCode; } catch (HttpRequestException) { return HttpStatusCode.RequestEntityTooLarge; } }
        Assert.Equal(HttpStatusCode.Unauthorized, await Put(10)); Assert.Empty(taker.Got);
        var id = await Ask(phone); await Post(phone, "/pair/finish", new { id, code });
        Assert.Equal(HttpStatusCode.OK, await Put(4 * 1024 * 1024)); Assert.Equal(("ab", 5L, 4 * 1024 * 1024), taker.Got.Single());
        Assert.Equal(HttpStatusCode.Forbidden, await Put(10, origin: "http://evil.example")); Assert.Equal(HttpStatusCode.Forbidden, await Put(10, "/v1/other?id=a&at=0")); Assert.Equal(HttpStatusCode.BadRequest, await Put(10, "/v1/video?id=a&at=-1"));
        Assert.NotEqual(HttpStatusCode.OK, await Put(9 * 1024 * 1024)); Assert.Single(taker.Got);
        await server.Stop();
    }
}
