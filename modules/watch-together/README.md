# Watch together

Watch parties between copies of Foyer, without an account, a server, port forwarding or Teleparty.

- `ui/link.js`: finds and connects people. The invite code gives a room name and a key. Offers and answers, locked with that key (AES-GCM), go through public Nostr relays as short-lived events; after that the PCs talk directly over WebRTC and guests leave the relays. `nos.lol` comes first, two others are spares. `stun.cloudflare.com` tells each PC its own address. There is no relaying of the party itself, so two very strict networks may not be able to connect.
- `ui/sync.js`: decides who has to play, pause or jump. It has no side effects.
- `ui/pc.js`: the party and its panel. Everyone is connected to the host only.
- `ui/phone.js`: the same party on the phone, through `/v1/party`.
- `WatchTogether.cs`: what plays here, opening a title, GIFs.

Titles are named by their id in the catalogue, episodes too, and services by id and site, never by address. A guest opens only what its own Foyer finds under those ids. The exception is a video on another website, or a plain video file: its address is sent only when the host presses Share, and opened only when the guest agrees to that site. Addresses on a home network are refused. The host shares its list of services; guests answer for that list only, and the host alone sees who is missing what.

Acts for `POST /v1/party`: `start`, `join` (`code`), `leave`, `say` (`text`), `cheer` (`cheer`), `gif` (`gif`), `tick` (`id`, `on`), `confirm`, `narrow` (`on`), `again`, `suggest` (`item`: `key`, `title`), `vote`, `drop` and `begin` (`key`), `share`, `agree`, `name` (`name`), `noted`.
