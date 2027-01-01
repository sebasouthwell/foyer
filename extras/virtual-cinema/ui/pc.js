'use strict';
/* When the virtual cinema shows and where: in Foyer's own window while the home screen is up, and over the page that plays once one does.
   People see each other through the party of Watch together; without one, it is a cinema to oneself. */
(() => {
  const ID = 'virtual-cinema', base = document.currentScript.src.replace(/pc\.js.*$/, ''), tellIt = (act, o) => tell(ID, act, o);
  const sheet = new CSSStyleSheet(); document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
  sheet.replaceSync(`#side-${ID} .vc-who{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:8px 0 14px}#side-${ID} .vc-who button{display:grid;justify-items:center;gap:4px;padding:8px 4px;border-radius:12px;background:var(--wall);font-size:13px;height:auto}#side-${ID} .vc-who img{width:72px;height:84px;object-fit:contain}#side-${ID} .vc-who button[aria-pressed=true]{box-shadow:inset 0 0 0 2px var(--bulb)}
    #side-${ID} .vc-col{display:flex;gap:8px;flex-wrap:wrap;margin:8px 0 16px}#side-${ID} .vc-col button{width:30px;height:30px;padding:0;border-radius:50%}#side-${ID} .vc-col button[aria-pressed=true]{box-shadow:0 0 0 3px var(--night),0 0 0 5px var(--bulb)}#side-${ID} .vc-go{margin:6px 0 18px}#side-${ID} .vc-go .btn{width:100%;justify-content:center}`);
  const KIND = { usher: say('Usher'), robot: say('Robot'), cat: say('Cat'), astronaut: say('Astronaut'), ghost: say('Ghost'), dinosaur: say('Dinosaur') }, COLOUR = { '#e0473f': say('Red'), '#f0923c': say('Orange'), '#f2cf4a': say('Yellow'), '#5bbf6a': say('Green'), '#3fb6c9': say('Turquoise'), '#4f7fe8': say('Blue'), '#9a63e0': say('Purple'), '#e76bb0': say('Pink') };
  // What the cinema says, in Foyer's language. It gets them as a list, since it may run in a page that has no say().
  const WORDS = { 'The cinema': say('The cinema'), 'Screen': say('Screen'), 'Lobby': say('Lobby'), 'Arena': say('Arena'), 'Message': say('Message'), 'Nothing is playing yet': say('Nothing is playing yet'), 'Press M and choose something to watch': say('Press M and choose something to watch'), 'You have the place to yourself.': say('You have the place to yourself.'), 'Walk around': say('Walk around'), 'Choose something to watch': say('Choose something to watch'),
    'Show the page itself': say('Show the page itself'), 'Put the foam blasters away': say('Put the foam blasters away'), 'Hand out foam blasters': say('Hand out foam blasters'), 'Leave the cinema': say('Leave the cinema'), 'Walk': say('Walk'), 'Mouse': say('Mouse'), 'Look around': say('Look around'), 'Doors, switches, sit down or stand up': say('Doors, switches, sit down or stand up'), 'Change the lights': say('Change the lights'), 'Open the door': say('Open the door'), 'Shut the door': say('Shut the door'), 'Lights on or off': say('Lights on or off'), 'Wheel': say('Wheel'), 'Browsing': say('Browsing'), 'Now showing': say('Now showing'), 'Take popcorn': say('Take popcorn'), 'Fill a cup': say('Fill a cup'), 'Drink': say('Drink'), 'Put it in the holder': say('Put it in the holder'), 'Take it again': say('Take it again'), 'Drink, from the taps behind the counter': say('Drink, from the taps behind the counter'), 'Put your drink in the holder of your seat': say('Put your drink in the holder of your seat'), 'Eat': say('Eat'), 'Throw': say('Throw'), 'Eat popcorn from the machine in the lobby': say('Eat popcorn from the machine in the lobby'), 'Throw popcorn in the air': say('Throw popcorn in the air'), 'Brighter or dimmer': say('Brighter or dimmer'), 'Lights follow the film': say('Lights follow the film'), 'Lights off': say('Lights off'), 'Lights {0}%': say('Lights {0}%'), 'Shift': say('Shift'), 'In your hands': say('In your hands'), 'Left stick': say('Left stick'), 'Right stick': say('Right stick'), 'Use': say('Use'), 'Use what is in your hands': say('Use what is in your hands'), 'D-pad': say('D-pad'), 'Lights, emojis, see yourself': say('Lights, emojis, see yourself'), 'Send': say('Send'), 'Choose what is in your hands': say('Choose what is in your hands'), 'Crouch': say('Crouch'), 'Run': say('Run'), 'Space': say('Space'), 'Jump': say('Jump'), 'Foam blaster': say('Foam blaster'),
    'Talk': say('Talk'), 'Play or pause': say('Play or pause'), 'See yourself': say('See yourself'), 'Who is here': say('Who is here'), 'This menu': say('This menu'), 'You': say('You'), 'Someone': say('Someone'), 'Sit down': say('Sit down'), 'Stand up': say('Stand up'), 'Click': say('Click'), 'Press controls and switches': say('Press controls and switches'),
    'Play this machine': say('Play this machine'), 'Stop playing': say('Stop playing'), 'Play a machine in the lobby': say('Play a machine in the lobby'), 'Snake': say('Snake'), 'Bricks': say('Bricks'), 'Meteors': say('Meteors'), 'Score': say('Score'), 'Best': say('Best'), 'Game over': say('Game over'), 'Press Space to start': say('Press Space to start'), 'Press E to play': say('Press E to play'), '{0} is playing': say('{0} is playing'), 'Watch {0}': say('Watch {0}'), 'Stop watching': say('Stop watching'),
    '{0} hits, {1} seconds left': say('{0} hits, {1} seconds left'), '{0} hits in 30 seconds. Your best: {1}': say('{0} hits in 30 seconds. Your best: {1}') };

  let scripts = null; const ready = () => scripts ||= ['three', 'rules', 'surface', 'picture', 'popcorn', 'drinks', 'games', 'world', 'people', 'pads', 'cinema'].reduce((p, f) => p.then(() => new Promise((ok, no) => document.head.append(h('script', { src: `${base}${f}.js`, onload: ok, onerror: no })))), Promise.resolve());
  const party = () => modules.get('watch-together'), look = () => ({ kind: settings.cinemaKind, colour: settings.cinemaColour });
  /* on: this person is in the cinema. where: 'lobby' (drawn here), 'page' or null. hold: they went out for a moment, to 'browse' for something to watch, or to use the 'page' itself. */
  let S = { on: false, where: null }, room = null, here = null; const looks = new Map();
  const fresh = () => ({ on: true, where: null, hold: null, seenHome: false, at: null, scores: {}, behind: false, darts: true, queue: { at: {}, acts: [], lines: [] }, now: null, sent: 0, tries: 0, walked: false });

  /* ---- the others, through the party ---- */
  const host = () => !room?.ids.length || room.me === 0;
  function connect() {
    room = party()?.channel?.(ID, {
      receive(from, d) {
        if (!S.on || !d || typeof d !== 'object') return; if (Array.isArray(d.at)) S.queue.at[from] = d.at; if (Array.isArray(d.acts)) for (const a of d.acts.slice(0, 12)) if (S.queue.acts.length < 200 && (S.where || a?.k !== 'game')) { S.queue.acts.push([from, a]); if (!S.where) heard(a); }
        if (Number.isInteger(d.set?.rev) && d.set.rev < 1e9 && d.set.rev > (S.set?.rev || 0) && Array.isArray(d.set.doors) && d.set.light && typeof d.set.light === 'object') { S.set = d.set; S.queue.set = d.set; }
        if (d.look) { looks.set(from, { kind: String(d.look.kind), colour: String(d.look.colour) }); if (d.ask) greet(); } if (from === 0 && typeof d.darts === 'boolean') S.darts = d.darts;
      },
      changed() { const now = String(room?.ids); if (now !== here) { here = now; for (const id of looks.keys()) if (!room?.ids.includes(id)) looks.delete(id); greet(true); } drawModulePanels(); },
      line(l) { if (!S.on || l.quiet || l.gif) return; const p = party().people().find(p => p.name === l.who); if (l.mine) return; S.queue.lines.push({ id: p?.id, who: l.who, text: l.text, cheer: !!l.cheer }); if (S.queue.lines.length > 20) S.queue.lines.shift(); },
    }) || null; greet(true);
  }
  // Doors and lights that others change while nothing is drawn here. The cinema itself keeps to the same form, see tidy in rules.js.
  function heard(a) { if (a?.k !== 'door' && a?.k !== 'light') return; const s = S.set || { rev: 0, doors: [], light: { hall: null } }; if (a.k === 'door') s.doors[[1, 2, 3].includes(a.n) ? a.n : 0] = !!a.open; else s.light[String(a.room)] = a.v; s.rev = (s.rev || 0) + 1; S.set = s; S.queue.acts.pop(); }
  const greet = ask => { if (S.on && room?.ids.length) room.send({ look: look(), ...(ask && { ask: 1 }), ...(room.me === 0 && { darts: S.darts }), ...(S.set?.rev && { set: S.set }) }); away(); };
  // Somebody who is out choosing something, or on the page itself, still stands or sits where they were, and the others see that they are browsing.
  const away = () => { if (S.on && !S.where && S.raw && room?.ids.length > 1) { S.last = null; room.send({ at: S.raw.map((n, i) => i === 5 ? n | 8 : n) }); } };
  const others = () => room?.ids.length ? party().people().filter(p => p.id !== room.me && room.ids.includes(p.id)).map(p => ({ id: p.id, name: p.name, look: looks.get(p.id) || null })) : [];

  /* ---- where it shows ---- */
  const playing = n => !!n?.player?.onScreen && !!(n.service || n.page) && (n.player.duration > 90 || n.player.advert || n.player.note || n.player.begun || n.page && n.player.playing);
  const colours = () => { const c = getComputedStyle(document.documentElement); return Object.fromEntries(['night', 'wall', 'velvet', 'seam', 'paper', 'mist', 'bulb'].map(k => [k, c.getPropertyValue('--' + k).trim()])); };
  const full = () => innerWidth === screen.width && innerHeight >= screen.height - 2;
  const options = () => ({ words: WORDS, colours: colours(), look: look(), at: S.at, set: S.set, bites: S.bites, drink: S.drink, best: best(), art: S.art, scores: S.scores, behind: S.behind, quiet: !settings.cinemaSound, rich: settings.cinemaRich, walking: S.walked, pad: settings.controller !== false });
  // The most this person has had on each machine, kept on this PC.
  const best = () => { try { const b = JSON.parse(localStorage.cinemaBest); return Array.isArray(b) ? b : []; } catch { return []; } };
  function beaten(b) { if (!Array.isArray(b)) return; const was = best(), now = b.slice(0, 3).map((n, i) => Math.max(Number.isFinite(n) ? n : 0, +was[i] || 0)); if (String(now) !== String(was) && now.some(n => n)) localStorage.cinemaBest = JSON.stringify(now); }
  // The poster of what plays, for the frames in the lobby. It is fetched once for each title, by Foyer itself.
  function poster() {
    const n = S.now, url = n?.item?.poster || n?.page?.picture || null; if (!n?.player && S.where !== 'lobby' || url === (S.poster ?? null)) return; S.poster = url; S.art = null; S.queue.art = null; if (url) tellIt('poster', { url });
  }
  const news = () => { const n = S.now, q = S.queue; S.queue = { at: {}, acts: [], lines: [] }; const leader = party()?.people().find(p => p.host); return { ...q, me: room?.ids.length ? room.me : -1, host: host(), darts: S.darts, people: others(), playing: !!n?.player?.playing, advert: !!n?.player?.advert, pos: n?.player?.position ?? null, dur: n?.player?.duration || 0, note: !host() && leader ? say`Waiting for ${leader.name} to start something` : undefined }; };
  function decide() {
    if (!S.on) return; const on = playing(S.now), home = state.active === 'home'; if (home && !on) S.chosen = true; // whatever plays next was chosen just now, and the curtains open for it
    if (S.hold === 'browse') { if (home) S.seenHome = true; if (on && S.seenHome) S.hold = null; }
    go(S.hold ? null : on ? 'page' : home ? 'lobby' : null);
  }
  let world = null, timer = 0, turn = 0;
  async function go(where) {
    if (S.where === where) return; const t = ++turn, was = S.where; S.where = where; if (was === 'lobby') closeLobby(); if (was === 'page') tellIt('quit'); changed(); if (!where) away();
    if (where === 'page') { if (full() && settings.fullOnPlay === false) S.wasFull = true; tellIt('enter', { o: { ...options(), page: true, opening: !!S.chosen } }); S.chosen = false; S.shown = true; tellIt('news', { n: news() }); }
    if (where === 'lobby') {
      try { await ready(); } catch { S.on = false; return toast(say('The virtual cinema could not start.')); } if (t !== turn || !S.on) return;
      try { world = Cinema.open({ ...options(), ended: !!S.shown, area: () => $('#main').getBoundingClientRect() }); } catch (e) { console.error(e); leave(); return toast(say('The virtual cinema needs a graphics card that can draw in 3D.')); }
      S.shown = false; const beat = () => { if (world) did(world.step(news())); }; beat(); timer = setInterval(beat, 50);
    }
  }
  function closeLobby() { clearInterval(timer); world?.stop(); world = null; }
  /* What the person in the cinema did since the last time. */
  function did(d) {
    if (!S.on || !d) return; S.at = CinemaAt(d.at) || S.at; if (CinemaAt(d.at)) S.raw = d.at; S.scores = d.scores || S.scores; if (d.set) S.set = d.set; S.bites = d.bites || 0; S.drink = d.drink || null; beaten(d.best); S.behind = !!d.behind; S.walked = true;
    if (typeof d.darts === 'boolean' && host()) { S.darts = d.darts; greet(); }
    if (room?.ids.length > 1) { const now = performance.now(); if (now - S.sent > 60 && (d.acts?.length || String(d.at) !== S.last || now - S.sent > 1000)) { S.sent = now; S.last = String(d.at); room.send({ at: d.at }, true); } if (d.acts?.length) room.send({ acts: d.acts }); }
    if (d.say) party()?.acts.say({ text: String(d.say) }); if (d.cheer) party()?.acts.cheer({ cheer: d.cheer }); if (d.play) send('player', { command: 'toggle' }); if (typeof d.run === 'boolean') send('player', { command: d.run ? 'play' : 'pause' }); if (d.by) send('player', { command: 'seekBy', value: d.by }); if (Number.isFinite(d.to)) send('player', { command: 'seekTo', value: d.to }); if (d.play || d.run != null || d.by || d.to != null) setTimeout(() => S.on && tellIt('watch', { on: true }), 350); if (d.full && !full()) setTimeout(() => S.where === 'page' && !full() && send('full'), 400);
    if (d.go === 'leave') leave(); else if (d.go) { S.hold = d.go; S.seenHome = false; S.walked = false; go(null); if (d.go === 'browse' && state.active !== 'home') send('screen', { id: 'home' }); }
  }
  // The same as unpack in rules.js, which may not have been loaded here.
  const CinemaAt = a => Array.isArray(a) && a.length === 7 && a.every(Number.isFinite) ? { x: a[0] / 100, y: a[1] / 100, z: a[2] / 100, yaw: a[3] / 100, pitch: a[4] / 100, seat: a[6] } : null;
  function enter() {
    if (S.on) { S.hold = null; S.walked = false; if (!playing(S.now) && state.active !== 'home') send('screen', { id: 'home' }); decide(); } else { S = fresh(); connect(); tellIt('watch', { on: true }); decide(); if (state.active !== 'home') setTimeout(() => S.on && !S.where && !S.now?.player && send('screen', { id: 'home' }), 1500); }
    if (state.panel === ID) send('panel', { id: ID });
  }
  function leave() { if (!S.on) return; const was = S.where; S.on = false; S.where = null; turn++; if (was === 'lobby') closeLobby(); if (was === 'page') tellIt('quit'); room?.close(); room = null; here = null; looks.clear(); tellIt('watch', { on: false }); changed(); }
  let padded = false; const changed = () => { const on = !!(S.on && S.where); if (on !== padded) { padded = on; tellIt('pad', { on }); } drawRail(); drawModulePanels(); };

  /* ---- the panel ---- */
  let faces = {}, painting = false, drawn = '';
  async function portraits() { // each character, drawn once in the colour chosen
    const colour = settings.cinemaColour; if (painting || faces.colour === colour) return; painting = true;
    try { await ready(); const T = THREE, c = h('canvas', { width: 216, height: 252 }), gl = new T.WebGLRenderer({ canvas: c, antialias: true, alpha: true, preserveDrawingBuffer: true }), cam = new T.PerspectiveCamera(24, 216 / 252, .1, 20), got = { colour }; gl.toneMapping = T.ACESFilmicToneMapping; cam.position.set(1.1, 1.35, -5); cam.lookAt(0, .93, 0);
      for (const kind of Object.keys(KIND)) { const s = new T.Scene(), p = CinemaPeople.make(s, null, { kind, colour }, null); s.add(new T.HemisphereLight('#ffffff', '#445566', 2)); const l = new T.DirectionalLight('#ffffff', 2.2); l.position.set(2, 3, -4); s.add(l); p.update({ x: 0, y: 0, z: 0, yaw: -.12, pitch: 0, flags: 0, pace: 0 }, .016, 1); gl.render(s, cam); got[kind] = c.toDataURL('image/png'); p.away(); }
      gl.dispose(); gl.forceContextLoss(); faces = got; } catch (e) { console.error(e); faces = { colour }; } painting = false; drawn = ''; drawModulePanels();
  }
  function draw(box, open) {
    if (!open) { if (drawn) box.replaceChildren(); drawn = ''; return; } portraits(); const names = others().map(p => p.name), p = party()?.people() || [], key = JSON.stringify([S.on, S.where, S.hold, names, p.length, settings.cinemaKind, settings.cinemaColour, settings.cinemaSound, settings.cinemaRich, faces, room?.can]); if (key === drawn) return; drawn = key;
    const set = (k, v) => { send('settings', { change: { [k]: v } }); setTimeout(greet, 300); };
    box.replaceChildren(h('header', {}, h('h2', {}, say('Virtual cinema')), h('button', { 'aria-label': say('Close'), title: say('Close'), onclick: () => send('panel', { id: ID }) }, icon('i-close'))), ...[
      h('p', {}, say('Walk around a cinema, take a seat, and watch on its screen. Films open as usual and then play in there.')),
      h('div', { class: 'vc-go' }, S.on && S.where ? h('button', { class: 'btn', onclick: leave }, say('Leave the cinema')) : h('button', { class: 'btn main', onclick: enter }, S.on ? say('Back to the cinema') : say('Go in'))), S.on && !S.where && h('button', { class: 'btn', onclick: leave }, say('Leave the cinema')),
      names.length ? h('p', {}, say`In there with you: ${andList(names)}`) : p.length > 1 ? h('p', { class: 'small' }, room && !room.can ? say('The host needs a newer Foyer before you can see each other in there.') : say('Everyone in your party who has the virtual cinema can come in too.')) : h('p', { class: 'small' }, say('You can go in on your own: watch, look around, or practise on the targets in the arena. To see friends in there, start or join a party in Watch together first.')),
      h('h3', {}, say('You are')), h('div', { class: 'vc-who' }, Object.entries(KIND).map(([k, name]) => h('button', { 'aria-pressed': String(settings.cinemaKind === k), onclick: () => set('cinemaKind', k) }, faces[k] ? h('img', { src: faces[k], alt: '', draggable: false }) : null, name))),
      h('div', { class: 'vc-col' }, Object.entries(COLOUR).map(([k, name]) => { const b = h('button', { 'aria-label': name, title: name, 'aria-pressed': String(settings.cinemaColour === k), onclick: () => set('cinemaColour', k) }); b.style.background = k; return b; })),
      h('label', { class: 'line' }, h('span', { class: 'what' }, say('Sounds in the cinema'), h('small', {}, say('Steps and foam darts, not the film'))), h('input', { type: 'checkbox', class: 'switch', checked: settings.cinemaSound, onchange: e => set('cinemaSound', e.target.checked) })),
      h('label', { class: 'line' }, h('span', { class: 'what' }, say('Full lighting'), h('small', {}, say('Shadows, reflections and glow. Turn it off if the film stutters. It counts the next time you go in.'))), h('input', { type: 'checkbox', class: 'switch', checked: settings.cinemaRich, onchange: e => set('cinemaRich', e.target.checked) })),
      h('p', { class: 'small' }, say('Nobody can be hit while sitting down. The host can put the blasters away for everyone.'))].flat().filter(Boolean));
  }

  addModule(ID, {
    receive(d) { if (d.now) { S.now = d.now; if (S.on) poster(); decide(); } if (d.poster && d.poster.url === S.poster) S.queue.art = S.art = { key: S.poster, data: d.poster.data, title: S.now?.item?.title || S.now?.page?.title || '' }; if (d.said && S.where === 'page') { tellIt('news', { n: news() }); did(d.said); } if (d.gone && S.where === 'page') { S.where = null; if (d.failed) { S.hold = 'page'; toast(say('The virtual cinema cannot open over this page.')); } changed(); } },
    tour: () => [[55, `#rail [data-side=${ID}]`, say('Your own 3D cinema'), say('Press the seat to go in. Walk with W A S D, look around with the mouse, and press E for doors, seats, popcorn and the arcade machines. Friends in your party can come in too.')]],
    pill: () => S.on && !S.where ? { people: [party()?.people().find(p => p.id === room?.me)?.name || '●'], text: say('Back to the cinema'), wait: true, first: true } : null, pressed: enter,
    panel: { icon: 'i-seat', label: () => say('Virtual cinema'), on: () => true, live: () => S.on, draw(box, open) { if (S.on && !S.where !== !S.checked) S.checked = !!S.where; draw(box, open); if (S.on && state.active !== S.active) { S.active = state.active; decide(); } } },
    state: () => ({ ...S, room, world }), enter, leave, // for the console and tests
  });
})();
