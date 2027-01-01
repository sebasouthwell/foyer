# Foyer

A Windows entertainment centre: your streaming services behind one search box, with saved titles, episode lists, a
built-in browser, a phone remote and a local playback API. Built with .NET 8, WPF and WebView2.

![Foyer's home screen: a film's details at the top, with saved and popular titles below](https://github.com/sebasouthwell/foyer/raw/screenshots/home.jpg)

> **Not affiliated.** Foyer is an independent, unofficial project. It is not affiliated with, endorsed by, sponsored by or connected to Netflix, Amazon Prime Video, Disney+, Crunchyroll, the BBC, ITV, Channel 4, YouTube, Google, JustWatch, RemFluent, Teleparty, or any other service or company named here. All names and trademarks belong to their owners. You need your own account or subscription for each service, and its own terms apply.

## What it does
- **One search** for films and shows across your services, with series grouped together.
- **Episode lists** in Foyer itself, saved titles, and what you were watching.
- **A phone remote** on your home network: play, search, volume, and arrow buttons for moving around.
- **Watch together** with friends who have Foyer, with chat on the PC and the phone. No account or server: see below.
- **YouTube** by pasting a link, or in search when your services do not have it. Searching it needs a free key of your own.
- **A virtual cinema**, if you want it: a 3D place to walk around in with your party and watch on its screen. It is a separate small download.
- **Skins** for the PC and the phone together, and game controller support.
- **Browser extensions** from Chrome or Edge, with their menus beside the page.

| Search | Episodes |
|---|---|
| ![Search results grouped by series](https://github.com/sebasouthwell/foyer/raw/screenshots/search.jpg) | ![A show's episode list](https://github.com/sebasouthwell/foyer/raw/screenshots/episodes.jpg) |
| **Skins** | **Settings** |
| ![The Night rain skin with the skin picker open](https://github.com/sebasouthwell/foyer/raw/screenshots/skins.jpg) | ![Settings, on the Look tab](https://github.com/sebasouthwell/foyer/raw/screenshots/settings.jpg) |

<img src="https://github.com/sebasouthwell/foyer/raw/screenshots/phone.jpg" width="260" alt="The phone remote's home page">

<sub>Posters and stills in these pictures belong to their owners. They are not part of Foyer; it loads them from the film and TV data while it runs. To have a picture taken down, open an issue.</sub>

## Install
Download `Foyer-Setup-<version>.exe` from [the latest release](https://github.com/sebasouthwell/foyer/releases/latest) and run it. It needs Windows 10 or 11, and no administrator. To uninstall, use Windows' list of installed apps, or run the installer again and choose Uninstall; it asks whether to delete your sign-ins and settings as well.
The installer is not signed, so Windows may say it does not know it: choose More info, then Run anyway. Each release page shows the file's SHA-256, to check it by.

Foyer looks for a newer version once a day and shows a small bell beside the window buttons when there is one. **Update** there downloads it, checks it against GitHub's fingerprint, and opens Foyer again. Nothing is installed until you press it. What has changed is in [CHANGELOG.md](CHANGELOG.md).

A short tour runs the first time it opens. It asks for your language, which skin you like, which services you use, and whether Foyer may bring in lists from them. Then sign in to each service from Settings.

## Watch together
Press the people button in the side menu, start a party and send a friend the code. What the host opens then opens for everyone, on their own account, and playing, pausing and skipping are shared. Joining, people say which of the host's services they have, and search then shows what all have. A video on another website can be shared as well, after a question on both sides. Whoever leaves keeps watching.

The PCs connect to each other, so the people you invite can see your internet address. Public [Nostr](https://nostr.com) relays run by volunteers (`nos.lol` first, others as spares) help them find each other, and a server of Cloudflare's (`stun.cloudflare.com`) tells each PC its own address. They see your address too, but not your chat or what you watch, which never pass through them. Some strict networks allow no direct connection.

To leave relays out altogether, choose **Foyer code** when you start a party: each friend gets a code of their own, by any messenger, and sends one back. Only Cloudflare's server is still asked for your address. Either kind of party can have a password. GIFs need a free GIPHY key of your own.

## Virtual cinema
An optional extra, which Foyer downloads only when you press **Get it** in Settings > Extras. Press the seat in the side menu and go in: there is a lobby, a screen with seats, and an arena with foam blasters. What you open in Foyer plays on the screen. The bar under it has play, pause, 10 seconds back or on, and the time: look at it and click. You can go in alone, and the arena has targets for practice. If you are in a Watch together party, everyone in it who has the extra can come in, and you see each other walk, sit, wave emoji and talk. The doors open, every room has a light switch with a dimmer, and there is popcorn at the counter to eat or throw. The posters in the lobby are those of what is playing. M shows the keys.

It needs a graphics card that can draw in 3D. Films with copy protection cannot lean with the view, so they stay upright behind the screen's edges. How it works is in [extras/virtual-cinema](extras/virtual-cinema/README.md).

## Keys
| Key | Does |
|---|---|
| Ctrl+K | Search films, TV shows or the web; a web address opens it |
| Ctrl+1 to 8, Ctrl+9 | Go to a service in the order shown, then the browser |
| Ctrl+H | Home |
| Ctrl+F | Search, in Settings |
| Ctrl+D | Save what is on screen |
| Ctrl+T / Ctrl+W | New / close browser tab |
| F11 | Full screen |
| Arrows, Enter | Move around posters and open one |
| Esc | Leave search and go back to what you were watching |

## Game controller
Xbox, DualShock 4 and DualSense controllers work by USB or Bluetooth, only while Foyer is the window in front. Settings shows which is connected and turns this off.

| Button (Xbox / PlayStation) | On Foyer's screens | Over a player |
|---|---|---|
| D-pad or left stick | Move | Skip 10 seconds, change the volume |
| A / Cross | Open | Play or pause |
| B / Circle | Back | Back to Foyer |
| X / Square | Save | Skip the intro or ad |
| Y / Triangle | Search, with an on-screen keyboard | Full screen |
| LB, RB / L1, R1 | Change the filter | Previous or next episode |
| Menu / Options | Play or pause | Play or pause |
| View / Create | Back to what was open | Back to Foyer |
| Right stick | A mouse pointer; A clicks | The same |

If Steam is set to turn the controller into a mouse on the desktop, each press can count twice; turn that off in Steam.

## Local API
`http://127.0.0.1:38470`, this PC only. Send the token from Settings as `X-Foyer-Token`. Bodies are JSON.

| Call | Body |
|---|---|
| GET `/v1/status`, `/v1/favourites`, `/v1/recent`, `/v1/episodes?q=<show key>`, `/v1/together?q=<key>` (others in its series), `/v1/search?q=` | |
| POST `/v1/play` `/pause` `/toggle` `/skip` `/next` `/previous` `/home` | |
| POST `/v1/seek` | `{"by": -10}` or `{"to": 600}` (seconds) |
| POST `/v1/volume`, `/v1/mute`, `/v1/rate` | `{"level": 0.5}`, `{"on": true}`, `{"rate": 0.75}` |
| POST `/v1/fullscreen` | `{"on": true}`, or nothing to switch |
| POST `/v1/browse` | `{"kind": "film", "service": "netflix", "q": "…", "count": 40}`, all optional; without `q` it lists what is popular |
| POST `/v1/favourite`, `/v1/forget` | `{"key": "<title key>"}`: save or unsave, and remove from recent |
| GET or POST `/v1/options` | Everyday options |
| POST `/v1/panel` | `{"name": "teleparty"}` or another extension module; nothing closes it |
| GET `/v1/videos?q=` | Videos on YouTube, with your own key in Settings |
| POST `/v1/watch` | `{"link": "https://youtu.be/…"}`: play a YouTube video |
| POST `/v1/open` | `{"service": "netflix"}`, `{"url": "https://…"}` or `{"key": "<title key>", "play": true}`; `play` also presses the page's Play button |

Modules can add calls of their own; see their README files.

### Links
A link that starts with `foyer://` opens Foyer at a film or show, from a browser, a shortcut or a script (`start foyer://title/tm166964`). Titles go by their [JustWatch](https://www.justwatch.com) id or page.

| Link | Opens |
|---|---|
| `foyer://www.justwatch.com/uk/movie/dune` | The title of that JustWatch page: its address with `foyer` in place of `https`. A series shows its episodes, and a season's page that season |
| `foyer://title/tm166964` | A film, by its id |
| `foyer://title/ts55668/s1e2` | A series, at that episode |
| `foyer://search/blade%20runner` | A search |

The title is shown in Foyer, ready to press Play. Add `?play=yes` to start it, and `&service=netflix` to choose where. Any website can carry a link, so they can do nothing else, and your browser asks before it opens Foyer. Settings > Playing switches them off.

## Screen and sound
`src/Control/Outputs.cs` lists the PC's screens and sound outputs (`GET /v1/outputs`, `POST /v1/output` with `screen` or `sound`). Sound uses the setting behind Windows' Volume mixer, which has no public interface; Windows keeps it by program, so it is cleared when Foyer closes.

**Known issue:** Windows plays some protected video, on Channel 4 for example, from a program of its own (`mfpmp.exe`). Up to 1.0.6 Foyer does not move that sound. From 1.0.7 it tries to, but this has not been confirmed. If you hear nothing, choose the same output in Windows too.

## Phone remote
Press the phone button near the bottom of the left rail, scan the code with a phone on the same network, press Ask for control, and type the code shown on the PC.
`RemoteServer.cs` answers private addresses only, over plain HTTP, and offers browsing, saving, playback and everyday options. Web links, sign-ins, tokens, folders and paired devices stay on the PC (`_allowed` in `RemoteServer.cs`, `PhoneSwitches` in `MainWindow.Api.cs`).
Its sections match the PC: Home, Films, TV and Options, plus a tab for any module with titles of its own. "Watch on this phone instead" links to the service itself, so it uses the phone's own app or sign-in. `ui/series.js` is shared by both.
While the PC plays, the remote plays a silent track so that the phone shows its lock-screen controls (play, pause, skip back and forward, position). The switch is under the controls.
Stop (`POST /v1/stop`) ends what is playing, closes its tab or takes the service back to its front page, and shows Foyer's home screen.
The arrow pad (`POST /v1/key`, `POST /v1/type`) moves around Foyer's own screens and types into its search. Over a service the arrows only skip and change the volume, so they cannot press anything on a service's page.

When a service asks who is watching or for a profile's PIN, `GET /v1/status` has it as `ask`, and `POST /v1/answer` with its `id` and a `choice` (counted from 0) or a `pin` answers it. The PIN is typed into the page and is not saved or logged. `GET /v1/subtitles` lists the subtitles of what is playing, and `POST /v1/subtitles` with a `choice` (counted from 0) and its `name` picks one. `/v1/audio` does the same for the spoken language. `GET /v1/panels` holds what modules show on the phone, such as a chat; `POST` an `id` with a `button` or `text` to use one.

Like everything the phone sends, a PIN crosses your home network unencrypted.
To keep it as an app on an iPhone: open the `.local` address in Safari, Share, Add to Home Screen, then pair inside the app. There is no offline mode, since service workers need HTTPS.
Codes last 60 seconds and allow five tries. Set `FOYER_REMOTE_LOOPBACK=1` when testing so nothing is exposed.

## How the code is laid out
| Folder | Holds |
|---|---|
| `services/` | One folder for each streaming service, mostly just a `foyer.json`. No code needed |
| `modules/` | Optional features. Each folder stands alone: delete it, build, and Foyer runs without it |
| `src/Core` | Titles, settings, services, one live page (`View`) |
| `src/Modules` | What a module is (`Module`), the shared part of browser extensions (`ExtensionModule`), and what Foyer offers them (`IHost`) |
| `src/Titles` | The film and TV catalogue, grouping by series, which country the PC appears to be in |
| `src/Control` | Local API, phone remote, screens and sound |
| `src/Window` | The main window, one file for each job: `Views`, `Opening`, `Playback`, `Layout`, `Search`, `Watching`, `Panels`, `Settings`, `Messages`, `Api`, `Country`, `Outputs`, and `Host`, the only one that deals with modules |
| `extras/` | Optional parts that are not in the installer. `tools/pack-extras.ps1` packs them for a release |
| `languages/` | Every text Foyer shows, one file for each language |
| `ui/` | Foyer's own screens. `app.js` the main one, `welcome.js` the tour, `phone-panel.js`, `modules.js` the hooks for modules, `player.js` runs in every page that is opened, `remote/` the phone page |

### Every app declares itself
Each folder in `services/` and `modules/` has a `foyer.json` that says what it is, what it uses and which version of the standard it follows. The whole standard is in [docs/app-standard.md](docs/app-standard.md), with a schema for editors beside it. Foyer's own apps follow it too.

### Add a service
Copy a folder in `services/`, rename it, and change its `foyer.json`. `packages` are JustWatch's codes, which put it in the catalogue; `search` is the
address of its search page; `player` holds CSS selectors for its buttons. A player that needs code of its own can have a `player.js` (see `SITES` in `ui/player.js`).

### Add a module
1. Make `modules/<id>/` with a `foyer.json` and a class that derives from `Module`. Override only what you need: API calls, services, titles for search, or things that happen (`ServiceOpened`, `Watched` and so on).
2. For screens, add `ui/pc.js` and `ui/phone.js` that call `addModule('<id>', {...})`. `ui/modules.js` lists what it may hold: rows, settings, a tab, a stop on the tour.
3. Use `Host` to reach Foyer. If something is missing there, add it to `IHost` rather than reaching into the window.

A browser extension is less work: derive from `ExtensionModule` and say where its folder is and which page is its panel. The
rail button, the switches and the phone's options come with it. `modules/teleparty` is an example.

### Add a skin

The paintbrush on the left rail (and on the phone's home screen) changes the skin. A new one is a folder in `skins/` with a `foyer.json`; "Skins" in `docs/app-standard.md` lists what it can change. Settings > Add apps and skins takes one from GitHub, a `.zip`, or a folder's `foyer.json`, and it can be worn at once.

### Add a language
Foyer comes in English and French. Another language is one file, `languages/<code>.json`, with the English text on the left and yours on the right:
```json
{ "language": "Deutsch", "words": { "Close": "Schließen", "Version {0} is out": "Version {0} ist da" } }
```
- Make the file with its own name in `language` and an empty `words`, then run `tools\words.ps1`: it fills in every text there is, with `""` for what is still to be written. `{0}` and `{1}` stand for names and numbers, and may go anywhere in the sentence.
- A text you leave out or empty stays in English, so an unfinished language works too.
- To try one without building, put the file in `%LOCALAPPDATA%\Foyer\languages` and open Foyer again. It appears in Settings > Look. A file there with the code of a language that Foyer has changes only the texts in it.

In the code, `say('Close')` and ``say`Version ${v} is out` `` look a text up on the screens, `Say("Close")` and `Say($"Version {v} is out")` in C#. Run `tools\words.ps1` after changing one; the tests fail if the lists are behind or the French is incomplete. The descriptions of films and shows are asked for in Foyer's language. Titles stay as they are in the English catalogue, because what plays on a service is matched by them.

### Add from GitHub, and sharing what you make
Settings > Extras adds Chromium extensions: ones already in Chrome, Edge or Brave, or a `.crx`, a `.zip` or an unpacked folder. Foyer shows what one can do before adding it, keeps its own copy in the data folder, and opens its menu beside the page. Foyer's own screens run in a separate browser profile, out of reach of extensions. Extensions that need a full browser (native programs, tab groups, permission prompts) may not work, and Manifest V2 ones do not.

Settings > Add from GitHub takes the address of a repository laid out like this project:

| In the repository | What it is |
|---|---|
| `services/<id>/` | A service: `foyer.json`, with `player.js` and `episodes.js` if it needs them |
| `modules/<id>/` | A module or extension: `foyer.json`, one built `.dll`, and `ui/` |

`powershell -File tools\pack-module.ps1 -Out <empty folder> -Take <module>` makes such a folder from a module here, ready to upload as a repository.
Foyer shows what a repository holds before anything is added, and nothing of it runs until Foyer is opened again. **A module is a program with the same access to the PC as the person using it, and Foyer cannot tell a good one from a bad one**, so add only those from people you trust.
It never updates by itself: Settings says when there is a newer version, and you choose. Updating Foyer leaves everything you added alone. Each app has a version, and can name the oldest Foyer it `needs`. A service cannot take over a site that Foyer already has. Imports are kept in `imports\` in the data folder (`src/Modules/Imports.cs`).

### Private values
`local.json`, beside `Foyer.csproj`, can give modules' settings a first value on your own PC, such as an address or a folder:
`{ "someSetting": "value" }`. It is in `.gitignore`, as is `private.json`, which is for the tool below.

### Make a copy to share
`powershell -File tools\export-public.ps1 -Out <empty folder> [-Without <modules or services>]` copies the project without private files and
without what you name, searches the copy for private words and checks that it builds. It publishes nothing. `private.json` can
hold the usual choices: `{ "without": ["name"], "words": ["my-domain"] }`.

## Your data
The project holds no accounts and no data. Everyone who runs Foyer signs in to their own services, and what Foyer keeps (sign-ins, favourites, history, lists, tokens) stays in their own Windows profile, in `%LOCALAPPDATA%\Foyer`, never in this folder. Foyer has no server of its own.
What goes out: searches and title names to JustWatch, IMDb ids to Wikidata, a country check to Cloudflare, each service's front page and icon from its own site, and once a day a request to GitHub for the latest version of Foyer and of anything you added from there, which can be turned off.

## Good to know
- WebView2 is used because it carries the DRM the services need.
- `src/Titles/Catalogue.cs` uses JustWatch's unofficial API: personal, non-commercial use only, and it can change without notice.
- `SeriesFinder.cs` groups results using Wikidata (IMDb ids from the results are sent to it), kept for 30 days in `series.json`.
- `Whereabouts.cs` asks Cloudflare's public trace page which country the PC appears to be in, so the catalogue follows a VPN. Settings can fix a country instead.
- Popular lists and episode lists are kept in `catalogue.json`; searches are not.
- Only one page is heard at a time: leaving a page mutes and pauses it, even if it was still loading. Browser tabs, and services marked `Audio`, carry on while Foyer's own screens are showing.
- An extension panel that Edge blocks, as can happen on a cold start, is tried again by itself (`PreparePanel`).
- The WebView2 control closes its parent window when a page calls `window.close()`. The `Closing` handler vetoes that; do not remove it.
- Module settings are kept in `library.json` beside Foyer's own (`Settings.More`), so removing a module loses nothing if it comes back.
- Data: `%LOCALAPPDATA%\Foyer` (`library.json` holds favourites, settings and the API token; `browser\` holds sign-ins; `foyer.log`).

## Tests
`dotnet test tests` checks title matching, phone pairing, what may be added from GitHub, Foyer's texts, and the buttons on saved pages of each service. GitHub runs it for every push and pull request. [tests/README.md](tests/README.md) says how to add a page.

## Build
You need Windows 10 or 11, the [.NET 8 SDK](https://dotnet.microsoft.com/download/dotnet/8.0) and the WebView2 Runtime, which Windows 11 already has.

`dotnet publish -c Release -o dist` (close Foyer first), then run `dist\Foyer.exe`. After deleting a service or module, delete `dist\services` and `dist\ui` before publishing.
A copy built this way does not update itself; build it again, or use the installer.
For testing, `FOYER_DATA` picks another data folder, `FOYER_GITHUB` a stand-in for GitHub on this PC, `FOYER_PAD` a file that stands in for a controller, and `FOYER_DEBUG_PORT` opens a debug port.

## Make a release
1. Raise `<Version>` in `Foyer.csproj`, the only place it is written, and add what is new to `CHANGELOG.md`.
2. `powershell -File tools\release.ps1 -Out <empty folder>` makes a clean copy, builds it with .NET inside, and makes the installer (`tools/installer.iss`, with Inno Setup from NuGet, which is checked and not installed). Try it.
3. The same again with `-Publish` pushes the copy, tags it `v<version>` and makes the GitHub release with the installer. Needs `git`, and `gh` signed in.

The README's pictures are on a branch of their own, `screenshots`, which only ever has one commit, so a picture that is replaced or removed does not stay in the history. Put the full set in a folder and run `tools\screenshots.ps1 -From <folder>`; it replaces all of them.

Every Foyer that was installed then offers the new version. In a fork, change `<RepositoryUrl>` too, so that it looks at your releases. A copy built with a `private.json` beside it never replaces itself, since the public version would lack its private parts. To let it, pack those parts with `tools\pack-module.ps1`, add them in Settings, and install the public version.

## Licence
Foyer's code is under the [MIT licence](LICENSE). The fonts in `ui/fonts` have their own licences beside them.
The film and TV data comes from JustWatch's unofficial API, which is for personal, non-commercial use only; the code's licence does not change that.
Foyer is not affiliated with, endorsed by or connected to any service, product or company it names. Their names are trademarks of their owners and are used only to say what Foyer opens. No logos, posters or other artwork are part of the program (the README's pictures are kept apart, on the `screenshots` branch): each service's icon comes from its own site to your PC (press it in Settings to use a picture of your own, which stays on that PC), and posters come with the film and TV data.
The installer also contains .NET, WebView2 and QRCoder, each under its own licence, in the `licences` folder beside the program.
