# Watch together

Watch parties between copies of Foyer, without an account, a server, port forwarding or Teleparty.

- `ui/link.js`: finds and connects people. The invite code gives a room name and a key. Offers and answers, locked with that key (AES-GCM), go through public Nostr relays as short-lived events; after that the PCs talk directly over WebRTC and guests leave the relays. `nos.lol` comes first, two others are spares. `stun.cloudflare.com` tells each PC its own address. A password, if the host sets one, locks what is inside once more, so someone with only the code gets no address from the host; after ten wrong ones in ten minutes it stops looking. There is no relaying of the party itself, so two very strict networks may not be able to connect.
- Foyer codes, also in `ui/link.js`: a party without any relay. The host makes a code for one friend, who sends one back. Each holds only the connection's name, password, key fingerprint and addresses, about 200 characters, and is locked when the party has a password. Someone who has such a code can try passwords on it for as long as they like, so pick a good one.
- `ui/sync.js`: decides who has to play, pause or jump. It has no side effects.
- `ui/pc.js`: the party and its panel. Everyone is connected to the host only.
- `ui/phone.js`: the same party on the phone, through `/v1/party`.
- `PartyFiles.cs`, `PreviewWindow.cs`: videos of one's own, see below.
- `WatchTogether.cs`: what plays here, opening a title, GIFs.

Titles are named by their id in the catalogue, episodes too, and services by id and site, never by address. A guest opens only what its own Foyer finds under those ids. The exception is a video on another website, or a plain video file: its address is sent only when the host presses Share, and opened only when the guest agrees to that site. Addresses on a home network are refused. The host shares its list of services; guests answer for that list only, and the host alone sees who is missing what.

Acts for `POST /v1/party`: `start` (`direct`, `password`), `join` (`code`), `password` (`password`), `invite`, `accept` (`text`), `leave`, `say` (`text`), `cheer` (`cheer`), `gif` (`gif`), `tick` (`id`, `on`), `confirm`, `narrow` (`on`), `again`, `suggest` (`item`: `key`, `title`), `vote`, `drop` and `begin` (`key`), `share`, `agree`, `name` (`name`), `noted`.

**Videos of one's own.** The host picks a file and looks at it in a small window before anything happens. Only files picked that way are ever read, and they are named by a number, never by their path. Guests see the name, the size and the length. Each PC plays the video from a server of its own on 127.0.0.1, whose address has a secret part and needs a cookie given out once for each opening. On a guest's PC that server asks the host for the parts the player wants (`need`), and the host sends them in pieces of 256 KB over the channel `file` (id 101, binary). At most 96 pieces are kept, in memory only. `hello` has `f: 1` from people whose Foyer can do this; others are told that they need a newer one.

**From a phone.** The phone plays the video from its own storage for the preview. `POST /v1/video` with `act` `start`, `done` or `cancel`, and `PUT /v1/video?id=…&at=…` for pieces of up to 4 MB, put it in `from-phone` in Foyer's data folder. Only a paired phone may do that. A copy is deleted when it neither plays nor waits in Up next, when Foyer closes, and at the next start at the latest.

**Protection** (`togetherProtect`): no download button, no picture in picture, no menu on right click, and the guest's window is left out of screenshots and recordings with `SetWindowDisplayAffinity`. The host decides for the party. It is not DRM: whoever changes the program, or points a camera at the screen, gets around it.
