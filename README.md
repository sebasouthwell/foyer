# Foyer

A Windows entertainment centre: your streaming services behind one search box, with saved titles, episode lists, a
built-in browser, a phone remote and a local playback API. Built with .NET 8, WPF and WebView2.

A short tour runs the first time it opens. Then sign in to each service from Settings.

## Keys
| Key | Does |
|---|---|
| Ctrl+K | Search films, TV shows or the web; a web address opens it |
| Ctrl+1 to 8, Ctrl+9 | Go to a service in the order shown, then the browser |
| Ctrl+H | Home |
| Ctrl+D | Save what is on screen |
| Ctrl+T / Ctrl+W | New / close browser tab |
| F11 | Full screen |
| Arrows, Enter | Move around posters and open one |
| Esc | Leave search and go back to what you were watching |

## Local API
`http://127.0.0.1:38470`, this PC only. Send the token from Settings as `X-Foyer-Token`. Bodies are JSON.

| Call | Body |
|---|---|
| GET `/v1/status`, `/v1/favourites`, `/v1/recent`, `/v1/episodes?q=<show key>`, `/v1/search?q=` | |
| POST `/v1/play` `/pause` `/toggle` `/skip` `/next` `/home` | |
| POST `/v1/seek` | `{"by": -10}` or `{"to": 600}` (seconds) |
| POST `/v1/volume`, `/v1/mute`, `/v1/rate` | `{"level": 0.5}`, `{"on": true}`, `{"rate": 0.75}` |
| POST `/v1/fullscreen` | `{"on": true}`, or nothing to switch |
| POST `/v1/browse` | `{"kind": "film", "service": "netflix", "q": "…", "count": 40}`, all optional; without `q` it lists what is popular |
| POST `/v1/favourite`, `/v1/forget` | `{"key": "<title key>"}`: save or unsave, and remove from recent |
| GET or POST `/v1/options` | Everyday options |
| POST `/v1/panel` | `{"name": "teleparty"}` or another extension module; nothing closes it |
| POST `/v1/open` | `{"service": "netflix"}`, `{"url": "https://…"}` or `{"key": "<title key>", "play": true}`; `play` also presses the page's Play button |

Modules can add calls of their own; see their README files.

## Screen and sound
`src/Control/Outputs.cs` lists the PC's screens and sound outputs (`GET /v1/outputs`, `POST /v1/output` with `screen` or `sound`). Sound uses the setting behind Windows' Volume mixer, which has no public interface; Windows keeps it by program, so it is cleared when Foyer closes.

## Phone remote
Press the phone button near the bottom of the left rail, scan the code with a phone on the same network, press Ask for control, and type the code shown on the PC.
`RemoteServer.cs` answers private addresses only, over plain HTTP, and offers browsing, saving, playback and everyday options. Web links, sign-ins, tokens, folders and paired devices stay on the PC (`_allowed` in `RemoteServer.cs`, `PhoneSwitches` in `MainWindow.Api.cs`).
Its sections match the PC: Home, Films, TV and Options, plus a tab for any module with titles of its own. "Watch on this phone instead" links to the service itself, so it uses the phone's own app or sign-in. `ui/series.js` is shared by both.
While the PC plays, the remote plays a silent track so that the phone shows its lock-screen controls (play, pause, skip back and forward, position). The switch is under the controls.
Stop (`POST /v1/stop`) ends what is playing, closes its tab or takes the service back to its front page, and shows Foyer's home screen.
The arrow pad (`POST /v1/key`, `POST /v1/type`) moves around Foyer's own screens and types into its search. Over a service the arrows only skip and change the volume, so nothing on a service's page can be pressed.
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

### Add from GitHub, and sharing what you make
Settings > Add from GitHub takes the address of a repository laid out like this project:

| In the repository | What it is |
|---|---|
| `services/<id>/` | A service: `foyer.json`, with `player.js` and `episodes.js` if it needs them |
| `modules/<id>/` | A module or extension: `foyer.json`, one built `.dll`, and `ui/` |

`powershell -File tools\pack-module.ps1 -Out <empty folder> -Take <module>` makes such a folder from a module here, ready to upload as a repository.
Foyer shows what a repository holds before anything is added, and nothing of it runs until Foyer is opened again. **A module is a program with the same access to the PC as the person using it, and Foyer cannot tell a good one from a bad one**, so add only those from people you trust.
It never updates by itself. A service cannot take over a site that Foyer already has. Imports are kept in `imports\` in the data folder (`src/Modules/Imports.cs`).

### Private values
`local.json`, beside `Foyer.csproj`, can give modules' settings a first value on your own PC, such as an address or a folder:
`{ "someSetting": "value" }`. It is in `.gitignore`, as is `private.json`, which is for the tool below.

### Make a copy to share
`powershell -File tools\export-public.ps1 -Out <empty folder> [-Without <modules or services>]` copies the project without private files and
without what you name, searches the copy for private words and checks that it builds. It publishes nothing. `private.json` can
hold the usual choices: `{ "without": ["name"], "words": ["my-domain"] }`.

## Your data
The project holds no accounts and no data. Everyone who runs Foyer signs in to their own services, and what Foyer keeps (sign-ins, favourites, history, lists, tokens) stays in their own Windows profile, in `%LOCALAPPDATA%\Foyer`, never in this folder. Foyer has no server of its own.
What goes out: searches and title names to JustWatch, IMDb ids to Wikidata, and a country check to Cloudflare.

## Good to know
- WebView2 is used because it carries the DRM the services need.
- `src/Titles/Catalogue.cs` uses JustWatch's unofficial API: personal, non-commercial use only, and it can change without notice.
- `SeriesFinder.cs` groups results using Wikidata (IMDb ids from the results are sent to it), cached for 30 days in `series.json`.
- `Whereabouts.cs` asks Cloudflare's public trace page which country the PC appears to be in, so the catalogue follows a VPN. Settings can fix a country instead.
- Popular lists and episode lists are kept in `catalogue.json`; searches are not.
- Only one page is heard at a time: leaving a page mutes and pauses it, even if it was still loading. Browser tabs, and services marked `Audio`, carry on while Foyer's own screens are showing.
- An extension panel that Edge blocks, as can happen on a cold start, is tried again by itself (`PreparePanel`).
- The WebView2 control closes its parent window when a page calls `window.close()`. The `Closing` handler vetoes that; do not remove it.
- Module settings are kept in `library.json` beside Foyer's own (`Settings.More`), so removing a module loses nothing if it comes back.
- Data: `%LOCALAPPDATA%\Foyer` (`library.json` holds favourites, settings and the API token; `browser\` holds sign-ins; `foyer.log`).

## Build
You need Windows 10 or 11, the [.NET 8 SDK](https://dotnet.microsoft.com/download/dotnet/8.0) and the WebView2 Runtime, which Windows 11 already has.

`dotnet publish -c Release -o dist` (close Foyer first), then run `dist\Foyer.exe`. After deleting a service or module, delete `dist\services` and `dist\ui` before publishing.
For testing, `FOYER_DATA` picks another data folder and `FOYER_DEBUG_PORT` opens a debug port.

## Licence
Foyer's code is under the [MIT licence](LICENSE). The fonts in `ui/fonts` have their own licences beside them.
The film and TV data comes from JustWatch's unofficial API, which is for personal, non-commercial use only; the code's licence does not change that.
Foyer is not connected with or endorsed by any of the services it opens, and you need your own subscription to each.
