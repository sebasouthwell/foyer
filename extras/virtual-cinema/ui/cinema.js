'use strict';
/* The cinema itself: one person's view, their keys and mouse, and everyone else. It runs in Foyer's own window while nothing plays,
   and over the page that plays once something does. There the page becomes the cinema screen: it is turned in space with CSS and
   seen through an opening in this drawing, so a film is never copied and protected ones work too.
   Cinema.open(o) gives { step(news), stop() }. step is called some 20 times a second with what others did, and answers with what
   this person did; it is all plain data, since the two sides may be different pages. */
const Cinema = (() => {
  const T = THREE, R = CinemaRules, CHEERS = ['😂', '😍', '😮', '😢', '👏', '🔥', '🍿', '💀'], FULL = 5;
  const CSS = `:host{all:initial;position:fixed;inset:0;width:auto;height:auto;max-width:none;max-height:none;margin:0;padding:0;border:0;background:none;overflow:hidden;display:block;font:16px/1.4 "Segoe UI",system-ui,sans-serif;color:#fff;user-select:none;z-index:50}
    *{box-sizing:border-box}canvas{position:absolute;inset:0;width:100%;height:100%;display:block;outline:0}[hidden]{display:none!important}
    .aim{position:absolute;left:50%;top:50%;width:6px;height:6px;margin:-3px;border-radius:50%;background:#fffc;box-shadow:0 0 0 1.5px #0007}.aim.armed{width:26px;height:26px;margin:-13px;background:none;border:2px solid #fffd;box-shadow:0 0 0 1px #0006,inset 0 0 0 1px #0006}.aim.hit{border-color:var(--bulb);transform:scale(1.4)}
    .hint{position:absolute;left:50%;bottom:max(7%,104px);transform:translateX(-50%);background:#0a0c12d9;border-radius:10px;padding:8px 16px;font-size:18px;white-space:nowrap}kbd{font:600 .86em "Segoe UI",system-ui,sans-serif;background:#fff;color:#15171d;border-radius:5px;padding:1px 8px;margin-right:6px}
    .lines{position:absolute;left:24px;bottom:7%;width:min(34%,420px);display:flex;flex-direction:column;gap:6px;align-items:flex-start}.lines p{margin:0;background:#0a0c12d9;border-radius:10px;padding:6px 12px;overflow-wrap:anywhere;font-size:17px;transition:opacity .4s}.lines b{color:var(--bulb);margin-right:6px}
    .life{position:absolute;right:26px;bottom:7%;display:flex;gap:7px}.life i{width:15px;height:24px;border-radius:8px 8px 4px 4px;background:#fff3}.life i.on{background:var(--bulb)}
    .hurt{position:absolute;inset:0;pointer-events:none;opacity:0;box-shadow:inset 0 0 130px 30px #ff8a2b}
    .score{position:absolute;left:50%;top:12%;transform:translateX(-50%);min-width:300px;background:#0a0c12e6;border-radius:14px;padding:16px 22px}.score h2{margin:0 0 8px;font-size:18px}.score div{display:flex;justify-content:space-between;gap:30px;padding:4px 0}
    form{position:absolute;left:24px;bottom:5%;display:flex;gap:8px;width:min(46%,520px)}input{flex:1;font:inherit;font-size:18px;color:#fff;background:#0a0c12f2;border:2px solid var(--bulb);border-radius:10px;padding:9px 14px;outline:0;user-select:text}
    .menu{position:absolute;inset:0;display:grid;place-items:center;background:#05070bb3;overflow:auto;padding:16px}.card{width:min(620px,100%);background:var(--night);border-radius:18px;padding:26px 30px;box-shadow:0 20px 70px #000a;color:var(--paper)}
    h1{font:700 27px/1.2 Georgia,serif;margin:0 0 4px}.card p{margin:0 0 18px;color:var(--mist)}.acts{display:flex;flex-wrap:wrap;gap:10px;margin-bottom:20px}button{font:600 16px "Segoe UI",system-ui,sans-serif;color:var(--paper);background:var(--velvet);border:0;border-radius:10px;padding:11px 18px;cursor:pointer}button.main{background:var(--bulb);color:var(--night)}button:hover{filter:brightness(1.13)}button:focus-visible,input:focus-visible{outline:3px solid var(--paper);outline-offset:2px}
    .bar{position:absolute;left:50%;bottom:16px;transform:translateX(-50%);display:flex;gap:8px;padding:7px;border-radius:14px;background:#0a0c12b3;transition:opacity .35s}.bar.calm{opacity:0}.slot{position:relative;width:58px;height:58px;display:grid;place-items:center;font-size:27px;line-height:1;border-radius:9px;background:#fff1;box-shadow:inset 0 0 0 1px #fff3}.slot.on{background:#fff3;box-shadow:inset 0 0 0 3px var(--bulb)}.slot.none>span{opacity:.28;filter:grayscale(1)}.slot b{position:absolute;left:6px;top:4px;font:600 12px "Segoe UI",system-ui,sans-serif}.slot i{position:absolute;left:8px;right:8px;bottom:5px;height:4px;border-radius:2px;background:linear-gradient(90deg,var(--bulb) var(--full),#fff3 0)}.low{position:absolute;left:50%;bottom:100px;transform:translateX(-50%)}
    .range{position:absolute;top:22px;left:50%;transform:translateX(-50%);padding:9px 16px;border-radius:12px;background:#000a;color:var(--paper);font-weight:600;white-space:nowrap}.snack{position:absolute;right:22px;bottom:20px;display:flex;gap:7px;align-items:center;padding:9px 14px;border-radius:12px;background:#000a;color:var(--paper);font-size:15px}.snack i{width:90px;height:8px;border-radius:4px;background:linear-gradient(90deg,var(--bulb) var(--full),var(--seam) 0)}.snack kbd{margin:0 0 0 8px}.snack span kbd{margin-right:7px}.aim.on{background:var(--bulb);border-color:var(--bulb)}
    dl{display:grid;grid-template-columns:repeat(2,auto 1fr);gap:7px 12px;margin:0;font-size:15px;align-items:baseline;color:var(--mist)}dt{text-align:right}dt kbd{margin:0}dd{margin:0}@media(max-width:620px){dl{grid-template-columns:auto 1fr}}`;
  const el = (tag, o = {}, ...kids) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(o)) if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (v != null && v !== false) e.setAttribute(k, v === true ? '' : v); e.append(...kids.flat().filter(k => k != null && k !== false)); return e; };

  function open(o) {
    const w = s => o.words[s] ?? s, root = document.documentElement, me = { ...R.person(o.at || R.SPAWNS[Math.floor(Math.random() * R.SPAWNS.length)]), yaw: o.at?.yaw ?? 0, pitch: o.at?.pitch ?? 0, seat: R.seats[o.at?.seat] ? o.at.seat : -1, armed: false, life: FULL, down: 0, hurtAt: 0 };
    let over = false, news = { people: [], darts: true }, acts = [], out = {}, film = !!o.page, last = performance.now(), time = 0, zoom = o.at?.seat >= 0 ? 1 : 0, fov = 62, behind = !!o.behind, shotAt = 0, typing = false, free = false, flat = true, lookAt = 0, eye = me.y, tired = 0, ratio = Math.min(devicePixelRatio || 1, 1.5), frames = 0, took = 0, crouch = false, bent = 0, drew = 0;
    let set = R.tidy(o.set), panel = null, lampTill = 0; const others = new Map(), darts = [], scores = new Map(Object.entries(o.scores || {}).map(([k, v]) => [+k, v])), keys = new Set();

    /* ---- the drawing and what lies over it ---- */
    const box = el('div', { 'data-foyer': 'cinema' }), sh = box.attachShadow({ mode: 'open' }), sheet = new CSSStyleSheet(); sheet.replaceSync(CSS); sh.adoptedStyleSheets = [sheet];
    for (const [k, v] of Object.entries(o.colours)) box.style.setProperty('--' + k, v);
    const canvas = el('canvas', { tabindex: 0, 'aria-label': w('The cinema') }), aim = el('div', { class: 'aim' }), hint = el('div', { class: 'hint', hidden: true }), snack = el('div', { class: 'snack', hidden: true }), gulp = el('div', { class: 'snack', hidden: true }), lines = el('div', { class: 'lines', role: 'log', 'aria-live': 'polite' }), belt = el('div', { class: 'bar', role: 'group', 'aria-label': w('In your hands') }), life = el('div', { class: 'life', hidden: true }), hurt = el('div', { class: 'hurt' }), score = el('div', { class: 'score', hidden: true }), range = el('div', { class: 'range', hidden: true }), lampSays = el('div', { class: 'range', role: 'status', hidden: true }), menu = el('div', { class: 'menu' });
    const input = el('input', { maxlength: 300, placeholder: w('Message'), 'aria-label': w('Message'), autocomplete: 'off' }), form = el('form', { hidden: true }, input); sh.append(canvas, hurt, aim, hint, range, lampSays, snack, gulp, belt, lines, life, score, form, menu);
    if (o.page) { box.popover = 'manual'; root.append(box); box.showPopover(); } else document.body.append(box);
    const gl = new T.WebGLRenderer({ canvas, antialias: false, alpha: true, premultipliedAlpha: true, powerPreference: 'high-performance' });
    const world = CinemaWorld.make(o.colours, { screen: w('Screen'), lobby: w('Lobby'), arena: w('Arena'), games: CinemaGames.NAMES.map(w) }), scene = world.scene, cam = new T.PerspectiveCamera(62, 1, .05, 90); cam.rotation.order = 'YXZ'; scene.add(cam);
    const opening = new T.Mesh(new T.PlaneGeometry(1, 1), new T.ShaderMaterial({ vertexShader: 'void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'void main(){gl_FragColor=vec4(0.);}', blending: T.NoBlending })), S = R.SCREEN; opening.position.set(S.x, S.y, S.z + .04); scene.add(opening); opening.scale.set(S.w, S.h, 1); const picture = CinemaPicture.make(gl, world, cam, o.colours, o.rich !== false);
    const board = document.createElement('canvas'); board.width = 1280; board.height = 720; const boardMap = new T.CanvasTexture(board); boardMap.colorSpace = T.SRGBColorSpace; const poster = new T.Mesh(new T.PlaneGeometry(S.w, S.h), new T.MeshBasicMaterial({ map: boardMap, toneMapped: false })); poster.position.copy(opening.position); scene.add(poster);
    /* ---- the controls under the screen ---- */
    const B = R.BAR, desk = document.createElement('canvas'); desk.width = 1600; desk.height = 160; const deskMap = new T.CanvasTexture(desk); deskMap.colorSpace = T.SRGBColorSpace; const bar = new T.Mesh(new T.PlaneGeometry(B.w, B.h), new T.MeshBasicMaterial({ map: deskMap, toneMapped: false })); bar.position.set(B.x, B.y, B.z); scene.add(bar);
    const KEYS = { back: [30, 190], play: [210, 370], on: [390, 550], track: [610, 1280] }, clock = s => { s = Math.max(0, Math.floor(s)); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s % 60).padStart(2, '0'); };
    let over3 = null, deskKey = '', spot = { x: 0, y: 0 }, guess = null, heardAt = 0; const ray = new T.Vector3();
    const runs = () => guess && guess.until > time ? guess.playing : !!news.playing, where = () => Math.min(news.dur || 0, (news.pos || 0) + (runs() ? time - heardAt : 0));
    function pointAt() { // what of the controls is being looked at, or is under the mouse when that is free
      const at = locked() || !free ? { x: 0, y: 0 } : spot; ray.set(at.x, at.y, .5).unproject(cam).sub(cam.position).normalize(); const near = R.pointed(cam.position, ray, .15), hit = near && R.pointed(cam.position, ray); let k = null;
      if (hit) { const x = hit.u * 1600; k = !film ? 'choose' : Object.keys(KEYS).find(k => x >= KEYS[k][0] - 10 && x <= KEYS[k][1] + 10 && (k !== 'track' || news.dur > 0)) || null; } over3 = k && { k, u: hit.u }; return !!near;
    }
    function press() {
      const k = over3?.k; if (!k) return false; sound('click'); if (k === 'choose') out.go = 'browse'; else if (k === 'play') toggle(); else if (k === 'track') out.to = Math.round(Math.max(0, Math.min(1, (over3.u * 1600 - KEYS.track[0]) / (KEYS.track[1] - KEYS.track[0]))) * news.dur); else out.by = (out.by || 0) + (k === 'on' ? 10 : -10); return true;
    }
    /* ---- the curtains. Whoever presses play while they are shut sees them open first, and then the film goes on. A film that has just been chosen waits for them too. ---- */
    const drapes = R.curtains(film && !!o.opening, !film && !!o.ended); let cue = null, fresh = film && !!o.opening; // cue: what is about to begin. stop: it has to be halted first
    function toggle() {
      if (cue) { if (cue.stop) return; cue = null; return; } news.pos = where(); heardAt = time;
      if (film && !runs() && drapes.at > .25) return rise(); guess = { playing: !runs(), until: time + 2 }; out.play = true;
    }
    function rise(stop) { cue = { at: time, stop }; if (!stop) { drapes.part(); acts.push({ k: 'curtain' }); } }
    function draping(dt) {
      if (fresh && news.playing) { fresh = false; if (news.host !== false && !news.advert && news.dur > 90) { out.run = false; rise(true); } }
      if (cue?.stop && !news.playing) rise(); else if (cue?.stop && time - cue.at > 4) cue = null; // it did not stop, so they simply open
      if (cue && !cue.stop && drapes.at < .1) { cue = null; news.pos = where(); heardAt = time; guess = { playing: true, until: time + 2.5 }; out.run = true; }
      if (drapes.step(dt, film, !cue?.stop && (runs() || !!news.advert))) sound('drape'); R.hung(drapes.at > .5, me);
    }
    function drawDesk() {
      const c = o.colours, on = over3?.k, now = where(), key = [film, on, on === 'track' ? over3.u.toFixed(3) : '', runs() || !!cue, Math.floor(now), news.dur].join(); if (key === deskKey) return; deskKey = key; const g = desk.getContext('2d'); g.fillStyle = world.mix(c.night, '#000000', .45); g.fillRect(0, 0, 1600, 160); g.fillStyle = c.bulb; g.fillRect(0, 0, 1600, 4); g.textBaseline = 'middle'; g.font = '600 54px "Segoe UI",system-ui,sans-serif';
      if (!film) { g.fillStyle = on ? c.bulb : c.velvet; g.beginPath(); g.roundRect(380, 24, 840, 116, 58); g.fill(); g.fillStyle = on ? c.night : c.paper; g.textAlign = 'center'; g.fillText(w('Choose something to watch'), 800, 84, 780); deskMap.needsUpdate = true; return; }
      for (const k of ['back', 'play', 'on']) { const [a, b] = KEYS[k], x = (a + b) / 2; g.fillStyle = on === k ? c.bulb : k === 'play' ? c.seam : c.velvet; g.beginPath(); g.roundRect(a, 18, b - a, 126, 63); g.fill(); g.fillStyle = on === k ? c.night : c.paper;
        if (k !== 'play') { g.textAlign = 'center'; g.fillText(k === 'on' ? '+10' : '−10', x, 84); } else if (runs() || cue) { g.fillRect(x - 27, 48, 18, 66); g.fillRect(x + 9, 48, 18, 66); } else { g.beginPath(); g.moveTo(x - 20, 44); g.lineTo(x - 20, 118); g.lineTo(x + 38, 81); g.fill(); } }
      if (news.dur > 0) { const [a, b] = KEYS.track, t = now / news.dur; g.fillStyle = c.seam; g.beginPath(); g.roundRect(a, 72, b - a, 18, 9); g.fill(); g.fillStyle = c.bulb; g.beginPath(); g.roundRect(a, 72, Math.max(18, (b - a) * t), 18, 9); g.fill(); g.beginPath(); g.arc(a + (b - a) * t, 81, 20, 0, 7); g.fill();
        g.fillStyle = c.paper; g.textAlign = 'left'; const to = on === 'track' ? Math.max(0, Math.min(1, (over3.u * 1600 - a) / (b - a))) * news.dur : now; g.fillText(clock(to) + ' / ' + clock(news.dur), 1320, 84, 265); } deskMap.needsUpdate = true;
    }

    /* ---- practice in the arena, with nobody else needed: one target is lit, and hitting it lights another ---- */
    const face = world.paint(256, 256, g => { ['#f4efe4', '#d8493f', '#f4efe4', '#d8493f', '#ffd35c'].forEach((c, i) => { g.fillStyle = c; g.beginPath(); g.arc(128, 128, 126 - i * 25, 0, 7); g.fill(); }); }), goals = R.TARGETS.map(t => { const m = new T.Mesh(new T.CircleGeometry(.6, 32), new T.MeshBasicMaterial({ map: face, toneMapped: false })); m.position.set(t.x, t.y, t.z); m.rotation.y = t.turn; scene.add(m); return m; });
    let goal = 0, round = null, best = 0, told2 = ''; const fill = (s, ...v) => w(s).replace(/\{(\d)\}/g, (_, n) => v[n]);
    function scored() { if (!round) round = { hits: 0, ends: time + 30 }; round.hits++; goals[goal].scale.setScalar(1.5); goal = (goal + 1 + Math.floor(Math.random() * (goals.length - 1))) % goals.length; sound('hit'); }
    function practice(dt) {
      goals.forEach((m, i) => { m.visible = !!news.darts; m.material.color.setScalar(i === goal ? 1 : .22); m.scale.setScalar(m.scale.x + ((i === goal ? 1 + .05 * Math.sin(time * 5) : .8) - m.scale.x) * Math.min(1, dt * 8)); });
      if (round && !round.done && time > round.ends) { best = Math.max(best, round.hits); round.done = time + 6; } if (round?.done && time > round.done) round = null;
      const text = !round ? '' : round.done ? fill('{0} hits in 30 seconds. Your best: {1}', round.hits, best) : fill('{0} hits, {1} seconds left', round.hits, Math.ceil(round.ends - time)); if (text !== told2) { told2 = text; range.textContent = text; range.hidden = !text; }
    }
    /* The poster of what plays comes as data, as a page of a service may not load pictures from elsewhere. */
    let hung = null; async function hang(a) {
      const key = a?.data ? a.key : null; if (key === hung) return; hung = key; if (!key) return world.posters(null);
      try { const raw = atob(a.data), p = await createImageBitmap(new Blob([Uint8Array.from(raw, x => x.charCodeAt(0))])); if (!over && hung === key) world.posters({ picture: p, title: String(a.title || ''), wide: p.width > p.height, now: w('Now showing') }); p.close(); } catch (e) { if (hung === key) world.posters(null); }
    }
    let said = null; function announce() { // what is on the screen while nothing plays
      const text = [news.film || w('Nothing is playing yet'), news.note || w('Press M and choose something to watch')].join('\n'); if (text === said) return; said = text; const g = board.getContext('2d'), [a, b] = text.split('\n'), c = o.colours; g.fillStyle = world.mix(c.night, '#000000', .3); g.fillRect(0, 0, 1280, 720); const s = g.createRadialGradient(640, 330, 20, 640, 330, 760); s.addColorStop(0, c.velvet); s.addColorStop(1, '#0000'); g.fillStyle = s; g.fillRect(0, 0, 1280, 720);
      g.textAlign = 'center'; g.fillStyle = c.bulb; g.font = '700 74px Georgia,serif'; g.fillText(a, 640, 350, 1120); g.fillStyle = c.paper; g.font = '34px "Segoe UI",system-ui,sans-serif'; g.fillText(b, 640, 430, 1120); g.fillStyle = c.bulb; for (let i = 0; i < 32; i++) for (const y of [34, 686]) { g.globalAlpha = .55 + .45 * (i % 2); g.beginPath(); g.arc(20 + i * 40, y, 6, 0, 7); g.fill(); } g.globalAlpha = 1; boardMap.needsUpdate = true; }
    let mine = CinemaPeople.make(scene, null, o.look, world.glow, w('Browsing')), held = CinemaPeople.blaster(mine.look.colour); held.scale.setScalar(.46); cam.add(held); held.visible = false;
    const corn = CinemaPopcorn.bucket(), fly = CinemaPopcorn.flying(scene), litter = [], FULLC = CinemaPopcorn.BITES; cam.add(corn); corn.visible = false; let bites = 0, ateAt = -9, threwAt = -9, served = [];

    /* ---- the games in the lobby: whoever plays stands at the machine and looks only at its picture ---- */
    const bestOf = n => Math.max(0, Math.min(1e6, Math.round(+o.best?.[n]) || 0)), games = world.arcades.map((a, i) => ({ ...a, it: CinemaGames.machine(i, bestOf(i)), key: '' })); let game = -1, machineAt = 0, leant = 0, onlyLook = false, toldAt = 0; // onlyLook: it is somebody else's game that is being watched
    const PAD = { KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', Space: 'fire', Enter: 'fire' };
    function play(n) { const a = games[n]; game = machineAt = n; onlyLook = !!a.guest; me.armed = false; keys.clear(); sound('click'); if (onlyLook) return; toldAt = -9; Object.assign(me, { x: -10.25, z: a.z, vx: 0, vz: 0, yaw: Math.PI / 2, pitch: 0 }); }
    function quit() { if (game < 0) return; if (!onlyLook) { games[game].it.leave(); acts.push({ k: 'game', n: game, end: true }); me.yaw = Math.PI / 2; } game = -1; onlyLook = false; keys.clear(); }
    /* One person plays at a machine, and everyone sees that game on it. When two begin at the same moment, the one with the lower number stays. */
    function gameOf(id, a) {
      const g = games[a.n]; if (!g) return; if (a.end) { if (g.guest?.id === id) part(g); return; } if (g.guest && g.guest.id !== id && id > g.guest.id) return;
      if (game === a.n && !onlyLook) { if (id > news.me) return; quit(); } if (!g.it.watch(a.s)) return; g.guest = { id, till: time + 3.5 }; g.key = '';
    }
    function part(g) { g.guest = null; g.it.unwatch(); g.key = ''; if (onlyLook && games[game] === g) quit(); }
    function gaming(dt) {
      leant += ((game >= 0 ? 1 : 0) - leant) * (1 - Math.exp(-dt * 9)); if (game >= 0 && me.down) quit();
      for (const g of games) if (g.guest) { if (time > g.guest.till || !others.has(g.guest.id)) part(g); else g.it.glide(dt); }
      if (game >= 0 && !onlyLook) { const it = games[game].it; if (time - toldAt > (it.state === 'play' && !busy() ? .1 : 1)) { toldAt = time; acts.push({ k: 'game', n: game, s: it.save() }); } }
      games.forEach((a, n) => { const on = n === game && !onlyLook, who = a.guest && nameOf(a.guest.id), happened = on && !busy() ? a.it.step(dt) : null; if (happened) { sound({ point: 'click', lost: 'got', over: 'down' }[happened]); if (happened === 'over') toldAt = -9; } if (busy()) a.it.drop(); const key = on && a.it.state === 'play' || who && me.x < 2 && me.z > 10 ? NaN : [on, a.it.state, a.it.score, a.it.best].join(); if (key === a.key) return; a.key = key; a.it.draw(a.view.getContext('2d'), w, on, who); a.map.needsUpdate = true; });
    }

    /* ---- the page as the cinema screen ---- */
    const before = root.getAttribute('style'), SETS = { 'transform-origin': '0 0', width: '100vw', height: '100vh', margin: '0', 'max-width': 'none', overflow: 'hidden', transition: 'none', animation: 'none' }; let region = null, was = '';
    /* Players measure themselves to decide how large to be. While the page is turned they would get the size on the cinema screen, so they are told the one on the page. */
    const rect = Element.prototype.getBoundingClientRect, sane = function () { if (over || !was || this === box || this.getRootNode() === sh) return rect.call(this); if (!upright) { upright = true; root.style.setProperty('transform', 'none', 'important'); queueMicrotask(() => { upright = false; if (!over) root.style.setProperty('transform', was, 'important'); }); } return rect.call(this); }; let upright = false; // a page asks for many at once, so it is turned back only after the last one
    let fitted = '';
    if (o.page) Element.prototype.getBoundingClientRect = sane;
    if (o.page) { for (const [k, v] of Object.entries(SETS)) root.style.setProperty(k, v, 'important'); scrollTo(0, 0); if (window.__foyer) window.__foyer.covered = true; }
    /* Looking through a whole page for players inside web components is slow, so that is done every ten seconds, and at once when there is no video. */
    let hosts = [], hostsAt = -1e9; const deep = (r, l) => { for (const e of r.querySelectorAll('*')) if (e.shadowRoot && e !== box) { l.push(e.shadowRoot); deep(e.shadowRoot, l); } return l; };
    const video = () => {
      let best = null, most = 0; const look = () => { for (const r of [document, ...hosts]) for (const e of r.querySelectorAll('video')) { const b = rect.call(e), a = b.width * b.height * (e.paused ? 1 : 2); if (a > most) { most = a; best = e; } } };
      look(); const now = performance.now(); if (now - hostsAt > (best ? 10000 : 1900)) { hostsAt = now; hosts = deep(document, []); look(); } return best;
    };
    /* While heads turn, all of a page would sweep through the window: lists load, comments arrange themselves, and the film stutters. So what lies
       beside the picture sleeps. It keeps its size, and wakes up when the cinema closes, or when it is moved over the picture. */
    const asleep = new Map(), wake1 = e => { const old = asleep.get(e); asleep.delete(e); for (const [k, v, p] of old) v ? e.style.setProperty(k, v, p) : e.style.removeProperty(k); };
    const GLOW = '#cinematics', sleep = (x, to) => { asleep.set(x, Object.keys(to).map(k => [k, x.style.getPropertyValue(k), x.style.getPropertyPriority(k)])); for (const k in to) x.style.setProperty(k, to[k], 'important'); }; // the blurred light YouTube puts behind a video; the wall is in front of it
    function rest(v) {
      for (const e of [...asleep.keys()]) if (!e.isConnected || !v || e.contains(v) || !e.matches(GLOW) && over_(rect.call(e))) wake1(e); if (!v) return; for (const x of document.querySelectorAll(GLOW)) if (!asleep.has(x) && !x.contains(v)) sleep(x, { display: 'none' });
      for (let e = v; e && e !== document.body; e = e.parentElement || e.getRootNode().host) for (const x of (e.parentElement || e.getRootNode()).children) {
        if (x === e || x === box || asleep.has(x) || !x.style || /^(SCRIPT|STYLE|LINK|TEMPLATE|VIDEO|AUDIO|IFRAME|SLOT)$/i.test(x.tagName)) continue; const b = rect.call(x); if (b.width < 2 || b.height < 2 || over_(b)) continue; const d = getComputedStyle(x).display; if (/^(inline|contents|none|table)/.test(d)) continue;
        sleep(x, { 'content-visibility': 'hidden', 'contain-intrinsic-size': `${x.clientWidth}px ${x.clientHeight}px` });
      }
    }
    const over_ = b => b.width > 1 && b.height > 1 && b.right > region.x + 1 && b.x < region.x + region.w - 1 && b.bottom > region.y + 1 && b.y < region.y + region.h - 1;
    /* The part of a player that has a picture in it. Black bars around that are left out as far as the cinema screen has no use for them. */
    function shown(v) {
      const b = rect.call(v), a = v.videoWidth / v.videoHeight, fit = getComputedStyle(v).objectFit; if (!(a > .2 && a < 5) || fit === 'fill' || fit === 'cover' || b.width < 10 || b.height < 10) return b;
      let w = Math.min(b.width, b.height * a), h = Math.min(b.height, b.width / a); const want = S.w / S.h; if (w / h > want) h = Math.min(b.height, w / want); else w = Math.min(b.width, h * want); return new DOMRect(b.x + (b.width - w) / 2, b.y + (b.height - h) / 2, w, h);
    }
    function measure() { // where the picture is on the page when that is not turned. Done within one frame, so nobody sees it.
      if (document.fullscreenElement && document.fullscreenElement !== root) { document.exitFullscreen().catch(() => { }); out.full = true; }
      root.style.setProperty('transform', 'none', 'important'); const W = innerWidth, H = innerHeight;
      if (fitted !== W + 'x' + H) { fitted = W + 'x' + H; try { dispatchEvent(new Event('resize')); } catch { } lookAt = performance.now() - 1700; } // it lays itself out again for the whole window; soon after that is measured
      const v = video(), b = v && shown(v);
      region = b && b.width > 200 && b.height > 100 ? { x: Math.max(0, b.x), y: Math.max(0, b.y), w: Math.min(W, b.right) - Math.max(0, b.x), h: Math.min(H, b.bottom) - Math.max(0, b.y) } : { x: 0, y: 0, w: W, h: H }; if (region.w < 100 || region.h < 60) region = { x: 0, y: 0, w: W, h: H };
      if (b) rest(v);
      // Windows shows protected pictures by another way, which cannot lean. Those stay square to the viewer behind the opening.
      flat = !v || !!v.mediaKeys; root.style.setProperty('transform', was || 'none', 'important');
      const k = Math.min(S.w / region.w, S.h / region.h); opening.scale.set(region.w * k, region.h * k, 1);
    }
    const M = new T.Matrix4(), at = new T.Matrix4(), V = new T.Vector4();
    function turn(W, H) {
      const r = region, sw = opening.scale.x, sh2 = opening.scale.y, x0 = opening.position.x, y0 = opening.position.y, z0 = opening.position.z; M.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); let css;
      if (!flat) {
        at.set(sw / r.w, 0, 0, x0 - sw / 2 - r.x * sw / r.w, 0, -sh2 / r.h, 0, y0 + sh2 / 2 + r.y * sh2 / r.h, 0, 0, 1, z0, 0, 0, 0, 1); M.multiply(at); const e = M.elements, X = i => (e[i] + e[i + 3]) * W / 2, Y = i => (e[i + 3] - e[i + 1]) * H / 2;
        css = `matrix3d(${[X(0), Y(0), 0, e[3], X(4), Y(4), 0, e[7], 0, 0, 1, 0, X(12), Y(12), 0, e[15]].map(n => +n.toPrecision(9)).join()})`;
      } else {
        // The smallest upright rectangle around what can be seen of the opening.
        let p = [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([a, b]) => { V.set(x0 + a * sw / 2, y0 + b * sh2 / 2, z0, 1).applyMatrix4(M); return [V.x, V.y, V.w]; }); const q = []; p.forEach((a, i) => { const b = p[(i + 1) % 4], E = .1; if (a[2] > E) q.push(a); if (a[2] > E !== b[2] > E) { const t = (E - a[2]) / (b[2] - a[2]); q.push(a.map((n, j) => n + (b[j] - n) * t)); } });
        if (!q.length) return; const lim = n => Math.max(-4, Math.min(4, n)), xs = q.map(a => (lim(a[0] / a[2]) + 1) * W / 2), ys = q.map(a => (1 - lim(a[1] / a[2])) * H / 2), L = Math.min(...xs), U = Math.min(...ys), kx = Math.max(.01, (Math.max(...xs) - L) / r.w), ky = Math.max(.01, (Math.max(...ys) - U) / r.h);
        css = `matrix(${[kx, 0, 0, ky, L - r.x * kx, U - r.y * ky].map(n => +n.toFixed(5)).join()})`;
      }
      if (css !== was) root.style.setProperty('transform', was = css, 'important');
    }

    /* ---- sounds, made here and quiet ---- */
    let ac = null; const wake = () => { try { ac ||= new AudioContext(); ac.resume(); } catch { } };
    function sound(kind, from) {
      if (!ac || ac.state !== 'running' || o.quiet) return; const far = from ? Math.hypot(from.x - me.x, from.y - me.y, from.z - me.z) : 0, loud = .16 / (1 + far * far / 30); if (loud < .004) return; const t = ac.currentTime, g = ac.createGain(); g.connect(ac.destination);
      const [type, a, b, long, k] = { dart: ['square', 480, 90, .09, .7], hit: ['sine', 900, 1500, .12, 1], got: ['sine', 420, 170, .18, 1.2], down: ['triangle', 500, 70, .6, 1.3], sit: ['sine', 130, 70, .14, .9], step: ['sine', 95, 45, .06, .55], click: ['triangle', 620, 420, .05, .5], door: ['triangle', 170, 62, .34, 1.1], crunch: ['sawtooth', 210, 90, .07, .5], toss: ['sine', 260, 620, .16, .5], corn: ['triangle', 300, 520, .18, .8], pour: ['triangle', 190, 420, 1.9, .35], slurp: ['sawtooth', 130, 330, .22, .25], drape: ['triangle', 95, 60, 1.6, .5] }[kind]; const s = ac.createOscillator(); s.type = type; s.frequency.setValueAtTime(a, t); s.frequency.exponentialRampToValueAtTime(b, t + long); g.gain.setValueAtTime(loud * k, t); g.gain.exponentialRampToValueAtTime(.0005, t + long); s.connect(g); s.start(t); s.stop(t + long);
    }

    /* ---- keys and mouse ---- */
    let padded = false; // a controller was used last, so what counts is the middle of the picture, as when the mouse is held
    const locked = () => padded || document.pointerLockElement === box || sh.pointerLockElement === canvas, busy = () => !menu.hidden || typing;
    async function grab() { wake(); menu.hidden = true; canvas.focus({ preventScroll: true }); if (padded) { free = false; return; } try { await canvas.requestPointerLock(); free = false; } catch { free = true; } } // without it, dragging turns the view
    function pause() { keys.clear(); menu.hidden = false; drawMenu(); if (document.pointerLockElement) document.exitPointerLock(); menu.querySelector('button')?.focus(); }
    function drawMenu() {
      const b = (text, go, c) => el('button', { type: 'button', class: c, onclick: go }, text), leave = go => { out.go = go; }, k = (key, text) => [el('dt', {}, el('kbd', {}, key)), el('dd', {}, text)];
      menu.replaceChildren(el('div', { class: 'card', role: 'dialog', 'aria-label': w('The cinema') }, el('h1', {}, w('The cinema')), el('p', {}, news.people.length ? news.people.map(p => p.name).join(', ') : w('You have the place to yourself.')),
        el('div', { class: 'acts' }, b(w('Walk around'), grab, 'main'), b(w('Choose something to watch'), () => leave('browse')), o.page && b(w('Show the page itself'), () => leave('page')), news.host !== false && b(news.darts ? w('Put the foam blasters away') : w('Hand out foam blasters'), () => { out.darts = !news.darts; news.darts = !news.darts; drawMenu(); }), b(w('Leave the cinema'), () => leave('leave'))),
        padded && pad ? el('dl', {}, ...(n => [k(w('Left stick'), w('Walk')), k(w('Right stick'), w('Look around')), k(n.x, w('Doors, switches, sit down or stand up')), k(n.a, w('Jump')), k(n.b, w('Crouch')), k(n.l3, w('Run')), k(n.lb + ' ' + n.rb, w('Choose what is in your hands')), k(n.rt + ' ' + n.lt, w('Use what is in your hands')), k(n.y, w('Play or pause')), k(w('D-pad'), w('Lights, emojis, see yourself')), k(n.view, w('Who is here')), k(n.menu, w('This menu'))])(pad.signs)) : el('dl', {}, k('W A S D', w('Walk')), k(w('Mouse'), w('Look around')), k('E', w('Doors, switches, sit down or stand up')), k('L', w('Change the lights')), k('1 – 4', w('Choose what is in your hands')), k('X', w('Crouch')), k('C', w('Eat popcorn from the machine in the lobby')), k('G', w('Throw popcorn in the air')), k('Q', w('Drink, from the taps behind the counter')), k('R', w('Put your drink in the holder of your seat')), k(w('Shift'), w('Run')), k(w('Space'), w('Jump')), k('F', w('Foam blaster')), k('T', w('Talk')), k('E', w('Play a machine in the lobby')), k('B, 1 – 8', CHEERS.slice(0, 4).join(' ') + ' …'), k('K', w('Play or pause')), k(w('Click'), w('Press controls and switches')), k('V', w('See yourself')), k('Tab', w('Who is here')), k('M', w('This menu')))));
    }
    const talk = on => { typing = on; form.hidden = !on; if (on) { keys.clear(); document.exitPointerLock(); input.value = ''; input.focus(); } else grab(); };
    form.addEventListener('submit', e => { e.preventDefault(); const t = input.value.trim(); if (t) { out.say = t; mine.say(t, time); } talk(false); });
    let moved_ = false; const ring = new T.Mesh(new T.TorusGeometry(.2, .012, 10, 48).rotateX(Math.PI / 2), new T.MeshBasicMaterial({ color: new T.Color(o.colours?.bulb || '#ffc65c').multiplyScalar(1.6), transparent: true, opacity: .9 })); ring.visible = false; scene.add(ring); // lies on the seat that E would take
    function sit() {
      if (me.down) return; const taken = [...others.values()].map(p => p.to?.seat ?? -1);
      if (me.seat >= 0) { Object.assign(me, R.beside(me.seat), { vx: 0, vz: 0, vy: 0, ground: true, seat: -1 }); zoom = 0; } else { const n = R.seatSeen(me, me.yaw, taken); if (n < 0) return; moved_ = true; const s = R.seats[n]; Object.assign(me, { x: s.x, y: s.y, z: s.z, seat: n, armed: false, vx: 0, vz: 0, yaw: Math.atan2(s.x - S.x, s.z - S.z), pitch: 0 }); me.pitch = Math.atan2(S.y - s.y - 1.2, Math.hypot(s.x - S.x, s.z - S.z)); zoom = 1; } sound('sit');
    }
    function shoot() {
      if (!me.armed || me.down || me.seat >= 0 || time - shotAt < .26 || !news.darts) return; shotAt = time; const d = new T.Vector3(0, 0, -1).applyQuaternion(cam.getWorldQuaternion(new T.Quaternion())), a = { x: me.x, y: me.y + R.EYE - .06, z: me.z };
      launch(a, d, news.me ?? -1); acts.push({ k: 'dart', o: [a.x, a.y, a.z].map(n => +n.toFixed(2)), d: [d.x, d.y, d.z].map(n => +n.toFixed(3)) }); sound('dart');
    }
    function launch(a, d, by) { const m = CinemaPeople.foam(), it = R.dart(a, d, by); scene.add(m); darts.push({ it, m }); if (darts.length > 60) { const x = darts.shift(); scene.remove(x.m); CinemaPeople.gone(x.m); } }
    /* ---- doors and lights, the same for everyone in here ---- */
    function change(a, from) { // a: { k: 'door', n, open } or { k: 'light', room, v }
      if (a.k === 'door') { if (!R.DOORS[a.n] || typeof a.open !== 'boolean') return; const d = R.DOORS[a.n]; set.doors[a.n] = a.open; sound('door', from && { x: d.x, y: R.UP, z: d.z }); }
      else { if (!['hall', 'lobby', 'arena'].includes(a.room) || a.v !== null && !Number.isFinite(a.v)) return; set.light[a.room] = a.v; if (!from) { sound('click'); say(a.room); } }
      set.rev++; set = R.tidy(set); if (!from) acts.push(a);
    }
    function say(room) { const v = set.light[room]; lampSays.textContent = v === null ? w('Lights follow the film') : v === 0 ? w('Lights off') : fill('Lights {0}%', Math.round(v * 100)); lampSays.hidden = false; lampTill = time + 1.6; }
    const level = room => set.light[room] ?? (film && news.playing ? .1 : 1), dimTo = (room, v) => change({ k: 'light', room, v: Math.round(Math.min(1, Math.max(0, v)) * 20) / 20 }), flick = room => change({ k: 'light', room, v: level(room) > .1 ? 0 : 1 });
    /* One key for where you are, also from a seat: bright, half, low, off, and in the screen room back to following the film. */
    function lower() { const room = R.roomOf(me), v = set.light[room]; if (v === null) return change({ k: 'light', room, v: .5 }); const next = [.5, .2, 0].find(n => n < v - .01); change({ k: 'light', room, v: next ?? (room === 'hall' ? null : 1) }); }
    const use = () => { if (game >= 0) return quit(); const m = me.seat < 0 && !me.down ? R.arcadeNear(me, me.yaw) : -1; if (m >= 0 && !panel) return play(m); const n = me.seat < 0 && !me.down ? R.doorNear(me, me.yaw) : -1; if (panel) flick(panel.room); else if (n >= 0) change({ k: 'door', n, open: !set.doors[n] }); else if (me.seat < 0 && !me.down && R.tapNear(me, me.yaw) >= 0) pour(R.tapNear(me, me.yaw)); else if (me.seat < 0 && !me.down && R.cornNear(me, me.yaw)) take(); else sit(); };
    /* ---- popcorn: taken at the machine, eaten a handful at a time or thrown in the air ---- */
    const holding = () => bites > 0 && !me.armed && !me.down && game < 0, mouth = p => ({ x: p.x - Math.sin(p.yaw) * .24, y: p.y + (p.flags & R.SIT ? 1.05 : 1.42), z: p.z - Math.cos(p.yaw) * .24 }), HAND = .34;
    const fetched = n => { const b = world.buckets[n]; if (b?.visible) { b.visible = false; served.push({ b, at: time + 20 }); } }; // gone from the counter for everyone, until there is a new one
    function take() { bites = FULLC; me.armed = false; slot = 'corn'; touched = time; sound('corn'); const n = world.buckets.findIndex(b => b.visible); fetched(n); acts.push({ k: 'corn', n }); }
    function empty() { if (bites > 0) return; drop(me); acts.push({ k: 'left' }); }
    function drop(p) { const b = CinemaPopcorn.bucket(), a = { x: p.x + Math.cos(p.yaw) * .45, y: p.y + .3, z: p.z - Math.sin(p.yaw) * .45 }; b.level(0); b.position.set(a.x, (p.flags & R.SIT || me === p && me.seat >= 0 ? p.y : Math.max(-1, R.ground(a, .1))) + .1, a.z); b.rotation.set(Math.PI / 2, 0, p.yaw * 3); scene.add(b); litter.push({ b, at: time + 60 }); if (litter.length > 24) bin(0); }
    function bin(i) { const [x] = litter.splice(i, 1); scene.remove(x.b); CinemaPeople.gone(x.b); }
    function eat() { if (!holding() || time - Math.max(ateAt, threwAt) < .42) return; ateAt = time; bites--; mine.eat(); sound('crunch'); setTimeout(() => !over && sound('crunch'), 130); fly.toss(mouth({ ...me, flags: me.seat >= 0 ? R.SIT : 0 }), { x: 0, y: -1, z: 0 }, 2, .4, .25); acts.push({ k: 'eat' }); empty(); }
    const upward = (p, pitch) => { const c = Math.cos(pitch) * .5, d = { x: -Math.sin(p.yaw) * c, y: 1, z: -Math.cos(p.yaw) * c }, l = Math.hypot(d.x, d.y, d.z); return { x: d.x / l, y: d.y / l, z: d.z / l }; };
    function handful(p, pitch, it) { it.toss(); fly.toss({ x: p.x - Math.sin(p.yaw) * HAND + Math.cos(p.yaw) * .18, y: p.y + (p.flags & R.SIT ? 1.3 : 1.75), z: p.z - Math.cos(p.yaw) * HAND - Math.sin(p.yaw) * .18 }, upward(p, pitch), 22, 4, .8); }
    function throwUp() { if (!holding() || time - Math.max(ateAt, threwAt) < .5) return; threwAt = time; bites = Math.max(0, bites - 2); handful({ ...me, flags: me.seat >= 0 ? R.SIT : 0 }, me.pitch, mine); sound('toss'); acts.push({ k: 'toss' }); empty(); }
    function snacking(dt) {
      fly.tick(dt); served = served.filter(s => { if (time < s.at) return true; s.b.visible = true; return false; }); for (let i = litter.length - 1; i >= 0; i--) if (time > litter[i].at) bin(i);
      const on = holding(); corn.visible = on && !behind; if (on) { const e = Math.max(0, 1 - (time - ateAt) * 3.2), t = Math.max(0, 1 - (time - threwAt) * 3), k = fov / 62; corn.level(bites / FULLC); corn.scale.setScalar(.62 * k); corn.position.set(-.17 * k, (-.19 + Math.sin(e * Math.PI) * .035 + Math.sin(t * Math.PI) * .09 + Math.sin(time * 9) * Math.min(1, Math.hypot(me.vx, me.vz) / 4) * .006) * k, -.42); corn.rotation.set(.16 + e * .2, 0, -.06); }
      snack.hidden = !on || busy() || slot !== 'corn' || me.seat >= 0 && time - touched > 6; if (on) snack.style.setProperty('--full', Math.round(bites / FULLC * 100) + '%');
    }
    snack.append('🍿', el('i'), el('kbd', {}, 'C'), w('Eat'), el('kbd', {}, 'G'), w('Throw'));
    /* ---- drinks: a cup is filled at one of the taps behind the counter, carried, and put in the holder of a seat ---- */
    let drink = null, sipAt = -9, pours = []; { const d = o.drink; if (d && R.TAPS[d.t] && d.left > 0 && d.left <= CinemaDrinks.SIPS) drink = { t: d.t, left: d.left, put: !!d.put && me.seat >= 0 }; }
    const mug = CinemaDrinks.glass(), mine2 = CinemaDrinks.glass(); cam.add(mug); scene.add(mine2); mug.visible = mine2.visible = false; // in the hand, and in the holder
    function flow(n, own) { const old = pours.findIndex(p => p.n === n); if (old >= 0) { scene.remove(pours[old].m); CinemaPeople.gone(pours[old].m); pours.splice(old, 1); } const m = CinemaDrinks.pouring(n); scene.add(m); pours.push({ n, own, m, at: time }); }
    function pour(n) { if (pours.some(p => p.own || p.n === n)) return; drink = null; me.armed = false; flow(n, true); sound('pour'); acts.push({ k: 'pour', n }); }
    function sip() { if (!drink || me.armed || me.down || game >= 0 || time - sipAt < .8) return; sipAt = time; drink.left--; mine.eat(); sound('slurp'); acts.push({ k: 'sip' }); if (drink.left <= 0) drink = null; }
    function putDown() { if (!drink || me.seat < 0 || me.down) return; drink.put = !drink.put; sound('click'); }
    function drinking(dt) {
      pours = pours.filter(p => { const u = (time - p.at) / CinemaDrinks.FILL; if (u < 1) { p.m.tick(u, time); return true; } scene.remove(p.m); CinemaPeople.gone(p.m); if (p.own && !me.down && Math.hypot(me.x - R.TAPS[p.n].x, me.z - R.TAPS[p.n].z) < 3) { drink = { t: R.TAPS[p.n].t, left: CinemaDrinks.SIPS, put: false }; slot = 'drink'; touched = time; sound('click'); } return false; });
      if (drink && me.seat < 0) drink.put = false; const e = Math.sin(Math.min(1, Math.max(0, 1 - (time - sipAt) * 1.6)) * Math.PI), stands = !!drink?.put && e < .05, inHand = drink && !me.armed && !me.down && game < 0 && !behind && !stands; mug.visible = !!inHand; mine2.visible = stands && !behind;
      if (drink) for (const g of [mug, mine2]) { if (g.userData.t !== drink.t) { g.userData.t = drink.t; g.tone(drink.t); } g.level(drink.left / CinemaDrinks.SIPS); }
      if (inHand) { const k = fov / 62; mug.scale.setScalar(.8 * k); mug.position.set((.17 - e * .1) * k, (-.17 + e * .06 + Math.sin(time * 9 + 1) * Math.min(1, Math.hypot(me.vx, me.vz) / 4) * .006) * k, -.42 + e * .06); mug.rotation.set(.12 + e * .35, 0, .05); const go = Math.min(1, Math.hypot(me.vx, me.vz) / 4); mug.slosh(Math.sin(time * 8.5) * .07 * go + Math.sin(time * 1.7) * .01, Math.sin(time * 7.1 + 1) * .09 * go); } if (stands) { const h = R.holder(me); mine2.position.set(h.x, h.y, h.z); }
      gulp.hidden = !drink || busy() || me.armed || game >= 0 || slot !== 'drink' || me.seat >= 0 && time - touched > 6; if (drink) { gulp.style.setProperty('--full', drink.left * 100 / CinemaDrinks.SIPS + '%'); gulp.style.bottom = '20px'; const s = me.seat < 0 ? '' : drink.put ? 'Take it again' : 'Put it in the holder'; if (s !== gulp.dataset.s) { gulp.dataset.s = s; place.hidden = !s; place.replaceChildren(...(s ? [el('kbd', {}, 'R'), w(s)] : [])); } }
    }
    const place = el('span', { hidden: true }); gulp.append('🥤', el('i'), el('kbd', {}, 'Q'), w('Drink'), place);
    /* ---- the bar: what the mouse does, chosen with 1 to 4 or the wheel. B turns it into the emojis. ---- */
    let slot = 'hands', cheers = false, touched = 0, drawn = ''; const has = { hands: () => true, darts: () => news.darts && me.seat < 0, corn: () => bites > 0, drink: () => !!drink }, ICON = { hands: '✋', darts: '🔫', corn: '🍿', drink: '🥤' }, SLOTS = Object.keys(ICON), inUse = () => me.armed ? 'darts' : slot;
    function choose(s) { touched = time; if (!SLOTS.includes(s) || me.down || game >= 0 || !has[s]()) return; me.armed = s === 'darts'; slot = s === 'darts' ? 'hands' : s; sound('click'); }
    function nextSlot(by) { const l = SLOTS.filter(s => has[s]()), at = Math.max(0, l.indexOf(inUse())); choose(l[(at + by + l.length) % l.length]); }
    function emoji(n) { const c = CHEERS[n - 1]; touched = time; if (c && time - tired > .35) { tired = time; out.cheer = c; mine.cheer(c); cheers = false; } }
    function barring() {
      if (!has[slot]()) slot = 'hands'; belt.hidden = busy() || game >= 0 || !!me.down; belt.classList.toggle('calm', me.seat >= 0 && time - touched > 4);
      const now = JSON.stringify([cheers, padded, emojiAt, inUse(), bites, drink?.left, SLOTS.map(s => !!has[s]())]); if (now === drawn) return; drawn = now;
      belt.replaceChildren(...(cheers ? CHEERS.map((c, n) => el('div', { class: 'slot' + (padded && n === emojiAt ? ' on' : '') }, el('b', {}, padded ? '' : String(n + 1)), el('span', {}, c))) : SLOTS.map((s, n) => { const full = s === 'corn' ? bites / FULLC : s === 'drink' && drink ? drink.left / CinemaDrinks.SIPS : 0, d = el('div', { class: 'slot' + (inUse() === s ? ' on' : '') + (has[s]() ? '' : ' none') }, el('b', {}, padded ? '' : String(n + 1)), el('span', {}, ICON[s]), full > 0 && el('i')); d.style.setProperty('--full', full * 100 + '%'); return d; })));
    }
    const DO = { KeyB: () => { cheers = !cheers; touched = time; }, KeyX: () => { if (me.seat < 0 && !me.down) crouch = !crouch; }, KeyC: eat, KeyG: throwUp, KeyE: use, KeyL: () => { if (!me.down) lower(); }, KeyF: () => { if (news.darts && me.seat < 0 && !me.down) choose(me.armed ? 'hands' : 'darts'); }, KeyT: () => talk(true), KeyM: pause, KeyK: toggle, KeyQ: sip, KeyR: putDown, KeyV: () => { behind = !behind; } };
    /* On a page of a service these keys must not reach its player, where Space would pause the film. */
    function key(e) {
      if (over || !o.page && sh.activeElement == null) return; const down = e.type === 'keydown'; if (/^F\d+$/.test(e.key) || e.ctrlKey || e.altKey || e.metaKey) return; e.stopImmediatePropagation();
      if (typing) { if (down && e.key === 'Escape') { e.preventDefault(); talk(false); } return; } if (!menu.hidden) { if (down && e.code === 'KeyM') grab(); return; }
      if (e.code === 'Escape') { if (down && free) pause(); return; } e.preventDefault(); if (e.code === 'Tab') { score.hidden = !down; if (down) drawScore(); return; } if (game >= 0 && PAD[e.code]) { if (onlyLook) return; if (!down) games[game].it.free(PAD[e.code]); else if (!e.repeat) { wake(); games[game].it.press(PAD[e.code]); } return; } if (!down) { keys.delete(e.code); return; } if (e.repeat) return; if (game >= 0 && !['KeyE', 'KeyT', 'KeyM', 'KeyK'].includes(e.code) && !e.code.startsWith('Digit')) return; wake(); keys.add(e.code); DO[e.code]?.(); const n = /^Digit([1-8])$/.exec(e.code); if (n) { if (cheers || game >= 0) emoji(+n[1]); else choose(SLOTS[n[1] - 1]); }
    }
    for (const t of ['keydown', 'keyup', 'keypress']) addEventListener(t, key, true);
    function first() { if (panel) panel.u < .5 ? dimTo(panel.room, (.896 - panel.v) / .792) : flick(panel.room); else if (!press()) { if (me.armed) shoot(); else if (!free) { touched = time; if (slot === 'drink') sip(); else if (slot === 'corn') eat(); } } }
    function second() { touched = time; if (slot === 'drink') putDown(); else if (slot === 'corn') throwUp(); }
    const look = (x, y) => { if (game >= 0) return; const k = .0021 * fov / 62; me.yaw -= x * k; me.pitch = Math.max(-1.5, Math.min(1.5, me.pitch - y * k)); };
    const move = e => { if (padded) { if (Math.abs(e.movementX) + Math.abs(e.movementY) < 4) return; padded = false; if (!locked() && menu.hidden) free = true; told = '?'; } const b = canvas.getBoundingClientRect(); spot = { x: (e.clientX - b.left) / b.width * 2 - 1, y: 1 - (e.clientY - b.top) / b.height * 2 }; if (locked()) look(e.movementX, e.movementY); else if (free && e.buttons & 1 && !busy()) look(-e.movementX * 1.6, -e.movementY * 1.6); };
    const lock = () => { if (!locked() && !typing && !over && menu.hidden && !free) pause(); }, blur = () => keys.clear();
    for (const t of ['pointermove', 'pointerdown', 'pointerup', 'mousedown', 'mouseup', 'mousemove', 'click', 'dblclick', 'contextmenu', 'wheel']) box.addEventListener(t, e => e.stopPropagation(), { passive: true }); canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerdown', e => { wake(); if (busy()) return; if (game >= 0 && (locked() || free)) { if (!onlyLook && games[game].it.state !== 'play') games[game].it.press('fire'); return; } if (locked() || free) { if (e.button === 0) { if (free) { move(e); pointAt(); } first(); } else if (e.button === 2 && !free) second(); } else grab(); }); canvas.addEventListener('wheel', e => { if (panel) dimTo(panel.room, level(panel.room) - Math.sign(e.deltaY) * .1); else if (me.seat >= 0) zoom = Math.max(-.6, Math.min(1.35, zoom - Math.sign(e.deltaY) * .12)); else if (!busy() && game < 0) nextSlot(Math.sign(e.deltaY)); }, { passive: true }); canvas.addEventListener('contextmenu', e => e.preventDefault());
    /* ---- a controller: left stick walks, right stick looks, and the buttons do what the keys do ---- */
    const pads = CinemaPads.reader(o.gamepads); let pad = null, held_ = {}, emojiAt = 0; const STICK = { left: g => g.move.x < -.5, right: g => g.move.x > .5, up: g => g.move.y < -.5, down: g => g.move.y > .5 };
    function focusNext(by) { const l = [...menu.querySelectorAll('button')], at = l.indexOf(sh.activeElement); l[(at + by + l.length) % l.length]?.focus(); }
    function padding(now) {
      const g = pad = o.pad === false || !document.hasFocus() && !o.gamepads ? null : pads.read(); if (!g) return false;
      const used = g.pressed.size > 0 || g.move.x || g.move.y || g.look.x || g.look.y; if (used && !padded) { padded = true; free = false; told = '?'; if (!menu.hidden) { drawMenu(); menu.querySelector('button')?.focus(); } } if (!padded) return false; if (g.pressed.size) wake();
      const hit = b => g.pressed.has(b), dir = {}; for (const k in STICK) { const on = g.down.has(k) || STICK[k](g); dir[k] = on && !held_[k] ? 1 : !on && held_[k] ? -1 : 0; held_[k] = on; }
      if (typing) { if (hit('b')) talk(false); return used; }
      if (!menu.hidden) { if (dir.right > 0 || dir.down > 0) focusNext(1); if (dir.left > 0 || dir.up > 0) focusNext(-1); if (hit('a')) sh.activeElement?.click(); else if (hit('b') || hit('menu')) grab(); return used; }
      if (hit('menu')) { pause(); return used; } score.hidden = !g.down.has('view'); if (hit('view')) drawScore();
      if (game >= 0) { if (hit('b') || hit('x')) { quit(); return used; } if (onlyLook) return used; const it = games[game].it; for (const k in dir) dir[k] > 0 ? it.press(k) : dir[k] < 0 && it.free(k); if (hit('a')) it.press('fire'); if (g.let.has('a')) it.free('fire'); return used; }
      if (cheers) { if (hit('left') || hit('lb')) emojiAt = (emojiAt + 7) % 8; if (hit('right') || hit('rb')) emojiAt = (emojiAt + 1) % 8; if (hit('a') || hit('rt')) { emoji(emojiAt + 1); return used; } if (hit('b') || hit('up')) cheers = false; touched = time; drawn = hit('left') || hit('right') || hit('lb') || hit('rb') ? '' : drawn; return used; }
      if (hit('x')) use(); if (hit('y')) toggle(); if (hit('b') || hit('r3')) DO.KeyX(); if (hit('lb')) nextSlot(-1); if (hit('rb')) nextSlot(1); if (hit('rt')) first(); if (hit('lt')) second(); if (hit('right')) behind = !behind; if (hit('left')) { cheers = true; touched = time; }
      if (me.seat >= 0) { if (g.down.has('up')) zoom = Math.min(1.35, zoom + .02); if (g.down.has('down')) zoom = Math.max(-.6, zoom - .02); } else { if (hit('down')) DO.KeyL(); if (hit('up') && panel) dimTo(panel.room, level(panel.room) + .1); }
      return used;
    }
    const buzz = (strong, ms) => { if (padded) pad?.pad.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: strong })?.catch?.(() => { }); };
    document.addEventListener('pointerlockchange', lock); addEventListener('blur', blur);

    /* ---- what others did ---- */
    const nameOf = id => id === news.me ? w('You') : others.get(id)?.name || w('Someone'), vec = a => Array.isArray(a) && a.length === 3 && a.every(n => Number.isFinite(n) && Math.abs(n) < 100) ? { x: a[0], y: a[1], z: a[2] } : null;
    function line(who, text) { const p = el('p', {}, who && el('b', {}, who), String(text).slice(0, 300)); lines.append(p); while (lines.children.length > 5) lines.firstChild.remove(); setTimeout(() => { p.style.opacity = 0; setTimeout(() => p.remove(), 450); }, 8000); }
    function heard(id, a) {
      const p = others.get(id); if (!p || !a) return;
      if (a.k === 'dart' && news.darts) { const from = vec(a.o), d = vec(a.d); if (from && d && Math.abs(Math.hypot(d.x, d.y, d.z) - 1) < .05 && Math.hypot(from.x - p.now.x, from.z - p.now.z) < 4 && time - p.shot > .12) { p.shot = time; launch(from, d, id); sound('dart', from); } }
      else if (a.k === 'hit' && a.to === news.me && news.darts && !me.down && me.seat < 0 && time - p.struck > .12) { p.struck = time; me.hurtAt = time; me.life--; buzz(.5, 160); hurt.animate([{ opacity: .75 }, { opacity: 0 }], 380); sound('got'); if (me.life <= 0) { me.down = 3.2; me.armed = false; acts.push({ k: 'down', by: id }); fell(news.me, id); } }
      else if (a.k === 'down') fell(id, a.by); else if (['eat', 'toss', 'left', 'corn'].includes(a.k)) { if (a.k === 'eat' || a.k === 'toss') { if (time - (p.ate || -9) < .2) return; p.ate = time; } /* the last bite and the empty bucket come together */ const q = p.now; if (!q) return; if (a.k === 'eat') { p.it.eat(); sound('crunch', q); fly.toss(mouth(q), { x: 0, y: -1, z: 0 }, 2, .4, .25); } else if (a.k === 'toss') { handful(q, q.pitch, p.it); sound('toss', q); } else if (a.k === 'left') { if (time - (p.left || -9) > 3) { p.left = time; drop(q); } } else if (time - (p.took || -9) > 1) { p.took = time; fetched(a.n ?? world.buckets.findIndex(b => b.visible)); sound('corn', q); } }
      else if (a.k === 'door' || a.k === 'light') change(a, p); else if (a.k === 'game') gameOf(id, a); else if (a.k === 'curtain') { if (film) drapes.part(); }
      else if (a.k === 'pour') { if (R.TAPS[a.n] && p.now && time - (p.poured || -9) > 1) { p.poured = time; flow(a.n); sound('pour', p.now); } } else if (a.k === 'sip') { if (time - (p.sipped || -9) > .4) { p.sipped = time; if (!p.now) return; p.it.eat(); sound('slurp', p.now); } }
    }
    function fell(who, by) { scores.set(by, (scores.get(by) || 0) + 1); line('', `${nameOf(by)} → ${nameOf(who)}`); sound('down', who === news.me ? null : others.get(who)?.now); if (!score.hidden) drawScore(); }
    const drawScore = () => score.replaceChildren(el('h2', {}, w('Who is here')), ...[{ id: news.me, name: w('You') }, ...news.people].map(p => el('div', {}, el('span', {}, p.name), el('b', {}, String(scores.get(p.id) || 0)))));
    const flagged = () => (me.seat >= 0 ? R.SIT : 0) | (me.armed ? R.ARMED : 0) | (me.down ? R.DOWN : 0) | (holding() ? R.CORNY : 0) | (menu.hidden ? 0 : R.AWAY) | (drink ? R.CUP | (drink.put ? R.PUT : 0) | drink.t << R.TASTE : 0) | (me.low ? R.LOWER : 0);
    function step(n) {
      if (n.pos != null && (!news.playing || Math.abs(n.pos - where()) > 1.2 || n.playing !== news.playing)) { news.pos = n.pos; heardAt = time; } delete n.pos;
      const had = JSON.stringify([news.people.map(p => p.name), news.darts, news.host]); news = { ...news, ...n }; if (!news.darts) me.armed = false; film = !!o.page; announce(); if (n.set && R.tidy(n.set).rev > set.rev) set = R.tidy(n.set); news.set = undefined; if (n.art !== undefined) hang(n.art); news.art = undefined;
      const here = new Set(news.people.map(p => p.id)); for (const [id, p] of others) if (!here.has(id)) { p.it.away(); others.delete(id); }
      for (const p of news.people) { let x = others.get(p.id); const look = CinemaPeople.tidy(p.look), same = JSON.stringify(look); if (x && (x.same !== same || x.name !== p.name)) { x.it.away(); others.delete(p.id); x = null; } if (!x) { x = { name: p.name, same, it: CinemaPeople.make(scene, p.name, look, world.glow, w('Browsing')), now: null, to: null, shot: 0, struck: 0 }; x.it.show(false); others.set(p.id, x); } }
      for (const [id, a] of Object.entries(n.at || {})) { const p = others.get(+id), s = R.unpack(a); if (!p || !s) continue; p.to = s; p.since = time; if (!p.now || Math.hypot(s.x - p.now.x, s.y - p.now.y, s.z - p.now.z) > 5) p.now = { ...s, pace: 0 }; if (s.seat >= 0 && s.seat === me.seat && +id < news.me) sit(); }
      for (const [id, a] of n.acts || []) heard(id, a);
      for (const l of n.lines || []) { const p = others.get(l.id); if (l.cheer) p?.it.cheer(l.text); else { if (p) p.it.say(l.text, time); line(l.who, l.text); } } n.lines = n.acts = n.at = undefined; news.lines = news.acts = news.at = undefined;
      if (!menu.hidden && had !== JSON.stringify([news.people.map(p => p.name), news.darts, news.host])) drawMenu();
      const flags = flagged(), r = { ...out, at: R.pack({ ...me, flags }), acts, behind, set, bites, drink, best: games.map(a => a.it.best), scores: Object.fromEntries(scores) }; out = {}; acts = []; return r;
    }

    /* ---- every frame ---- */
    const size = () => { const b = o.page ? { left: 0, top: 0, width: innerWidth, height: innerHeight } : o.area(); if (!o.page) Object.assign(box.style, { left: b.left + 'px', top: b.top + 'px', right: 'auto', bottom: 'auto', width: b.width + 'px', height: b.height + 'px' }); return [Math.max(2, b.width), Math.max(2, b.height)]; };
    let sized = '';
    function frame(now) {
      if (over) return; requestAnimationFrame(frame);
      // The film needs the graphics card too. Sitting still, 30 pictures a second are plenty for the room around it; the film itself is not part of them.
      const padUsed = padding(now); if (over) return;
      const moved = `${padUsed ? now : ''}${me.yaw},${me.pitch},${zoom},${keys.size},${menu.hidden}`; if (moved !== frame.was) { frame.was = moved; frame.calm = now; } const resting = film && me.seat >= 0 && game < 0 && now - frame.calm > 1500 && Math.abs(fov - (frame.fov ?? 0)) < .01; frame.fov = fov; if (now - drew < (resting ? 1000 / 30 : 1000 / 60) - 4) return; drew = now;
      const dt = Math.min(.1, (now - last) / 1000); last = now; time += dt; const [W, H] = size(), key = `${W}x${H}x${ratio}`; if (key !== sized) { sized = key; gl.setPixelRatio(ratio); gl.setSize(W, H, false); cam.aspect = W / H; lookAt = 0; }
      if (o.page && now - lookAt > 2000) { lookAt = now; measure(); }
      const f = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) - (padded && pad ? pad.move.y : 0), s = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0) + (padded && pad ? pad.move.x : 0), sin = Math.sin(me.yaw), cos = Math.cos(me.yaw), still = busy() || me.down || game >= 0, by = b => padded && !!pad?.down.has(b), sprint = by('l3') || (frame.sprint && padded && !!pad && Math.hypot(pad.move.x, pad.move.y) > .5); frame.sprint = sprint; if (padded && pad && !still && !cheers) { const k = 2.6 * fov / 62 * dt, q = v => v * Math.abs(v); me.yaw -= q(pad.look.x) * k * 1.25; me.pitch = Math.max(-1.5, Math.min(1.5, me.pitch - q(pad.look.y) * k)); }
      if (me.down && (me.down -= dt) <= 0) Object.assign(me, R.person(R.SPAWNS[Math.floor(Math.random() * R.SPAWNS.length)]), { down: 0, life: FULL, yaw: 0, pitch: 0 });
      if (me.life < FULL && !me.down && time - me.hurtAt > 7) { me.life = FULL; }
      R.doors(set.doors, me); if (me.seat < 0) R.walk(me, still ? { x: 0, z: 0 } : { x: s * cos - f * sin, z: -s * sin - f * cos, run: sprint || keys.has('ShiftLeft') || keys.has('ShiftRight'), jump: (keys.has('Space') || by('a')) && !crouch, low: crouch }, dt); if (keys.has('Space') || by('a') && !cheers) crouch = false; if (me.seat >= 0 || me.down) { crouch = false; me.low = false; }
      // Walking gets one up from a seat, but never into one: that takes E. Who was still walking as they sat down has to let go first.
      if (Math.abs(f) + Math.abs(s) < .2) moved_ = false; else if (me.seat >= 0 && !still && !moved_ && Math.max(Math.abs(f), Math.abs(s)) > .6) { moved_ = true; sit(); }
      const pace = me.seat < 0 ? Math.hypot(me.vx, me.vz) : 0; if (pace > 1 && me.ground && (frame.gone = (frame.gone || 0) + pace * dt) > 1.7) { frame.gone = 0; sound('step'); }
      // Steps are smoothed for the eye.
      eye += (me.y - eye) * (Math.abs(me.y - eye) > 1.2 ? 1 : 1 - Math.exp(-dt * 14)); const tall = me.down ? .5 : me.seat >= 0 ? 1.2 : R.EYE - (bent += ((me.low ? 1 : 0) - bent) * (1 - Math.exp(-dt * 12))) * (R.EYE - R.LOW); cam.position.set(me.x, eye + tall, me.z); cam.rotation.set(me.pitch, me.yaw, me.down ? .5 : 0);
      if (leant > .002) { const a = games[machineAt], k = leant * leant * (3 - 2 * leant); cam.position.lerp(ray.set(-10.3, R.UP + 1.42, a.z), k); }
      if (behind && game < 0) { const back = new T.Vector3(0, 0, 1).applyEuler(cam.rotation), a = { x: me.x, y: eye + tall + .25, z: me.z }, b = { x: a.x + back.x * 3, y: a.y + back.y * 3, z: a.z + back.z * 3 }; let t = 1; for (const q of R.solids) { if (q.look === 'none' && (q.door == null || q.off)) continue; const m = R.meets(a, b, q, .12); if (m != null && m < t) t = m; } cam.position.set(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t); }
      const far = Math.hypot(me.x - S.x, me.z - S.z), fill = 2 * Math.atan(Math.max(opening.scale.y / 2, opening.scale.x / 2 / (W / H)) * 1.24 / far) * 180 / Math.PI, want = me.seat >= 0 && !behind ? Math.max(14, Math.min(85, 62 + (fill - 62) * zoom)) : 62; fov += ((game >= 0 ? Math.max(42, Math.min(75, 2 * Math.atan(Math.max(.3, .4 / (W / H)) / .675) * 180 / Math.PI)) : want) - fov) * (1 - Math.exp(-dt * 7)); cam.fov = fov; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
      mine.show(behind && game < 0); mine.update({ ...me, y: eye, pace, flags: flagged() }, dt, time); if (!behind || game >= 0) mine.show(false);
      held.visible = me.armed && !behind && !me.down; const kick = Math.max(0, 1 - (time - shotAt) * 7); held.position.set(.15, -.125 + Math.sin(time * 9) * Math.min(1, pace / 4) * .008, -.34 + kick * .05); held.rotation.x = kick * .12;
      for (const p of others.values()) { const t = p.to; if (!t) continue; const q = p.now, k = 1 - Math.exp(-dt * 11), x = q.x, z = q.z; for (const a of ['x', 'y', 'z', 'pitch']) q[a] += (t[a] - q[a]) * k; q.yaw += Math.atan2(Math.sin(t.yaw - q.yaw), Math.cos(t.yaw - q.yaw)) * k; q.flags = t.flags; q.pace += (Math.hypot(q.x - x, q.z - z) / Math.max(dt, .001) - q.pace) * Math.min(1, dt * 8); p.it.show(!(game >= 0 && Math.hypot(q.x + 10.3, q.z - games[game].z) < .75)); p.it.update(q, dt, time); } // whoever plays does not stand in the way of somebody who leans in
      const marks = [...others].filter(([, p]) => p.now).map(([id, p]) => ({ id, x: p.now.x, y: p.now.y, z: p.now.z, safe: !!(p.now.flags & (R.SIT | R.DOWN)), low: !!(p.now.flags & R.LOWER) })); if (news.me != null) marks.push({ id: news.me, x: me.x, y: me.y, z: me.z, safe: me.seat >= 0, low: me.low });
      for (let i = darts.length - 1; i >= 0; i--) { const d = darts[i]; if (!d.stuck) { const h = R.fly(d.it, dt, marks); if (h?.wall) { d.stuck = time + 8; if (d.it.by === (news.me ?? -1) && !round?.done && R.struck(d.it, goal)) { d.stuck = 1e-9; scored(); } } else if (h) { if (d.it.by === news.me) { acts.push({ k: 'hit', to: h.person }); aim.classList.add('hit'); setTimeout(() => aim.classList.remove('hit'), 130); } others.get(h.person)?.it.hit(); sound('hit', d.it); d.stuck = 1e-9; } d.m.position.set(d.it.x, d.it.y, d.it.z); d.m.lookAt(d.it.x - d.it.vx, d.it.y - d.it.vy, d.it.z - d.it.vz); } if (d.stuck && time > d.stuck || d.it.age > 5) { scene.remove(d.m); CinemaPeople.gone(d.m); darts.splice(i, 1); } }
      opening.visible = film; poster.visible = !film; gaming(dt); draping(dt); world.tick(dt, film && (news.playing && !cue?.stop || !!cue && !cue.stop), time, R.roomOf(me), set, panel, [{ x: me.x, z: me.z, pace }, ...[...others.values()].filter(p => p.now).map(p => p.now)], drapes.at); if (film && region) turn(W, H); cam.updateMatrixWorld(); picture.size(W, H, ratio); picture.draw([opening, poster]);
      const near = !busy() && !me.down && !(me.armed && me.z > 9) ? pointAt() : (over3 = null, false); panel = game < 0 && !busy() && !me.down && !me.armed && me.seat < 0 && !behind ? R.panelAt(cam.position, ray.clone()) : null; if (lampTill && time > lampTill) { lampTill = 0; lampSays.hidden = true; } drawDesk(); practice(dt); snacking(dt); drinking(dt); barring(); canvas.style.cursor = free && (over3 || panel) ? 'pointer' : ''; aim.classList.toggle('on', !!over3 || !!panel);
      aim.hidden = busy() || game >= 0 || (free ? me.seat >= 0 : me.seat >= 0 && !near) || behind && !me.armed; aim.classList.toggle('armed', me.armed); life.hidden = !me.armed && me.life === FULL; if (life.dataset.n !== String(me.life)) { life.dataset.n = me.life; life.replaceChildren(...Array.from({ length: FULL }, (_, i) => el('i', { class: i < me.life ? 'on' : '' }))); }
      if (game >= 0) tell(busy() || !onlyLook && games[game].it.state === 'play' ? '' : onlyLook ? 'away' : 'quit'); else if (!busy() && me.seat < 0 && !me.down) { const n = R.seatSeen(me, me.yaw, [...others.values()].map(p => p.to?.seat ?? -1)); if (n >= 0) ring.position.set(R.seats[n].x, R.seats[n].y + .635, R.seats[n].z - .06); const d = R.doorNear(me, me.yaw); tell(panel ? 'light' : R.arcadeNear(me, me.yaw) >= 0 ? games[R.arcadeNear(me, me.yaw)].guest ? 'watch' + nameOf(games[R.arcadeNear(me, me.yaw)].guest.id) : 'game' : d >= 0 ? set.doors[d] ? 'shut' : 'open' : R.tapNear(me, me.yaw) >= 0 ? pours.some(p => p.own) ? '' : 'pour' : R.cornNear(me, me.yaw) ? bites < CinemaPopcorn.BITES ? 'corn' : '' : n >= 0 ? 'sit' : ''); } else tell(me.seat >= 0 && !busy() && time - (frame.satAt ||= time) < 5 ? 'up' : ''); if (me.seat < 0) frame.satAt = 0;
      // A slower PC gets fewer pixels instead of fewer pictures a second.
      if (!resting) took += dt; if (!resting && ++frames === 90) { const a = took / frames; if (a > 1 / 42 && !picture.less() && ratio > .6) ratio = Math.max(.6, ratio * .85); frames = took = 0; }
    }
    let told = ''; function tell(k) { ring.visible = k === 'sit'; if (k === told) return; told = k; hint.hidden = !k; if (k) hint.replaceChildren(el('kbd', {}, padded && pad ? pad.signs.x : 'E'), k.startsWith('watch') ? fill('Watch {0}', k.slice(5)) : w({ sit: 'Sit down', up: 'Stand up', open: 'Open the door', shut: 'Shut the door', light: 'Lights on or off', corn: 'Take popcorn', pour: 'Fill a cup', game: 'Play this machine', quit: 'Stop playing', away: 'Stop watching' }[k]), k === 'light' && !padded ? el('kbd', { style: 'margin-left:14px' }, w('Wheel')) : '', k === 'light' && !padded ? w('Brighter or dimmer') : ''); }
    function stop() {
      if (over) return; over = true; if (Element.prototype.getBoundingClientRect === sane) Element.prototype.getBoundingClientRect = rect; if (document.pointerLockElement) document.exitPointerLock(); for (const t of ['keydown', 'keyup', 'keypress']) removeEventListener(t, key, true); document.removeEventListener('pointerlockchange', lock); removeEventListener('blur', blur); box.remove(); scene.traverse(x => { x.geometry?.dispose(); for (const m of [x.material].flat()) { m?.map?.dispose(); m?.dispose(); } }); gl.dispose(); gl.forceContextLoss(); ac?.close();
      for (const e of [...asleep.keys()]) wake1(e);
      if (o.page) { before == null ? root.removeAttribute('style') : root.setAttribute('style', before); if (window.__foyer) window.__foyer.covered = false; dispatchEvent(new Event('resize')); }
    }
    hang(o.art); if (o.bites > 0) bites = Math.min(FULLC, Math.round(o.bites)); announce(); R.doors(set.doors, me); if (o.walking) { menu.hidden = true; canvas.focus({ preventScroll: true }); free = true; grab(); } else { drawMenu(); menu.querySelector('button').focus({ preventScroll: true }); } requestAnimationFrame(frame);
    return { step, stop, test: { asleep, ring, get menuHidden() { return menu.hidden; }, choose, get slot() { return inUse(); }, crouch: v => { crouch = v; }, drapes, toggle, pour, sip, putDown, get cue() { return cue; }, get drink() { return drink; }, set drink(v) { drink = v; }, get pours() { return pours; }, mug, games, play, quit, get game() { return game; }, get onlyLook() { return onlyLook; }, me, use, take, eat, throwUp, fly, litter, get bites() { return bites; }, lower, get set() { return set; }, get panel() { return panel; }, others, world, cam, darts, opening, get ratio() { return ratio; }, get flat() { return flat; }, picture, set flat(v) { flat = v; }, sit, shoot, grab, keys, sh, get region() { return region; }, gl } };
  }
  return { open };
})();
