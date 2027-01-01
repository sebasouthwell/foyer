# Tests
`dotnet test tests` runs them all in about a minute. They need Windows with Edge, no accounts and no internet, and they use a data folder of their own. GitHub runs them for every push and pull request, and `tools/release.ps1` before it makes a release.

| File | Checks |
|---|---|
| `TitleTests.cs` | Which film or show a name on a page means, and that a doubtful one matches nothing |
| `TogetherTests.cs` | The other titles in a series or franchise: which are kept, and in what order |
| `WatchedTests.cs` | Which addresses may not replace a page that is playing something |
| `PairingTests.cs` | The phone remote: codes, wrong codes, refusals, and that nothing answers before pairing |
| `ImportTests.cs` | Apps added from GitHub or a file: how they may be packed, and what is refused |
| `ExtrasTests.cs` | The list of optional extras, and the virtual cinema's rules: walls, steps, seats, doors, switches and darts |
| `WordTests.cs` | That every text is in `languages/en.json`, French is complete, and `{0}` is where it should be. `tools/words.ps1` brings the files up to date |
| `YouTubeTests.cs` | Pasted links: which are videos, and what they open; and what YouTube's search answers |
| `PageTests.cs` | Buttons, players, episodes, profile questions and rows on the pages in `pages/` |

## Pages
`pages/<service>/<name>.html` is a page cut down to the parts that Foyer looks at. The test opens it at its real address, so scripts behave as they do there, and nothing is fetched. The names in them are made up. **They show when a change to Foyer breaks something, not when a service has changed its site**: then the page here has to be changed too.

To add one, open the real page in Edge's developer tools and copy the elements that matter: the button, what is around it, and anything it could be mistaken for. Take out names, pictures, addresses with ids in them and everything about the account. Then:

- Give what can be pressed a `data-is="name"`. Presses are noted by it, and links lead nowhere.
- `<video data-length="3000" data-at="60">` plays without a file.
- Give a button found by a selector words that are not English, as many people see it: English ones Foyer also knows by their words, and the test would pass with a broken selector. One that is not needed can be `hidden`, but every selector in a `foyer.json` has to find something on some page.
- Say what should happen in `<script type="application/json" id="expect">`, with `url` and any of:

| Key | Means |
|---|---|
| `start` | What pressing Play from Foyer presses; `null` for nothing |
| `skip` | What the skip button presses |
| `auto` | What Foyer presses by itself with all skipping switched on |
| `title` | What the page is about |
| `reopen` | What Play presses once the stream was closed during a pause, which `#closed` on the page stands for |
| `length`, `position`, `note` | What the player says |
| `advert`, `break` | Whether what plays counts as an advert, and whether a video of 30 seconds that comes after it does |
| `real` | What is pressed as a key when a person asks to skip, where the site takes it from nobody else |
| `subtitles`, `audio` | What there is to choose. The last one is then chosen |
| `episode` | `season` and `title` to look for, and what it should `press` in the end |
| `ask` | The question about a profile or PIN |
| `rows` | The names read from its rows, by kind; only for a page in `modules/service-lists/ui/sites.json` |
