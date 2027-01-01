# The Foyer app standard, version 1

An app for Foyer is a folder that declares itself in a file called `foyer.json`. Foyer's own services and modules follow the
same standard as anyone else's and pass the same checks each time Foyer starts. An app that breaks it is left out, the rest
of Foyer carries on, and `foyer.log` says what to change.

## Four kinds

| Kind | Where | What it is | Code |
|---|---|---|---|
| `service` | `services/<id>/` | A streaming site with a place of its own in the rail | None needed; `player.js` and `episodes.js` if the site needs them |
| `module` | `modules/<id>/` | A feature: a library of its own, rows, settings, commands | A C# class that derives from `Module`, and scripts in `ui/` |
| `extension` | `modules/<id>/` | A browser extension that runs beside the page | A C# class that derives from `ExtensionModule` |

A **skin** (`skins/<id>/`) is only a look, for the PC and the phone together. See "Skins" below.

## foyer.json

```json
{
  "$schema": "../../docs/foyer.schema.json",
  "foyer": 1,
  "id": "mubi",
  "kind": "service",
  "name": "MUBI",
  "version": "1.0.0",
  "description": "Films chosen by MUBI",
  "author": "Your name",
  "uses": ["pages"],
  "service": {
    "order": 45,
    "home": "https://mubi.com/",
    "search": "https://mubi.com/search?query=",
    "hosts": ["mubi.com"],
    "player": { "playFirst": ".play-button" }
  }
}
```

| Field | Needed | Holds |
|---|---|---|
| `foyer` | Yes | The version of this standard: `1` |
| `id` | Yes | The folder's name: small letters, digits and hyphens |
| `kind` | Yes | `service`, `module`, `extension` or `skin` |
| `name` | Yes | What people see, up to 40 characters |
| `version` | Yes | The app's own version, such as `1.2.0` |
| `needs` | No | The oldest version of Foyer it works with, such as `1.2.0`. An older Foyer then says that it should be updated, and leaves the app out until it is |
| `description` | Yes | One line, up to 200 characters |
| `uses` | If any | What it needs or touches: see below |
| `author`, `homepage` | No | Who made it, and a web address about it |
| `service` | For a service | `home` and `hosts` are needed. The rest is described in `foyer.schema.json`. Do not put logos in the folder: Foyer takes the icon from the site itself, and `iconBack` sets the colour behind a see-through one, or `noIcon` keeps to a letter. For a site that says which video plays after the `?` of its address, see `videoIn`, and for one that is used by pasting a link, `pasteLink`; `services/youtube` has both. What its `player.js` may answer is listed at the top of `ui/player.js` |
| `class` | For a module or extension | The class that Foyer starts |
| `settings` | No, modules and extensions only | Settings people may change, with what they start as: `{ "shelfSize": 20 }`. Names are shared by all of Foyer, so use one that is clearly yours |

A field that is not in the standard is an error, so that a typing mistake is found at once. `foyer.schema.json` gives hints and
warnings in editors such as VS Code.

## What an app uses

People see this list before they add an app.

| In `uses` | Means | Checked by Foyer |
|---|---|---|
| `pages` | Runs scripts or presses buttons in the pages people open | Yes |
| `titles` | Adds titles of its own to search and home | Yes |
| `offers` | Adds more places to watch to the catalogue | Yes |
| `phone` | Shows on the phone remote | Yes |
| `localApi` | Adds commands to the local API | Yes |
| `signIns` | Reads pages of services people are signed in to | No, declared only |
| `internet` | Contacts other sites by itself | No, declared only |
| `files` | Reads or writes files on the PC | No, declared only |

"Checked" means that Foyer looks for it through its own hooks and leaves the app out if it is not declared. It is not a sandbox: a module or
extension is a program with the same access to the PC as the person running it. The other three are the author's word.

## A panel on the phone

A module or extension that uses `pages` and `phone` can show something on the phone's playing screen without a phone script. Its `ui/page.js`, which
runs in every page and frame, is one object. Its `phone(page)` is asked every second or so, and gives `null` where it has nothing to show:

```js
({
  phone(page) {
    const box = document.querySelector('#my-chat input'); if (!box) return null;
    return {
      title: 'My chat', empty: 'Nothing yet.',
      lines: [{ who: 'Sam', text: 'Hello' }, { text: 'Alex joined', quiet: true }],       // the last 60 are shown
      buttons: [{ id: 'wave', label: '👋', name: 'Wave' }], press: id => { /* ... */ },   // up to 8; add on: true or false for a switch
      type: { label: 'Say something', button: 'Send', max: 500 }, send: text => { /* ... */ },
    };
  },
})
```

Foyer draws it, as plain text only. `press` and `send` may give `false` to say that it did not work. `page.all(selector)` also looks inside web components.
To control a browser extension that people have added themselves, make a module whose `page.js` works on what that extension puts in the page.
`modules/teleparty` is an example.

## A panel of its own

A module can have a button in the side menu and a panel beside the page: `OwnPanel` in its class says so, and `panel` in `pc.js` draws it. On the phone, `card()` gives something to show under what plays and on the home screen. `PictureSites` names other places the phone may load pictures from. `modules/watch-together` is an example.

## Data between people in a party

In `pc.js`, `modules.get('watch-together').channel('<id>', { receive(from, data), changed(), line(chat) })` lets a module talk to the same module of others in the party. It gives `{ send(data, quick), close(), ids, me, can }`. Data goes only to those who opened the same channel. `quick` is for what is out of date a moment later, and may get lost. At most 90 messages a second and 4000 characters each are passed on. What arrives was written by someone else's PC, so check it. From Foyer 1.3.0.

To run a script on the page on screen, C# uses `Host.OnPage(this, script)`, and the app has `pages` in `uses`. `extras/virtual-cinema` does both.

## Files from the phone, and controllers

`UploadPath` names a path where a paired phone may `PUT` a file in pieces of up to 4 MB; each arrives in `Upload`. `Host.OwnController(this, true)` keeps Foyer from acting on a game controller while a module reads it itself; give it back with `false`. Both are there from Foyer 1.6.0.

## Skins

A skin is data: a `foyer.json` with `"kind": "skin"` and a `skin` part, plus pictures and a font beside it. It has no scripts or style sheets, so it cannot run anything, and only `.png`, `.jpg`, `.webp`, `.woff2`, `.ttf` and `font-licence.txt` are taken from an import. `skins/premiere` is a small example.

| Part of `skin` | What it is |
| --- | --- |
| `colours` | All seven: `night` (window), `wall` (fields), `velvet` (hover), `seam` (lines), `paper` (text), `mist` (quiet text), `bulb` (accent). Refused if text would be hard to read |
| `text`, `lettering`, `font`, `capitals`, `spacing` | The logo. Lettering is `plain`, `iron`, `neon`, `marquee` or `broadcast` |
| `logo`, `icon` | A picture instead of words, and a square PNG for the window, shortcuts and phone |
| `effects` | Up to six: `mist`, `embers`, `dust`, `rain`, `snow`, `lightning`, `sigils`, `glitch`, `shatter`, each with `colour`, `amount` and `speed` (0 to 1) |
| `dim` | How far posters sink into the dark until pointed at, 0 to 0.6 |
| `antique` | Kinds of title to show as old bound volumes |
| `framed` | Kinds of title that hang in picture frames, each under a small lamp with a plate below (`film`, `tv`). From Foyer 1.3.0 |
| `held` | Kinds of title whose covers hang frozen in crystal, each under a sigil of its own, until pointed at |
| `genres` | A `colour` and `effect` while a title of that genre is looked at: `horror`, `thriller`, `science-fiction`, `fantasy`, `crime`, `romance`, `history`, `documentary`, `family`, `comedy`, `action`, `drama` |

## Its words in other languages

Any app may have a `languages` folder with `<code>.json` files, such as `languages/fr.json`: `{ "language": "Français", "words": { "Update now": "Mettre à jour" } }`. The key is the English text. It covers what the app shows through `say` in its screens and `Say` in its C#, and its `description`. A text that Foyer has itself already comes in every language Foyer has, and an app cannot change it. What has no translation is shown in English.

## Rules

1. An app reaches Foyer only through `Host`, and keeps to its own folder. If something is missing from `IHost`, it is added there.
2. A service may not use a site that another service already has, and may change catalogue links only into its own.
3. Two apps may not have the same `id`, nor the same setting. Foyer's own settings cannot be declared.
4. No accounts, tokens, personal addresses or other data in the folder. People enter theirs in Settings, and what an app keeps goes in Foyer's data folder.
5. An imported module is one built `.dll` in its folder, with no others beside it.

## Checking and sharing

`Foyer.exe --check <folder> <report file>` checks every app in a folder that has `services/` or `modules/` in it, and writes what is wrong to the report. It ends with 0 when all is well.
`tools\pack-module.ps1` builds a module, makes the check and leaves a folder ready to upload to GitHub, for Settings > Add from GitHub.

## Versions and updates

Foyer and each app have versions of their own, and one can be updated without the other.

- **An update of Foyer leaves added apps alone.** They are in the data folder, not beside the program, and stay as they are.
- **A newer app is offered, not installed.** Once a day Foyer reads the `foyer.json` of each app that came from GitHub. If `version` is higher there, Settings says so. The person looks at it and then replaces theirs. So raise `version` with every change people should get, or nobody will be told.
- **They are matched by `needs`.** Raise it when an app starts to use something new in Foyer. If a new version needs a newer Foyer, Settings says to update Foyer first. An app that stops working is left out and Settings says why; its settings are kept.
- **A built module goes on working** in later releases with the same standard. Build it with the oldest Foyer that you name in `needs`.

## Changing the standard

`src/Core/Manifest.cs`, this page and `foyer.schema.json` change together. New optional fields and new things to use keep the
number; anything that would stop existing apps raises it. Foyer refuses an app made for a later standard than it knows.
