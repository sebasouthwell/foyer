using System.IO;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using Microsoft.Playwright;
using Xunit;
namespace Foyer.Tests;

/// <summary>Opens each page in tests/pages in Edge, at the address it was saved from, with the script Foyer puts in every page, and checks what
/// the page itself says should come of it. Nothing goes out to the internet. See tests/README.md.</summary>
public sealed class PageTests : IClassFixture<PageTests.Edge>
{
    public sealed class Edge : IAsyncLifetime
    {
        IPlaywright _play = null!; public IBrowser Browser = null!;
        public async Task InitializeAsync() { _play = await Playwright.CreateAsync(); Browser = await _play.Chromium.LaunchAsync(new() { Channel = "msedge", Headless = true }); }
        public async Task DisposeAsync() { await Browser.CloseAsync(); _play.Dispose(); }
    }
    readonly Edge _edge; public PageTests(Edge edge) => _edge = edge;

    static readonly string Folder = Path.Combine(AppContext.BaseDirectory, "pages");
    public static TheoryData<string> Pages() { var d = new TheoryData<string>(); foreach (var f in Directory.GetFiles(Folder, "*.html", SearchOption.AllDirectories).Order()) d.Add(Path.GetRelativePath(Folder, f).Replace('\\', '/')); return d; }

    // Notes what is pressed, by the element's data-is, and stops links from leaving. A <video data-length="3000"> plays without a file.
    const string Stage = """
        window.pressed = [];
        addEventListener('click', e => { const p = e.composedPath(); if (p.some(x => x.tagName === 'A')) e.preventDefault(); pressed.push(p.find(x => x.dataset?.is)?.dataset.is ?? '?'); }, true);
        document.addEventListener('DOMContentLoaded', () => { for (const v of document.querySelectorAll('video[data-length]')) {
          let paused = false, at = +(v.dataset.at || 0); const say = (k, get, set) => Object.defineProperty(v, k, { get, set });
          say('duration', () => +v.dataset.length); say('currentSrc', () => 'made-up'); say('paused', () => paused); say('currentTime', () => at, x => { at = x; });
          v.play = async () => { paused = false; }; v.pause = () => { paused = true; };
        } });
        """;

    [Theory, MemberData(nameof(Pages))]
    public async Task Saved_page(string file)
    {
        var html = File.ReadAllText(Path.Combine(Folder, file));
        var want = JsonNode.Parse(Regex.Match(html, "<script type=\"application/json\" id=\"expect\">(.*?)</script>", RegexOptions.Singleline).Groups[1].Value)!.AsObject();
        var known = new[] { "url", "start", "skip", "auto", "title", "subtitles", "audio", "ask", "episode", "note", "length", "position", "rows", "fills", "advert", "break", "reopen", "real" };
        Assert.Empty(want.Select(w => w.Key).Except(known));
        await using var context = await _edge.Browser.NewContextAsync(new() { ViewportSize = new() { Width = 1280, Height = 800 }, ServiceWorkers = ServiceWorkerPolicy.Block });
        var page = await context.NewPageAsync(); var url = (string)want["url"]!;
        var errors = new List<string>(); page.PageError += (_, e) => errors.Add(e);
        await context.RouteAsync("**/*", r => r.Request.IsNavigationRequest && r.Request.Url == url ? r.FulfillAsync(new() { ContentType = "text/html; charset=utf-8", Body = html }) : r.AbortAsync());
        await page.AddInitScriptAsync(Stage);
        await page.AddInitScriptAsync(UiScripts.Player(Module.FindAll(), JsonSerializer.Serialize(new { skipAds = want.ContainsKey("auto"), skipIntros = want.ContainsKey("auto"), nextEpisode = want.ContainsKey("auto") })));
        await page.GotoAsync(url);

        async Task<JsonNode?> Js(string e) => await page.EvaluateAsync<string?>($"async () => JSON.stringify(await (async f => ({e}))(window.__foyer) ?? null)") is { } s ? JsonNode.Parse(s) : null;
        async Task<string> Pressed() => (await Js("pressed.splice(0).join()"))!.GetValue<string>();
        void Is(string what, JsonNode? now) => Assert.True(JsonNode.DeepEquals(want[what], now), $"{file}, {what}: wanted {want[what]?.ToJsonString()}, got {now?.ToJsonString()}");

        if (want.ContainsKey("auto")) { await Task.Delay(2300); Is("auto", await Pressed()); }
        if (want.ContainsKey("title"))
        {
            var p = (await Js("f.page()"))!;
            Is("title", new[] { "player", "media", "heading", "og", "doc" }.Select(k => (string?)p[k]).OfType<string>().Select(s => TitleNames.Clean(s.Split('\n')[0])).FirstOrDefault(s => s.Length > 1 && !Services.All.Any(x => TitleNames.Same(x.Name, s))));
        }
        if (want.ContainsKey("length")) Is("length", await Js("Math.round(f.status().duration)"));
        if (want.ContainsKey("position")) Is("position", await Js("Math.round(f.status().position)"));
        if (want.ContainsKey("fills")) { await Js("f.full()"); Is("fills", await Js("f.fill()")); }
        if (want.ContainsKey("advert")) Is("advert", await Js("f.status().advert"));
        // What plays there gives way to a video of 30 seconds.
        if (want.ContainsKey("break")) Is("break", await Js("(document.querySelector('video').dataset.length = 30, f.status().advert)"));
        // The stream is closed during a pause: still paused where it was, and Play presses the page's own button.
        if (want.ContainsKey("reopen"))
        {
            var before = (await Js("f.status()"))!; await Js("(document.querySelector('video').remove(), document.querySelector('#closed').hidden = false, 1)"); var after = await Js("f.status()");
            Assert.False((bool?)after?["playing"]); Assert.Equal(before["position"]!.ToJsonString(), after!["position"]?.ToJsonString()); Assert.Equal(before["duration"]!.ToJsonString(), after["duration"]?.ToJsonString());
            await Pressed(); Assert.True((bool?)await Js("f.command('pause')")); Assert.False((bool?)await Js("f.command('seekBy', 10)")); Assert.Equal("", await Pressed());
            foreach (var press in new[] { "f.command('toggle')", "f.command('play')", "f.start()" }) { await Js(press); Is("reopen", await Pressed()); }
        }
        // A button that only a person may press: a script's press does nothing, and the keyboard is put on it for a real Enter.
        if (want.ContainsKey("real"))
        {
            await Pressed(); Assert.True((bool?)await Js("f.skipKey()")); Is("real", await Js("document.activeElement.dataset.is")); Assert.Equal("", await Pressed());
            await page.Keyboard.PressAsync("Enter"); Is("real", await Pressed()); Assert.Equal(0, (int?)await Js("window.keys ?? 0"));
            // By itself too, unless it is turned off or somebody is writing; once, and then the keyboard goes back.
            await Js("(document.activeElement.blur(), f.configure({ skipAds: false }), 1)"); Assert.False((bool?)await Js("f.skipKey(true)"));
            await Js("(f.configure({ skipAds: true }), document.body.insertAdjacentHTML('beforeend', '<input id=writing>'), document.querySelector('#writing').focus(), 1)"); Assert.False((bool?)await Js("f.skipKey(true)"));
            await Js("(document.querySelector('#writing').remove(), 1)"); Assert.True((bool?)await Js("f.skipKey(true)")); await page.Keyboard.PressAsync("Enter"); Is("real", await Pressed()); Assert.False((bool?)await Js("f.skipKey(true)"));
            await page.WaitForTimeoutAsync(600); Assert.Equal("BODY", (string?)await Js("document.activeElement.tagName"));
        }
        if (want.ContainsKey("note")) Is("note", await Js("f.status()?.note"));
        if (want.ContainsKey("skip")) { await Js("f.command('skip')"); var hit = await Pressed(); Is("skip", hit == "" ? null : hit); }
        if (want.ContainsKey("ask")) Is("ask", await Js("(({ kind, choices, digits, wrong }) => kind === 'pin' ? { kind, digits, wrong } : { kind, choices })(f.asks() || {})"));
        foreach (var kind in new[] { "subtitles", "audio" })
        {
            if (want[kind] is not JsonArray list) continue;
            async Task<JsonNode?> Read(string more = "") => await Js($"f.choices('{kind}'{more}) && await (async () => {{ for (;;) {{ const c = f.choicesNow(); if (!c.busy) return c.list; await new Promise(r => setTimeout(r, 50)); }} }})()");
            Is(kind, new JsonArray([.. (await Read() as JsonArray ?? []).Select(c => (JsonNode?)c!["name"]!.DeepClone())]));
            var last = list.Count - 1; // and the last one can be chosen
            var after = await Read($",{last},{JsonSerializer.Serialize((string)list[last]!)}");
            Assert.True(after?[last]?["on"]?.GetValue<bool>(), $"{file}: {list[last]} was not chosen: {after?.ToJsonString()}");
        }
        await Pressed();
        if (want.ContainsKey("start")) { await Js("f.start()"); var hit = await Pressed(); Is("start", hit == "" ? null : hit); }
        if (want["episode"] is JsonObject ep)
        {
            for (var i = 0; i < 12 && (string?)await Js($"f.startEpisode({ep["season"]},{ep["title"]!.ToJsonString()})") != "pressed"; i++) await Task.Delay(400);
            Assert.Equal((string?)ep["press"], (await Pressed()).Split(',').Last());
        }
        if (want.ContainsKey("rows") && Module.FindAll().Find(m => m.Id == "service-lists") is { } lists)
        {
            var rules = JsonNode.Parse(File.ReadAllText(Path.Combine(lists.Ui, "sites.json")))![file.Split('/')[0]]!;
            Assert.Contains(url, rules["pages"]!.AsArray().Select(x => (string?)x)); // a page that Foyer really reads
            var rows = (await Js($"{File.ReadAllText(Path.Combine(lists.Ui, "reader.js")).Trim()}(6000, null, {rules.ToJsonString()})"))!.AsArray();
            Is("rows", new JsonObject(rows.Select(r => KeyValuePair.Create((string)r!["kind"]!, (JsonNode?)r["names"]!.DeepClone()))));
        }
        Assert.Empty(errors);
    }

    /// <summary>Every selector in a service's foyer.json finds something on one of its pages, so none can be mistyped or left behind unseen.</summary>
    [Fact]
    public async Task Every_selector_finds_something()
    {
        Assert.NotEmpty(Services.All);
        await using var context = await _edge.Browser.NewContextAsync();
        var lost = new List<string>();
        foreach (var s in Services.All.Where(s => s.Player.Count > 0))
        {
            var left = s.Player.SelectMany(p => p.Value.Split(',')).Distinct().ToList();
            foreach (var f in Directory.Exists(Path.Combine(Folder, s.Id)) ? Directory.GetFiles(Path.Combine(Folder, s.Id)) : [])
            {
                var page = await context.NewPageAsync();
                await page.SetContentAsync(File.ReadAllText(f), new() { WaitUntil = WaitUntilState.DOMContentLoaded }); // its scripts run too, for what is in web components
                left = [.. await page.EvaluateAsync<string[]>("all => { const within = r => [r, ...[...r.querySelectorAll('*')].filter(e => e.shadowRoot).flatMap(e => within(e.shadowRoot))]; return all.filter(s => !within(document).some(r => r.querySelector(s))); }", left)];
                await page.CloseAsync();
            }
            lost.AddRange(left.Select(l => $"{s.Id}: {l}"));
        }
        Assert.Empty(lost);
    }
}
