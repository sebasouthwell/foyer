using System.IO;
using System.IO.Compression;
using Xunit;
namespace Foyer.Tests;

/// <summary>What may be added from GitHub or a file, and what is refused before any of it is put in place.</summary>
public sealed class ImportTests : IDisposable
{
    readonly string _dir = Directory.CreateDirectory(Path.Combine(Setup.Data, Guid.NewGuid().ToString("N"))).FullName;
    public void Dispose() { foreach (var i in Imports.All.ToList()) Imports.Remove(i.Id); Directory.Delete(_dir, true); }

    static string Service(string id = "example", string host = "example.com", string more = "") => $$$"""
        { "foyer": 1, "id": "{{{id}}}", "kind": "service", "name": "Example", "version": "1.0.0", "description": "An example",
          "uses": ["pages"], {{{more}}} "service": { "home": "https://www.{{{host}}}/", "hosts": ["{{{host}}}"], "cookieDomains": ["{{{host}}}"] } }
        """;
    const string AModule = """{ "foyer": 1, "id": "thing", "kind": "module", "name": "Thing", "version": "1.0.0", "description": "A thing", "uses": ["files"], "class": "Thing" }""";

    string Zip(params (string Path, string Text)[] files)
    {
        var at = Path.Combine(_dir, "a pack.zip"); File.Delete(at);
        using var z = ZipFile.Open(at, ZipArchiveMode.Create);
        foreach (var (p, t) in files) { using var w = new StreamWriter(z.CreateEntry(p).Open()); w.Write(t); }
        return at;
    }
    async Task Refused(string says, params (string, string)[] files)
    {
        var e = await Assert.ThrowsAsync<InvalidDataException>(() => Imports.LookAtFile(Zip(files)));
        Assert.Contains(says, e.Message, StringComparison.OrdinalIgnoreCase);
        Assert.Empty(Imports.All);
    }

    [Fact]
    public async Task Looking_puts_nothing_in_place_and_adding_does()
    {
        var found = await Imports.LookAtFile(Zip(("services/example/foyer.json", Service()), ("services/example/player.js", "({})"), ("README.md", "x")));
        Assert.Equal("Example", found.Apps.Single().Name); Assert.Empty(Imports.All);
        Imports.Add(found.Id, found.Commit);
        var folder = Path.Combine(Imports.Folder, found.Id);
        Assert.True(File.Exists(Path.Combine(folder, "services", "example", "player.js")));
        Assert.False(File.Exists(Path.Combine(folder, "README.md"))); // only what Foyer uses
        Imports.Remove(found.Id); Assert.False(Directory.Exists(folder));
    }

    [Fact]
    public async Task Only_what_was_looked_at_is_added()
    {
        var found = await Imports.LookAtFile(Zip(("services/example/foyer.json", Service())));
        Assert.Throws<InvalidDataException>(() => Imports.Add(found.Id, "something else"));
        Assert.Throws<InvalidDataException>(() => Imports.Add("other", found.Commit));
        Imports.Add(found.Id, found.Commit);
        Assert.Throws<InvalidDataException>(() => Imports.Add(found.Id, found.Commit)); // once
    }

    [Theory]
    [InlineData("pack-main/services/example/foyer.json")] // as GitHub packs it
    [InlineData("foyer.json")] // one app by itself
    [InlineData("example/foyer.json")]
    public async Task Ways_to_pack_it(string path) => Assert.Equal("example", (await Imports.LookAtFile(Zip((path, Service())))).Apps.Single().Id);

    [Fact]
    public async Task Files_cannot_leave_their_folder()
    {
        await Imports.LookAtFile(Zip(("services/example/foyer.json", Service()), ("services/example/../../../out.js", "x"), ("services/../player.js", "x"), ("modules/example/ui/../../../../out.js", "x"), ("services/C:/player.js", "x")));
        Assert.Equal(["foyer.json"], Directory.GetFiles(Path.Combine(Setup.Data, "imports-new"), "*", SearchOption.AllDirectories).Select(f => Path.GetFileName(f)!));
        Assert.Empty(Directory.GetFiles(Setup.Data, "out.js", SearchOption.AllDirectories));
    }

    [Fact] public Task A_site_that_is_taken() => Refused("already has Netflix", ("services/example/foyer.json", Service(host: "netflix.com")));
    [Fact] public Task Part_of_a_site_that_is_taken() => Refused("already has Netflix", ("services/example/foyer.json", Service(host: "login.netflix.com")));
    [Fact] public Task Nothing_for_Foyer() => Refused("nothing for Foyer", ("a/b/readme.txt", "x"));
    [Fact] public Task A_module_that_was_not_built() => Refused("not built", ("modules/thing/foyer.json", AModule));
    [Fact] public Task A_module_with_two_programs() => Refused("more than one", ("modules/thing/foyer.json", AModule), ("modules/thing/a.dll", "x"), ("modules/thing/b.dll", "x"));
    [Fact] public Task A_module_that_is_here() => Refused("already has the module", ("modules/teleparty/foyer.json", AModule.Replace("\"thing\"", "\"teleparty\"")), ("modules/teleparty/a.dll", "x"));
    [Fact] public Task An_id_that_is_not_its_folder() => Refused("", ("services/other/foyer.json", Service()));
    [Fact] public Task A_word_the_standard_does_not_know() => Refused("", ("services/example/foyer.json", Service(more: "\"runAtStart\": true,")));
    [Fact] public Task A_foyer_json_that_is_broken() => Refused("", ("services/example/foyer.json", "{ nope"));

    [Fact]
    public async Task Not_a_zip()
    {
        var at = Path.Combine(_dir, "x.zip"); File.WriteAllText(at, "hello");
        await Assert.ThrowsAsync<InvalidDataException>(() => Imports.LookAtFile(at));
    }

    [Theory]
    [InlineData("https://example.com/a/b")] [InlineData("https://github.com.example.com/a/b")] [InlineData("https://github.com/a")] [InlineData("https://github.com/a/b/tree/../../c")] [InlineData("https://github.com/a/..")]
    public Task Addresses_that_are_not_a_repository(string at) => Assert.ThrowsAsync<InvalidDataException>(() => Imports.Look(at));

    [Fact]
    public void Everything_here_follows_the_standard() => Assert.Empty(Manifest.Check(AppContext.BaseDirectory));

    [Fact]
    public void Nothing_reads_an_account_unasked()
    {
        // The module may be left out of a copy.
        if (Module.FindAll().Find(m => m.Id == "service-lists") is { } lists) Assert.False(lists.Settings["lists"].GetValue<bool>());
    }
}
