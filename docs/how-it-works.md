# Foyer: how it works

Foyer is a Windows app that puts several streaming services and a web browser behind one home screen and one search box. A phone on the same network can browse and control it.

## What it does

| Area | What you get |
| --- | --- |
| Services | Netflix, Prime Video, Disney+, Crunchyroll, BBC iPlayer, ITVX, Channel 4; and YouTube by pasting a link |
| Search | One search across films, TV shows and the web, with results grouped by series |
| Home | Saved titles, recently opened titles, popular titles, and each service’s own lists |
| Episodes | Seasons and episodes listed in Foyer, with a resume option |
| Playback | Play, pause, skip, volume, speed, full screen and skip-ad buttons |
| Add-ons | RemFluent and Teleparty, each in a side panel |
| Watch together | Parties with friends who have Foyer, connected directly, with chat on the PC and the phone |
| Phone remote | Browsing, controls, arrow pad, lock-screen buttons and a choice of screen or sound output |

Foyer plays nothing itself. Each service runs in its own page, under your own sign-in and subscription.

## How the parts fit together

*Diagram: Everything goes through the Foyer app on the PC (How Foyer's parts fit together)*

Foyer on the PC · Home, search, settings\
Phone remote · Home network, paired by code\
Local API · This PC only, needs a token\
Foyer app · Opens pages, controls the player, matches titles, keeps lists up to date\
Services · Your own sign-ins\
Storage on this PC · Favourites, lists, episodes\
Online catalogue · JustWatch and Wikidata

The PC screens, the phone and the local API all ask the same app to act, so they show the same titles and control the same player.

## Using it on the PC

Open Foyer from the Start menu or desktop shortcut. The first time, a short welcome tour points out each area; Its first screen offers Foyer’s languages, English and French; Settings > Look and the phone’s Options change it later. Settings can show the tour again. Then sign in to each service from Settings, at the bottom of the left rail.

When a row is too long for the window, the arrows at its ends move along it and go round at the last title. **Show all** opens the row as a grid.

| Key | Does |
| --- | --- |
| Ctrl+K | Search films, TV shows or the web |
| Ctrl+1 to 8, then Ctrl+9 | Go to a service, then the browser |
| Ctrl+H | Home |
| Ctrl+D | Save what is on screen |
| Ctrl+T, Ctrl+W | Open or close a browser tab |
| F11 | Full screen |
| Arrows, Enter | Move around the posters and open one |
| Esc | Leave search |

An Xbox, DualShock 4 or DualSense controller does the same from the sofa: the D-pad or left stick moves, A opens, B goes back, Y searches with an on-screen keyboard, and the right stick is a mouse pointer. Settings lists every button.

Settings > About Foyer shows the version. An installed copy looks for a newer one once a day, puts a dot on Settings, and has an **Update** button that installs it and opens Foyer again.

## Using it from a phone

1. On the PC, press the phone button near the bottom of the left rail. Its panel opens beside whatever is playing.
2. Scan the code with a phone on the same network, or type the address under it.
3. Press **Ask for control**, then type the six-digit code from the PC. It lasts 60 seconds and allows five tries.

The phone has Home, Films, TV and Options. **Watch on this phone instead** links to the service itself. The arrow pad moves around Foyer’s own screens; over a service it only skips and changes the volume.

On an iPhone, open the `.local` address in Safari, choose Share, then Add to Home Screen, and pair inside that app.

## What is stored and how it updates

Foyer shows its stored copy at once, then updates it in the background. The rows from your services are off until you switch them on, at the first start or in Settings > Search and history. Switching them off deletes what was read.

| Row | How it changes |
| --- | --- |
| Keep watching | Follows the service, so finished shows leave it |
| Hot in the UK | Replaced when a new chart is read; the last one stays if none is found, labelled “lately” after two days |
| Watched before | New titles go on top; up to 200 are kept for each service |
| Recommended for you | New titles are added to earlier ones; up to 60 are kept for each service |
| Popular films and TV | Refreshed from the catalogue; the stored copy is used if it cannot be reached |

- **Quick update:** about four times a day, and within about ten minutes of watching something. It stops once it has the changing rows and looks up only titles it has not met.
- **Full read:** the first time, then once a week.
- **When it waits:** nothing is read while something is playing. Foyer presses nothing on the services’ pages.
- **By country:** lists are stored separately for each country, so a VPN change does not lose them.

Everything is in `%LOCALAPPDATA%\Foyer`:

| File or folder | Holds |
| --- | --- |
| `library.json` | Favourites, recent titles, settings and the local API token |
| `lists.json` | Lists read from the services |
| `catalogue.json` | Popular titles and episode lists; searches are not stored |
| `series.json` | Series groupings, kept for 30 days |
| `browser\` | Service sign-ins |
| `foyer.log` | Errors and update notes |

## Privacy and access

- The phone remote answers private network addresses only and needs a paired phone. It uses plain HTTP, so use it on a network you trust.
- Web links, sign-ins, tokens, folders and paired devices can be managed only on the PC.
- The local API answers this PC only and needs a token.

| Outside source | Used for |
| --- | --- |
| JustWatch (unofficial API) | Titles, posters, episodes and links; receives searches and the title names being matched |
| Wikidata | Grouping titles into series; receives IMDb ids |
| Cloudflare trace page | Finding which country the PC appears to be in |
| The services' own sites | Their icons, kept on this PC |
| YouTube's API | Videos for a search your services have nothing for, only with a key of your own; receives the search. Pictures of videos come from `i.ytimg.com` |
| GitHub | The latest version of Foyer and of apps added from there, once a day, which can be turned off; and the installer when you press Update |

## Local API

The address is `http://127.0.0.1:38470`. Send the token from Settings as the `X-Foyer-Token` header, and JSON bodies.

| Call | Does |
| --- | --- |
| `GET /v1/status` | What is playing |
| `GET /v1/search?q=` | Search |
| `GET /v1/favourites`, `/v1/recent`, `/v1/lists` | Stored lists |
| `POST /v1/open` | Open a service, web address or title; add `"play": true` to start it |
| `POST /v1/play`, `/pause`, `/toggle`, `/next`, `/previous`, `/skip`, `/stop` | Control playback |
| `POST /v1/seek`, `/volume`, `/mute`, `/rate`, `/fullscreen` | Adjust playback |
| `POST /v1/output` | Choose the screen or sound output |

The project’s `README.md` has every call and its body.

## Changing it

Foyer is a C# app on .NET 8, using WPF and WebView2, the Edge engine. Close Foyer, then build with `dotnet publish -c Release -o dist`.

| File | Does |
| --- | --- |
| `src/` | The app itself: Core, Modules, Titles, Control and Window |
| `ui/` | Foyer’s own screens; the phone’s are in `ui/remote/` |
| `ui/player.js` | Player controls and skip buttons on every page |
| `src/Titles/Catalogue.cs`, `SeriesFinder.cs` | Titles, links and series |
| `services/`, `foyer.json` | One folder for each streaming service, with its addresses and player buttons |
| `src/Control/RemoteServer.cs`, `LocalApi.cs` | Phone remote and local API |
| `modules/` | Optional features, each in its own folder |
| `languages/` | Every text in each language. The README says how to add one |

Each folder in `modules/` and `services/` stands alone: delete it, build again, and Foyer runs without it. The README explains how to add a service (mostly one `foyer.json`) or a module. Every app declares itself in `foyer.json`, following `docs/app-standard.md`, and Foyer checks it each time it starts.

Settings > Add from GitHub adds a service or module from a repository. Foyer shows what it declares first. A module is a program, so add only those from people you trust.

To share the project, `tools\export-public.ps1` makes a clean copy. It leaves out private files and any module you name, searches the copy for private words and checks that it builds. It publishes nothing.

## Known limits

- A service that redesigns its pages can break its list reading or skip buttons until Foyer is updated.
- JustWatch’s API is unofficial, for personal, non-commercial use, and can change without notice.
- Titles that cannot be matched with confidence are left out of the lists.
- The phone app has no offline mode.
- Titles of films and shows are the ones of the English catalogue in every language, because playback is matched by them.
- Not yet confirmed on real devices: iPhone lock-screen controls, the home-screen app and the “Watch on this phone” links.
