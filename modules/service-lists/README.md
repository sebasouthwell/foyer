# Service lists
Off until it is switched on, at the first start or in Settings > Search and history. It reads pages of the services someone is signed in to, so nobody gets it without asking.

Reads the signed-in services' own rows (keep watching, watched, recommended, top ten) in an off-screen window about four times a day, never while something plays, and presses nothing. Check each service's terms before sharing a copy with this in.

- `ui/sites.json` says which pages to read on each site and how to find a title's name. A service that redesigns its page may need its entry changed; a new service needs one of its own.
- `ui/reader.js` runs in the page. `Lists.cs` matches names to the catalogue and keeps them in `lists.json` for each country; ones it cannot place are left out.
- After the first full read, updates stop once the changing rows are found, look up only new names and add to what is kept. "Keep watching" always follows the service, so finished shows leave it. A service is also updated within about ten minutes of watching something there. Everything is read afresh once a week.
- `GET /v1/lists`. `FOYER_LISTS` points tests at made-up pages.
