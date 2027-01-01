# Virtual cinema

An optional extra: a small 3D cinema with a lobby, a screen and an arena, where people from a Watch together party walk around as characters, sit down and watch. It is not part of Foyer's installer. Foyer downloads it from its own release when someone presses **Get it** in Settings > Extras.

- `ui/rules.js`: what is solid, how people move, the seats, what a foam dart hits. No side effects.
- `ui/world.js`, `ui/people.js`: everything there is to see. It is all made in code, so there are no pictures or models in here.
- `ui/popcorn.js`: the buckets, and kernels that fly, bounce and lie about for a while.
- `ui/games.js`: Snake, Bricks and Meteors, on the machines in the lobby. Only rules and a flat drawing; `cinema.js` puts it on a machine's screen and passes the keys.
- `ui/surface.js`: what things are made of. Noise makes a height, and that makes the normal, roughness and occlusion maps.
- `ui/picture.js`: how a picture is made: the floor's mirror, soft shadows, the scene in high range, the glow, then ACES film tones. The opening for the film stays see-through in all of it.
- `ui/cinema.js`: one person's view, keys and mouse. `Cinema.open(options)` gives `{ step(news), stop() }`.
- `ui/pc.js`: when it shows, and what goes through the party.
- `VirtualCinema.cs`: passes news between Foyer's window and the page that plays.
- `ui/three.js`: [three.js](https://threejs.org) 0.188.0 (MIT, `ui/three-licence.txt`), only what `three-entry.js` lists. Made again with `npx esbuild three-entry.js --bundle --minify --format=iife --global-name=THREE --target=chrome120 --legal-comments=inline --outfile=ui/three.js`.

**How a film gets onto the screen.** It is not copied. The cinema is drawn over the page that plays, with an opening where its screen is, and the page is moved and turned with CSS until it fits behind that opening. So each person watches on their own account, and protected films work. Windows shows protected pictures in a way that cannot lean, so those stay upright behind the opening and only the edges follow the view.

**Players that measure themselves.** Some decide how large to be from `getBoundingClientRect`. While the cinema is open, that answers as if the page were not turned.

**Slow PCs.** Below 42 frames a second it leaves out the mirror, then moving shadows and glow, then draws fewer pixels. Full lighting in Settings starts without the first two.

**Cloth.** The curtains beside the screen move in the vertex shader (`hanging` in `world.js`), and more when somebody walks past. The folds on the walls are painted, so there only the painting drifts. With reduced motion in Windows both hang still.

**The games** run on the PC of whoever plays. Some ten times a second the others get what is on that machine's screen, as a few numbers, and draw it themselves; in between, things glide on. What comes in is checked before it is shown. One person plays at a machine; if two start at once, the lower number in the party stays. Best scores stay on the PC.

**Doors and lights** are the same for everyone. Each change is sent when it is made; someone who comes in later gets how it all stands, with a count of changes, and the highest count wins. Kernels are not sent: each PC throws its own handful.

**What goes to the others**: where you are and look, your character and colour, sitting, browsing, darts and hits, doors, lights, popcorn and the game you play on a machine, through the party's own connection. Chat and emoji are those of the party.
