# The Foyer app standard, version 1

An app for Foyer is a folder that declares itself in a file called `foyer.json`. Foyer's own services and modules follow the
same standard as anyone else's and pass the same checks each time Foyer starts. An app that breaks it is left out, the rest
of Foyer carries on, and `foyer.log` says what to change.

## Three kinds

| Kind | Where | What it is | Code |
|---|---|---|---|
| `service` | `services/<id>/` | A streaming site with a place of its own in the rail | None needed; `player.js` and `episodes.js` if the site needs them |
| `module` | `modules/<id>/` | A feature: a library of its own, rows, settings, commands | A C# class that derives from `Module`, and scripts in `ui/` |
| `extension` | `modules/<id>/` | A browser extension that runs beside the page | A C# class that derives from `ExtensionModule` |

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
| `kind` | Yes | `service`, `module` or `extension` |
| `name` | Yes | What people see, up to 40 characters |
| `version` | Yes | The app's own version, such as `1.2.0` |
| `description` | Yes | One line, up to 200 characters |
| `uses` | If any | What it needs or touches: see below |
| `author`, `homepage` | No | Who made it, and a web address about it |
| `service` | For a service | `home` and `hosts` are needed. The rest is described in `foyer.schema.json` |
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

## Rules

1. An app reaches Foyer only through `Host`, and keeps to its own folder. If something is missing from `IHost`, it is added there.
2. A service may not use a site that another service already has, and may change catalogue links only into its own.
3. Two apps may not have the same `id`, nor the same setting. Foyer's own settings cannot be declared.
4. No accounts, tokens, personal addresses or other data in the folder. People enter theirs in Settings, and what an app keeps goes in Foyer's data folder.
5. An imported module is one built `.dll` in its folder, with no others beside it.

## Checking and sharing

`Foyer.exe --check <folder> <report file>` checks every app in a folder that has `services/` or `modules/` in it, and writes what is wrong to the report. It ends with 0 when all is well.
`tools\pack-module.ps1` builds a module, makes the check and leaves a folder ready to upload to GitHub, for Settings > Add from GitHub.

## Changing the standard

`src/Core/Manifest.cs`, this page and `foyer.schema.json` change together. New optional fields and new things to use keep the
number; anything that would stop existing apps raises it. Foyer refuses an app made for a later standard than it knows.
