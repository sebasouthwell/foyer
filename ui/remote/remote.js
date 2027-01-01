'use strict';
const $ = s => document.querySelector(s);
const el = (t, p = {}, ...k) => { const e = document.createElement(t); for (const [a, v] of Object.entries(p)) a.startsWith('on') ? e.addEventListener(a.slice(2), v) : v != null && e.setAttribute(a, v); e.append(...k.filter(Boolean)); return e; };
let status = null, services = [], held = false, timer, paired = false, request, countdown, lastLists = '';
const toast = t => { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(timer); timer = setTimeout(() => e.classList.remove('on'), 2600); };
async function call(path, body) {
  const r = await fetch(path, body === undefined ? { signal: AbortSignal.timeout?.(path === '/v1/status' ? 4000 : 20000) } : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (r.status === 401 && !path.startsWith('/pair')) { show(false); keep.clear(); throw Error('unpaired'); }
  if (!r.ok) throw Object.assign(Error(j.error || say('That did not work.')), { code: r.status });
  return j;
}
function show(on) { const fresh = on && $('#remote').hidden; paired = on; $('#pair').hidden = on; $('#remote').hidden = !on; if (fresh) move($('#remote'), { opacity: [0, 1] }, 260); }

/* Movement answers a press or a change on the PC, never a refresh in the background. None of it for people who ask for less. */
const still = matchMedia('(prefers-reduced-motion: reduce)');
const move = (e, frames, ms = 240, how = {}) => still.matches || !e?.animate ? null : e.animate(frames, { duration: ms, easing: 'cubic-bezier(.2,.8,.2,1)', ...how });

/* pairing */
const ua = navigator.userAgent;
$('#name').value = localStorage.name || (/iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? say('Android phone') : /Mac/.test(ua) ? 'Mac' : say('Laptop'));
/* On the home screen an iPhone tells the page that it is shorter than the screen, by the height of the status bar, and leaves
   that much empty at the bottom. The page is drawn to the real edge from here. The keyboard makes it shorter too, by much more. */
function reach() {
  const short = screen.height - innerHeight, up = innerHeight > innerWidth || short > 120;
  if (navigator.standalone !== true || !up) { document.documentElement.classList.remove('tall'); return; }
  if (short >= 20 && short <= 100) { document.documentElement.style.setProperty('--tall', screen.height + 'px'); document.documentElement.classList.add('tall'); dispatchEvent(new Event('tall')); }
}
reach(); addEventListener('resize', reach); addEventListener('pageshow', reach);
$('#install').hidden = navigator.standalone !== false; // only Safari on an iPhone or iPad, outside the installed app
function askAgain(why) { clearInterval(countdown); $('#ask').hidden = false; $('#enter').hidden = true; $('#code').value = ''; $('#problem').textContent = why || ''; }
$('#ask').addEventListener('submit', async e => {
  e.preventDefault(); $('#problem').textContent = ''; localStorage.name = $('#name').value;
  try {
    const r = await call('/pair/start', { name: $('#name').value });
    request = r.id; const ends = Date.now() + r.seconds * 1000;
    $('#ask').hidden = true; $('#enter').hidden = false; $('#code').value = ''; $('#code').focus();
    clearInterval(countdown);
    const tick = () => { const s = Math.ceil((ends - Date.now()) / 1000); if (s <= 0) askAgain(say('That code has expired. Ask for a new one.')); else $('#left').textContent = many(s, 'It expires in {0} second.', 'It expires in {0} seconds.'); };
    tick(); countdown = setInterval(tick, 500);
  } catch (x) { $('#problem').textContent = x.message; }
});
$('#again').addEventListener('click', () => askAgain());
$('#code').addEventListener('input', () => { if ($('#code').value.replace(/\D/g, '').length === 6) $('#enter').requestSubmit(); });
let sending = false;
$('#enter').addEventListener('submit', async e => {
  e.preventDefault(); if (sending) return; sending = true;
  try { await call('/pair/finish', { id: request, code: $('#code').value.replace(/\D/g, '') }); clearInterval(countdown); askAgain(); show(true); await poll(); refresh(); }
  catch (x) { if (x.code === 410) askAgain(x.message); else { $('#problem').textContent = x.message; $('#code').select(); } }
  sending = false;
});

/* remote */
const clock = s => { s = Math.max(0, Math.floor(s || 0)); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s % 60).padStart(2, '0'); };
const svg = id => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), u = document.createElementNS('http://www.w3.org/2000/svg', 'use'); u.setAttribute('href', '#i-' + id); s.append(u); return s; };
const service = id => services.find(s => s.id === id);
const paint = (e, src) => { const v = src ? `url("${src.replace(/["\\\n]/g, encodeURIComponent)}")` : ''; if (e.dataset.src !== v) { e.dataset.src = v; e.style.backgroundImage = v; } };
/* The large picture. If it does not load, the poster stands in, softened. */
function picture(e, i, spare) {
  const wide = i?.backdrop, other = i?.poster || spare, first = wide || other || '';
  if (e.dataset.src === first) return; e.dataset.src = first; if (!first) { e.classList.remove('soft'); e.replaceChildren(); return; }
  const old = [...e.children], sharp = () => { e.classList.toggle('soft', !wide || img.src !== new URL(wide, location).href); };
  // The new picture fades in over the old one, once it has arrived. Until then the old one belongs to another title, so it dims.
  const img = el('img', { alt: '', src: first }); e.append(img); if (!old.length) sharp();
  for (const o of old) o.style.opacity = .25;
  const come = () => { sharp(); const a = move(img, { opacity: [0, 1] }, 420), done = () => old.forEach(o => o.remove()); a ? a.onfinish = done : done(); };
  img.complete && img.naturalWidth ? (sharp(), old.forEach(o => o.remove())) : img.addEventListener('load', come, { once: true });
  img.addEventListener('error', () => { if (wide && other && img.src !== other) img.src = other; else { img.remove(); old.forEach(o => o.remove()); delete e.dataset.src; } });
}
const left = i => { const m = Math.max(1, Math.round((i.duration - i.position) / 60)); return m < 90 ? say`${m} min left` : many(Math.round(m / 60), '{0} hour left', '{0} hours left'); };
const under = i => i.finished ? say('Finished') : i.position && i.duration ? (i.position / i.duration > .93 && !ownKind(i.kind) ? say('Watched') : (i.episodeName ? i.episodeName + ', ' : '') + left(i)) : i.author || [i.kind === 'film' ? say('Film') : i.kind === 'tv' ? say('TV show') : '', i.year].filter(Boolean).join(', ');
// Not the silent previews on a service's menus. Something paused whose length nobody knows still counts.
const real = () => { const p = status?.player; return p && (p.audioOnly || p.begun || p.playing && !p.muted || p.duration > 90 || p.duration == null && !p.muted && p.position > 0) ? p : null; };

let inView = true;
let worn, wearing = false, staged = null; // staged: the title in the large picture
/* The PC says when its skin has changed. */
async function dress(mark) {
  if (wearing || mark != null && mark === worn) return; wearing = true;
  try {
    const d = await (await fetch('/skin.json', { cache: 'no-store' })).json();
    await skin.change(d, () => { if (mark != null) worn = mark; lastLists = ''; if (status) { $('#lists').replaceChildren(); drawTab(); } });
  } catch { /* the next look tries again */ }
  wearing = false;
}
function draw() {
  lockScreen(); if (status?.language && status.language !== words.code && sessionStorage.language !== status.language) { sessionStorage.language = status.language; location.reload(); }
  if (status?.skin != null && status.skin !== worn) dress(status.skin);
  $('#remote').classList.toggle('at-home', tab === 'home' && !searching()); if (!document.querySelector('.sheet:not([hidden]):not([inert])')) skin.follow(real() ? status?.item : staged);
  const p = real(), i = status?.item, on = p && service(p.source);
  for (const m of modules.values()) if (m.kind) $(`[data-tab=${m.kind}]`).hidden = !m.available();
  mark(); drawAsk(); drawPanels(); drawCards(!!p);
  if ($('#live').hidden === !!p) { $('#live').hidden = !p; lastLists = ''; lists(); if (tab === 'home' && !searching()) move(p ? $('#live') : $('#lists'), { opacity: [0, 1], transform: ['translateY(18px)', 'none'] }, 320); }
  const mini = !p || inView && tab === 'home' && !searching();
  if ($('#mini').hidden !== mini) { $('#mini').hidden = mini; if (!mini) move($('#mini'), { opacity: [0, 1], transform: ['translateY(100%)', 'none'] }, 280); }
  if (!p) return;
  const name = i?.title || p.title || say('Playing'), sub = p.note || [on?.name || say('Browser'), p.duration ? say`${clock(Math.max(0, p.duration - p.position))} left` : null].filter(Boolean).join(', ');
  $('#mini strong').textContent = name; $('#mini small').textContent = sub;
  $('#mini .bar').style.setProperty('--at', p.duration ? Math.min(1, p.position / p.duration) : 0);
  paint($('#mini .thumb'), i?.poster || on?.icon);
  const ep = p.episode; $('#episode').hidden = !ep; $('#prevEp').disabled = !ep?.previous; const parts = ep && partsOf({ kind: ep.kind }); if (ep) $('#episode').textContent = parts ? ep.title || parts.title(ep) : ep.title ? say`Season ${ep.season}, episode ${ep.number}: ${ep.title}` : say`Season ${ep.season}, episode ${ep.number}`;
  if (ep) $('#mini small').textContent = `${parts ? ep.title || parts.title(ep) : `S${ep.season} E${ep.number}`}, ${sub}`;
  if ($('#title').textContent !== name) { $('#title').textContent = name; move($('#title'), { opacity: [0, 1], transform: ['translateY(8px)', 'none'] }, 300); }
  $('#sub').textContent = p.note || (on ? (p.playing ? say`Playing on ${on.name}` : say`Paused on ${on.name}`) : say(p.playing ? 'Playing in the browser' : 'Paused in the browser'));
  picture($('#live .pic'), i, on?.icon);
  for (const u of document.querySelectorAll('[data-c=toggle] use')) u.setAttribute('href', p.playing ? '#i-pause' : '#i-play');
  for (const b of document.querySelectorAll('[data-c=toggle]')) b.setAttribute('aria-label', say(p.playing ? 'Pause' : 'Play'));
  $('#skip').hidden = $('#miniSkip').hidden = !p.canSkip;
  $('#mute use').setAttribute('href', p.muted ? '#i-mute' : '#i-sound'); $('#mute').setAttribute('aria-label', say(p.muted ? 'Unmute' : 'Mute')); $('#mute').disabled = !!p.audioOnly;
  $('#subs').hidden = !!p.audioOnly; drawNear(i);
  $('#rate b').textContent = `${+(p.rate || 1).toFixed(2)}×`; $('#rate').disabled = p.audioOnly && !p.canRate;
  for (const b of ['#rew b', '#ff b']) $(b).textContent = step();
  $('#rew').setAttribute('aria-label', say`Back ${step()} seconds`); $('#ff').setAttribute('aria-label', say`Forward ${step()} seconds`);
  $('.seek').hidden = !p.duration;
  if (!held) { $('#seek').max = p.duration || 1; $('#seek').value = p.position; $('#vol').value = p.volume; $('#at').textContent = clock(p.position); $('#rest').textContent = '-' + clock(p.duration - p.position); }
}
/* what a service wants to know before it plays: which profile, or its PIN */
let asking = '';
function drawAsk() {
  const a = status?.ask, now = a ? [a.id, a.wrong].join() : ''; if (now === asking) return;
  const first = !asking; asking = now; const box = $('#asks'); box.hidden = !a; box.replaceChildren(); if (!a) return;
  const on = service(status.screen)?.name || say('The PC'), send = async b => {
    for (const x of box.querySelectorAll('button,input')) x.disabled = true;
    try { await call('/v1/answer', { id: a.id, ...b }); } catch (e) { if (e.message !== 'unpaired') toast(e.message); }
    // The same question may well come back, such as after a wrong PIN.
    setTimeout(async () => { asking = '-'; await poll(); }, 900);
  };
  box.append(el('h2', {}, a.kind === 'pin' ? say`${on} needs a PIN` : say`Who’s watching ${on}?`));
  if (a.kind === 'profile') box.append(el('div', { class: 'who' }, ...a.choices.map((n, i) => el('button', { type: 'button', onclick: () => send({ choice: i }) }, el('b', { 'aria-hidden': 'true' }, [...n][0].toUpperCase()), n))));
  else {
    const i = el('input', { inputmode: 'numeric', autocomplete: 'off', pattern: '[0-9]*', maxlength: String(a.digits || 8), 'aria-label': say('PIN') }), go = () => { if (i.value.length > 2) send({ pin: i.value }); };
    i.addEventListener('input', () => { i.value = i.value.replace(/\D/g, ''); if (a.digits && i.value.length === a.digits) go(); });
    const f = el('form', {}, i, el('button', { class: 'main' }, say('Enter'))); f.addEventListener('submit', e => { e.preventDefault(); go(); });
    box.append(el('p', {}, a.wrong || a.title), f);
  }
  if (document.querySelector('.sheet:not([hidden]):not([inert])')) close();
  if (first) { $('#scroll').scrollTo({ top: 0 }); move(box, { opacity: [0, 1], transform: ['translateY(-12px)', 'none'] }, 280); }
}
const step = () => status?.player?.audioOnly ? 30 : 10;
let failed = 0;
function gone(yes) {
  if (!yes && !$('#gone').hidden) { browsed.clear(); options = null; }
  if ($('#gone').hidden === !yes) return;
  $('#gone').hidden = !yes; $('#remote').classList.toggle('down', yes);
  if (yes) { status = null; $('#live').hidden = $('#mini').hidden = true; for (const s of document.querySelectorAll('.sheet')) if (!s.hidden) { close(); break; } lockOff(); $('#scroll').scrollTop = 0; }
  else { lastLists = ''; drawTab(); }
}
/* A press shows at once. What the PC said before it, or while it was on its way, is out of date and is not drawn. */
let presses = 0, acting = 0, wish = null; // wish: playing or paused, until the PC says the same or has had time to
function granted(p) { if (!p || !wish) return; if (p.playing === wish.playing || Date.now() > wish.until) wish = null; else p.playing = wish.playing; }
function foresee(c, b) {
  const p = real(); if (!p) return;
  if (c === 'toggle' || c === 'play' || c === 'pause') { p.playing = c === 'toggle' ? !p.playing : c === 'play'; wish = { playing: p.playing, until: Date.now() + 1500 }; }
  else if (c === 'seek' && p.duration) p.position = Math.min(p.duration, Math.max(0, b?.to ?? p.position + b.by));
  else return;
  draw();
}
async function poll() {
  const at = presses;
  try { const s = await call('/v1/status'); failed = 0; if (at !== presses || acting) return true; granted(s.player); status = s; services = status.services; gone(false); draw(); return true; }
  catch (e) {
    // One quick second try tells a dropped packet from Foyer having closed.
    if (e.message !== 'unpaired') { if (++failed === 1) setTimeout(poll, 250); else if (failed === 2) gone(true); }
    return false;
  }
}
async function act(c, b) {
  presses++; acting++; foresee(c, b); let wrong;
  try { await call('/v1/' + c, b || {}); } catch (e) { wrong = e; wish = null; }
  acting--; if (wrong?.message === 'unpaired') return; if (wrong) toast(wrong.message);
  await poll();
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-c]'); if (!b) return;
  navigator.vibrate?.(8); act(b.dataset.c);
});
$('#episode').addEventListener('click', () => { if (hasEpisodes(status?.item)) details(status.item); }); // its other episodes
$('#rew').addEventListener('click', () => act('seek', { by: -step() }));
$('#ff').addEventListener('click', () => act('seek', { by: step() }));
$('#rate').addEventListener('click', () => { const r = [1, 1.25, 1.5, 0.75, 0.9]; act('rate', { rate: r[(r.indexOf(+(status.player?.rate || 1).toFixed(2)) + 1) % r.length] }); });
for (const [id, c, k] of [['#seek', 'seek', 'to'], ['#vol', 'volume', 'level']]) {
  $(id).addEventListener('input', () => { held = true; if (c === 'seek') { $('#at').textContent = clock(+$(id).value); $('#rest').textContent = '-' + clock(status.player.duration - $(id).value); } });
  $(id).addEventListener('change', async () => { await act(c, { [k]: +$(id).value }); held = false; });
}

/* Lock screen: a phone shows its media controls only for a page that is playing sound itself, so while the PC plays
   this page plays silence. It has to start from a tap, which any tap on the remote provides. */
const media = navigator.mediaSession; let silence = null, lastSeen = 0, told = 0, shown = '';
const wanted = () => !!media && localStorage.lock !== 'off';
function quiet() {
  const rate = 8000, n = rate * 60, v = new DataView(new ArrayBuffer(44 + n)), put = (at, t) => [...t].forEach((c, k) => v.setUint8(at + k, c.charCodeAt(0)));
  put(0, 'RIFF'); v.setUint32(4, 36 + n, true); put(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); put(36, 'data'); v.setUint32(40, n, true);
  new Uint8Array(v.buffer, 44).fill(128);
  const a = new Audio(URL.createObjectURL(new Blob([v], { type: 'audio/wav' }))); a.loop = true; return a;
}
function lockOff() { if (!silence) return; silence.pause(); media.metadata = null; media.playbackState = 'none'; shown = ''; }
function lockScreen() {
  const p = real();
  if (!wanted()) return lockOff();
  // Between episodes there is briefly nothing playing; the controls stay through that.
  if (!p) { if (Date.now() - lastSeen > 20000) lockOff(); return; }
  lastSeen = Date.now();
  if (!silence) return;
  const at = p.episode, ep = at ? `S${at.season} E${at.number}${at.title ? ' ' + at.title : ''}, ` : '';
  const i = status.item, on = service(p.source), art = i?.poster || i?.backdrop || on?.icon, key = [i?.title || p.title, on?.name, art, p.note, ep].join('|');
  if (key !== shown) { shown = key; media.metadata = new MediaMetadata({ title: i?.title || p.title || say('Playing'), artist: p.note || ep + say`${on?.name || say('Browser')} on the PC`, album: 'Foyer', artwork: art ? [{ src: new URL(art, location).href, sizes: '512x512' }] : [] }); }
  if (Date.now() - told > 1500) { // just after a press here, the PC may still report the old state
    if (p.playing && silence.paused) silence.play().catch(() => { }); else if (!p.playing && !silence.paused) silence.pause();
    media.playbackState = p.playing ? 'playing' : 'paused';
  }
  try { p.duration > 0 ? media.setPositionState({ duration: p.duration, position: Math.min(Math.max(0, p.position), p.duration), playbackRate: p.rate || 1 }) : media.setPositionState(); } catch { }
}
function lockPress(play) { told = Date.now(); if (play) silence?.play().catch(() => { }); else silence?.pause(); media.playbackState = play ? 'playing' : 'paused'; act(play ? 'play' : 'pause'); }
if (media) for (const [name, run] of [['play', () => lockPress(true)], ['pause', () => lockPress(false)], ['stop', () => act('stop')], ['seekbackward', d => act('seek', { by: -(d.seekOffset || step()) })],
  ['seekforward', d => act('seek', { by: d.seekOffset || step() })], ['seekto', d => { if (!d.fastSeek && d.seekTime != null) act('seek', { to: d.seekTime }); }]]) try { media.setActionHandler(name, run); } catch { }
$('#lockRow').hidden = !media; $('#lock').checked = wanted();
$('#lock').addEventListener('change', () => { localStorage.lock = $('#lock').checked ? 'on' : 'off'; lockScreen(); });
document.addEventListener('click', () => {
  if (!wanted() || !real() || silence) return;
  silence = quiet(); if (real().playing) silence.play().catch(() => { silence = null; }); lockScreen();
});

/* sheets: the phone's own back button or gesture closes them too */
let back = null;
function openSheet(s) { back = document.activeElement; for (const x of [s, $('#shade')]) { x.leaving?.cancel(); x.leaving = null; x.inert = false; x.hidden = false; } move($('#shade'), { opacity: [0, 1] }, 260); move(s, { transform: ['translateY(100%)', 'none'] }, 360); s.scrollTop = 0; if (!going) history.pushState({ sheet: 1 }, ''); s.querySelector('button')?.focus({ preventScroll: true }); }
// A sheet on its way out cannot be pressed, and opening it again meanwhile brings it straight back.
function leave(x, frames) {
  if (x.hidden || x.leaving) return; const a = move(x, frames, 220, { easing: 'cubic-bezier(.4,0,1,1)', fill: 'forwards' }); if (!a) { x.hidden = true; return; }
  x.inert = true; x.leaving = a; a.onfinish = () => { if (x.leaving !== a) return; x.hidden = true; x.inert = false; x.leaving = null; a.cancel(); };
}
function hide() { for (const s of document.querySelectorAll('.sheet')) leave(s, { transform: ['none', 'translateY(100%)'] }); leave($('#shade'), { opacity: [1, 0] }); back?.focus?.({ preventScroll: true }); }
let going = false; // back has been asked for, and the browser is not there yet
function close() { hide(); if (history.state?.sheet && !going) { going = true; history.back(); } }
addEventListener('popstate', () => {
  if (!going) return hide(); // the phone's own back
  going = false; if (document.querySelector('.sheet:not([hidden]):not([inert])')) history.pushState({ sheet: 1 }, ''); // opened again meanwhile
});
addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
$('#shade').addEventListener('click', close);
document.addEventListener('click', e => { if (e.target.closest('[data-close]')) close(); });
new IntersectionObserver(([e]) => { inView = e.intersectionRatio > .35; if (status) draw(); }, { root: $('#scroll'), threshold: [0, .35, 1] }).observe($('#live'));
$('#open').addEventListener('click', () => { if (tab !== 'home' || $('#q').value) go('home'); $('#scroll').scrollTo({ top: 0, behavior: 'smooth' }); });
$('#showVol').addEventListener('click', () => { const v = $('#volume'); v.hidden = !v.hidden; $('#showVol').setAttribute('aria-expanded', String(!v.hidden)); });
let drag = null;
for (const s of document.querySelectorAll('.sheet')) {
  s.addEventListener('touchstart', e => { drag = s.scrollTop <= 0 && !e.target.closest('input, .disc') ? e.touches[0].clientY : null; }, { passive: true });
  s.addEventListener('touchmove', e => { if (drag != null) s.style.transform = `translateY(${Math.max(0, e.touches[0].clientY - drag)}px)`; }, { passive: true });
  s.addEventListener('touchend', e => { if (drag != null && e.changedTouches[0].clientY - drag > 110) close(); s.style.transform = ''; drag = null; });
}

/* arrow pad: presses go one after another so that they arrive in order; holding an arrow repeats it */
let queue = Promise.resolve(), waiting = 0, hold = null;
// iPhones have no vibration for web pages, but give a tick when a switch is flipped.
const tick = () => { if (navigator.vibrate) navigator.vibrate(10); else $('#tick').click(); };
function press(key) {
  if (waiting > 3) return; waiting++;
  queue = queue.then(() => call('/v1/key', { key })).catch(e => { if (e.message !== 'unpaired') toast(e.message); }).finally(() => { waiting--; });
}
const release = () => { clearTimeout(hold); clearInterval(hold); hold = null; };
for (const b of document.querySelectorAll('[data-k]')) {
  const key = b.dataset.k, arrow = /up|down|left|right/.test(key);
  b.addEventListener('pointerdown', () => { if (!arrow) return; release(); press(key); hold = setTimeout(() => { hold = setInterval(() => press(key), 170); }, 420); });
  // The tick needs a finished tap. A press by keyboard or screen reader has no pointer and arrives only as a click.
  b.addEventListener('click', e => { tick(); if (!arrow || e.detail === 0) press(key); if (key === 'home' || key === 'back') setTimeout(poll, 400); });
  for (const t of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(t, release);
  b.addEventListener('contextmenu', e => e.preventDefault());
}
let typeTimer; const sendText = enter => { clearTimeout(typeTimer); const text = $('#type').value; queue = queue.then(() => call('/v1/type', { text })).then(() => enter && new Promise(r => setTimeout(r, 450)).then(() => call('/v1/type', { text, enter }))).catch(e => { if (e.message !== 'unpaired') toast(e.message); }); };
$('#type').addEventListener('input', () => { clearTimeout(typeTimer); typeTimer = setTimeout(sendText, 160); });
$('#typing').addEventListener('submit', e => { e.preventDefault(); $('#type').blur(); sendText(true); });
for (const b of ['#showPad', '#padToo']) $(b).addEventListener('click', () => { $('#type').value = ''; openSheet($('#padSheet')); });

/* which of the PC's screens and sound outputs to use */
async function where() {
  let o; try { o = await call('/v1/outputs'); } catch (e) { if (e.message !== 'unpaired') toast(e.message); return; }
  const draw = o => {
    const pick = async b => { try { draw(await call('/v1/output', b)); } catch (e) { toast(e.message); } };
    const choice = (name, note, on, b) => el('button', { role: 'radio', 'aria-checked': String(!!on), onclick: () => pick(b) }, el('span', {}, name, note && el('small', {}, note)));
    $('#sheet').replaceChildren(el('button', { class: 'x', 'data-close': '', 'aria-label': say('Close') }, svg('close')), el('div', { class: 'where' },
      o.screens.length > 1 && el('h2', { id: 'ws' }, say('Show on')), o.screens.length > 1 && el('div', { role: 'radiogroup', 'aria-labelledby': 'ws' }, ...o.screens.map(s => choice(s.name, s.sound && say('With its own sound'), s.current, { screen: s.id }))),
      el('h2', { id: 'wn' }, say('Play sound through')), el('div', { role: 'radiogroup', 'aria-labelledby': 'wn' }, choice(say('Same as Windows'), o.usual, o.automatic, { sound: '' }), ...o.sounds.map(s => choice(s.name.replace(/ \((.*)\)$/, ''), s.name.match(/ \((.*)\)$/)?.[1], s.current, { sound: s.id }))), !o.automatic && el('p', { class: 'aside' }, say('Some protected shows, on Channel 4 for example, may still play through the output chosen in Windows. If you hear nothing, choose the same output in Windows too.'))));
  };
  draw(o); openSheet($('#sheet'));
}
$('#where').addEventListener('click', where);

/* subtitles and spoken language, as far as the player on the PC lets them be reached */
/* The languages this phone is set to, by the names a service may use for them. */
const spoken = (() => { try { return [...new Set(navigator.languages.flatMap(l => { const code = l.split('-')[0]; return ['en', words.code, l].map(x => plain(new Intl.DisplayNames([x], { type: 'language' }).of(code))); }))]; } catch { return []; } })();
const chosen = kind => { try { return JSON.parse(localStorage['chose-' + kind]) || []; } catch { return []; } };
// Foyer's own names for a choice, such as Off, come in English; the languages are as the service writes them.
const named = n => [later('Off'), later('On'), later('Turn on or off')].includes(n) ? say(n) : n;
async function languageSheet() {
  const b = $('#subs'); if (b.disabled) return; b.disabled = true; toast(say('Looking for the languages'));
  const kinds = { subtitles: say('Subtitles'), audio: say('Spoken language') }, got = {}, why = {}, picks = {}; let tab = 'subtitles', busy = Promise.resolve();
  // One thing at a time, since some players keep both in one menu.
  const ask = (k, body) => busy = busy.catch(() => { }).then(() => call('/v1/' + k, body)).then(r => { got[k] = r.choices; });
  const load = k => ask(k).then(() => {
    // The likely ones: off, what is on, what was chosen before, the original and the phone's own languages. The order stays as it is while the sheet is open.
    const all = got[k].map((c, i) => i), n = i => plain(got[k][i].name), before = chosen(k), top = new Set(all.filter(i => n(i) === 'off'));
    for (const i of all) if (got[k][i].on) top.add(i);
    for (const x of before) for (const i of all) if (got[k][i].name === x) top.add(i);
    for (const i of all) if (top.size < 8 && (/\boriginal\b/.test(n(i)) || spoken.some(s => n(i).startsWith(s)))) top.add(i);
    picks[k] = all.length > 8 ? [...top] : null;
  }).catch(e => { why[k] = e.message; });

  const find = el('input', { type: 'search', placeholder: say('Find a language'), 'aria-label': say('Find a language'), autocomplete: 'off', enterkeyhint: 'search', oninput: () => fill() });
  const list = el('div', { class: 'tongues', role: 'radiogroup' }), tabs = el('div', { class: 'tabs', role: 'tablist' }, ...Object.entries(kinds).map(([k, name]) => el('button', { role: 'tab', 'data-k': k, onclick: () => { tab = k; find.value = ''; fill(); list.scrollTop = 0; } }, name, el('small', {}))));
  const choose = async i => {
    const k = tab, name = got[k][i].name, was = got[k]; if (was[i].on) return; navigator.vibrate?.(8);
    got[k] = was.map((c, j) => ({ ...c, on: i === j })); fill(); // at once; the PC's own answer follows
    try { await ask(k, { choice: i, name }); if (plain(name) !== 'off') localStorage['chose-' + k] = JSON.stringify([name, ...chosen(k).filter(x => x !== name)].slice(0, 4)); } catch (e) { got[k] = was; if (e.message !== 'unpaired') toast(e.message); }
    fill();
  };
  const row = i => el('button', { role: 'radio', 'aria-checked': String(got[tab][i].on), onclick: () => choose(i) }, el('span', {}, named(got[tab][i].name)));
  const fill = () => {
    for (const x of tabs.children) { const k = x.dataset.k; x.setAttribute('aria-selected', String(k === tab)); x.lastChild.textContent = got[k] ? named(got[k].find(c => c.on)?.name || '') : say(why[k] ? 'Not available' : 'Looking'); }
    list.setAttribute('aria-label', kinds[tab]); const c = got[tab], likely = picks[tab], q = plain(find.value.trim()); find.hidden = !likely;
    if (!c) { list.replaceChildren(el('p', {}, why[tab] || say('Looking on the PC'))); return; }
    const all = c.map((_, i) => i), at = list.scrollTop, hits = q && all.filter(i => plain(c[i].name).includes(q));
    list.replaceChildren(...(!likely ? all.map(row) : q ? (hits.length ? hits.map(row) : [el('p', {}, say`Nothing here is called “${find.value.trim()}”.`)]) : [...likely.map(row), el('h3', {}, say('All languages')), ...all.filter(i => !likely.includes(i)).sort((x, y) => c[x].name.localeCompare(c[y].name)).map(row)]));
    list.scrollTop = at;
  };
  await load('subtitles');
  if (why.subtitles) { await load('audio'); if (why.audio) { b.disabled = false; if (why.subtitles !== 'unpaired') toast(why.subtitles); return; } tab = 'audio'; }
  $('#sheet').replaceChildren(el('button', { class: 'x', 'data-close': '', 'aria-label': say('Close') }, svg('close')), el('div', { class: 'where languages' }, el('h2', {}, say('Language')), tabs, find, list));
  fill(); openSheet($('#sheet')); b.disabled = false;
  if (!got.audio && !why.audio) load('audio').then(fill);
}
$('#subs').addEventListener('click', languageSheet);

/* what modules and extensions show for the page on the PC, such as a chat; see phone in ui/player.js */
const seen = {}; let panelsDrawn = '';
const line = t => t === 'Sent a GIF' ? say(t) : t; // what people wrote stays as it is
const lineOf = l => [!l.quiet && l.who && el('b', {}, l.who), line(l.text)].filter(Boolean);
let pillKey = '';
function drawPill() {
  const p = [...modules.values()].map(m => m.pill?.()).find(Boolean), key = JSON.stringify(p); if (key === pillKey) return; pillKey = key;
  const b = $('#pill'), was = b.hidden; b.hidden = !p; if (!p) return; b.replaceChildren(el('span', { class: 'faces' }, ...p.people.slice(0, 3).map(n => el('i', {}, [...n][0].toUpperCase()))), el('span', { class: 'says' }, p.text), p.news && el('span', { class: 'live' }) || '');
  b.classList.toggle('wait', !!p.wait); b.setAttribute('aria-label', p.news ? say`${p.text}. New messages` : p.text); b.onclick = () => [...modules.values()].find(m => m.pill?.()).pressed(); if (was) move(b, { opacity: [0, 1], transform: ['translateY(-8px)', 'none'] }, 260);
}
const extras = $('#extras'); let narrowed = '';
function drawCards(playing) {
  const now = String(status?.only || ''); if (now !== narrowed) { narrowed = now; if (only && !within(only)) only = ''; browsed.clear(); lastLists = ''; setTimeout(drawTab); }
  fromModules('told'); drawPill(); const box = extras, under = $('#lists .services'); if (playing) { if ($('#panels').previousElementSibling !== box) $('#panels').before(box); } else if (under && under.nextElementSibling !== box) under.after(box); // drawing the lists again leaves it out
  const cards = playing || tab === 'home' && !searching() ? fromModules('card') : []; if (cards.length !== box.children.length || cards.some((c, i) => box.children[i] !== c)) box.replaceChildren(...cards);
}
function drawPanels() {
  const all = status?.panels || [], now = JSON.stringify([all, seen]); if (now === panelsDrawn) return; panelsDrawn = now;
  $('#panels').replaceChildren(...all.map(p => { const mark = JSON.stringify([p.last, p.count]); seen[p.id] ??= mark;
    return el('button', { class: seen[p.id] === mark ? '' : 'new', onclick: () => panelSheet(p.id) }, el('span', {}, say(p.title), el('small', {}, ...(p.last ? lineOf(p.last).flatMap((x, i) => i ? [' ', x] : [x]) : [say('Open')]))), svg('chev')); }));
}
async function panelSheet(id) {
  const read = async b => (b ? await call('/v1/panels', { id, ...b }) : await call('/v1/panels')).panels.find(p => p.id === id);
  const list = el('div', { class: 'lines', role: 'log', 'aria-live': 'polite' }), rest = el('div', {}), body = el('div', { class: 'panel' }, el('h2', {}), list, rest); let drawn, form;
  const send = async b => { try { show(await read(b)); return true; } catch (e) { if (e.message !== 'unpaired') toast(e.message); return false; } };
  const show = p => {
    if (!p) { list.replaceChildren(el('p', {}, say('This is no longer open on the PC.'))); rest.replaceChildren(); drawn = form = null; return; }
    body.firstChild.textContent = say(p.title); const now = JSON.stringify(p.lines), low = list.scrollHeight - list.scrollTop - list.clientHeight < 60;
    if (now !== drawn) {
      drawn = now; let who; list.replaceChildren(...(p.lines.length ? p.lines.map(l => { const same = l.who === who && !l.quiet; who = l.quiet ? null : l.who; return el('p', { class: l.quiet ? 'quiet' : '' }, !same && l.who && el('b', {}, l.who), l.quiet && l.who ? ' ' + line(l.text) : line(l.text)); }) : [el('p', { class: 'quiet' }, say(p.empty || 'Nothing here yet.'))]));
      if (low) list.scrollTop = list.scrollHeight;
    }
    const last = p.lines.at(-1); seen[id] = JSON.stringify([last || null, p.lines.length]);
    // Drawn once, so that what is being typed is left alone.
    const shape = JSON.stringify([p.buttons, p.type]); if (shape === form) return; form = shape;
    rest.replaceChildren(...[p.buttons.length && el('div', { class: 'acts' }, ...p.buttons.map(b => el('button', { 'aria-label': say(b.name || b.label), ...(b.on == null ? {} : { 'aria-pressed': String(b.on) }), onclick: () => { navigator.vibrate?.(8); send({ button: b.id }); } }, say(b.label)))),
      p.type && el('form', { onsubmit: async e => { e.preventDefault(); const i = e.target.querySelector('input'), text = i.value.trim(); if (!text) return; i.value = ''; if (!await send({ text }) && !i.value) i.value = text; } },
        el('input', { type: 'text', maxlength: p.type.max, placeholder: say(p.type.label), 'aria-label': say(p.type.label), autocomplete: 'off', enterkeyhint: 'send' }), el('button', { class: 'main' }, say(p.type.button)))].filter(Boolean));
  };
  try { const p = await read(); $('#sheet').replaceChildren(el('button', { class: 'x', 'data-close': '', 'aria-label': say('Close') }, svg('close')), body); show(p); openSheet($('#sheet')); list.scrollTop = list.scrollHeight; } catch (e) { if (e.message !== 'unpaired') toast(e.message); return; }
  const again = async () => { if (!body.isConnected || $('#sheet').hidden || $('#sheet').inert) return; if (!document.hidden) try { show(await read()); } catch { /* the next look tries again */ } setTimeout(again, 1200); };
  setTimeout(again, 1200);
}

/* the skin, for the PC and this phone together */
async function skinSheet() {
  let o; try { o = await call('/v1/options'); } catch (e) { if (e.message !== 'unpaired') toast(e.message); return; }
  const draw = o => {
    const put = async b => { try { draw(await call('/v1/options', b)); options = null; await poll(); } catch (e) { toast(e.message); } };
    const choice = s => { const b = el('button', { role: 'radio', 'aria-checked': String(s.id === o.skin), onclick: () => put({ skin: s.id }) }, el('span', { class: 'chip' }, el('i')), el('span', {}, s.name, el('small', {}, say(s.description))));
      const c = b.querySelector('.chip'); c.style.background = s.night; c.firstChild.style.background = s.bulb; return b; };
    const fx = el('input', { type: 'checkbox', role: 'switch', onchange: e => put({ effects: e.target.checked }) }); fx.checked = o.effects;
    $('#sheet').replaceChildren(el('button', { class: 'x', 'data-close': '', 'aria-label': say('Close') }, svg('close')), el('div', { class: 'where skins' }, el('h2', { id: 'wk' }, say('Skin')),
      el('div', { role: 'radiogroup', 'aria-labelledby': 'wk' }, ...[{ id: '', name: 'Foyer', description: later('The usual look'), night: '#0c2226', bulb: '#ffc65c' }, ...o.skins].map(choice)), el('label', { class: 'lock' }, el('span', {}, say('Effects')), fx)));
  };
  draw(o); openSheet($('#sheet'));
}
$('#showSkins').addEventListener('click', skinSheet);

/* titles */
const verb = i => ownKind(i.kind) ? ownKind(i.kind).verb(i) : i.position && i.duration && i.position / i.duration < .93 ? 'Resume' : 'Play'; // said with where: see verbOn
const verbOn = (i, at) => ({ Resume: say`Resume on ${at}`, Play: say`Play on ${at}` })[verb(i)] || say`${verb(i)} on ${at}`;
function start(i, s, play = true) { toast(play ? say`Starting ${i.title} on the PC` : say`Opening ${i.title} on the PC`); act('open', { key: i.key, service: s, play }); }
// With a service chosen above the list, a title opens there; otherwise where it was last watched.
const within = id => !status?.only || status.only.includes(id) || !!service(id)?.module; // fewer than all while people watch together
const offers = i => { const o = (i.offers || []).filter(o => service(o.service) && within(o.service)), want = (tab !== 'home' || searching()) && only && o.some(x => x.service === only) ? only : i.lastService; return [...o.filter(x => x.service === want), ...o.filter(x => x.service !== want)]; };
// A title found by browsing does not know how far it was watched; the recent list does.
const own = i => { const r = mine.recent.find(r => r.key === i.key); return r && !ownKind(i.kind) ? { ...i, position: r.position, duration: r.duration, lastService: r.lastService, resumeUrl: r.resumeUrl } : i; };
const onNow = i => !!real() && status.item?.key === i.key && !ownKind(i.kind);
function details(i) { skin.follow(i);
  i = own(i); const o = offers(i), pic = el('div', { class: 'top' }); picture(pic, i);
  const facts = ownKind(i.kind)?.facts(i) || [say(i.kind === 'film' ? 'Film' : 'TV show'), i.year, i.seasons && many(i.seasons, '{0} season', '{0} seasons'), i.runtime && (i.kind === 'tv' ? say`${i.runtime} min episodes` : say`${i.runtime} min`), i.age && say`Rated ${i.age}`, i.score && `IMDb ${i.score.toFixed(1)}`];
  const x = el('button', { class: 'round x', 'data-close': '', 'aria-label': say('Close') }, svg('close'));
  $('#sheet').replaceChildren(x, pic, el('div', { class: 'in' }, el('h2', {}, i.title), el('p', {}, facts.filter(Boolean).join(', ')),
    onNow(i) && el('button', { class: 'play main', onclick: () => { close(); if (searching() || tab !== 'home') go('home'); $('#scroll').scrollTop = 0; } }, say(status.player.playing ? 'Playing on the PC now' : 'Paused on the PC now'), svg(status.player.playing ? 'pause' : 'play')),
    ...o.filter(f => !onNow(i) || f.service !== status.player.source).map((f, n) => el('button', { class: 'play' + (n || onNow(i) ? '' : ' main'), onclick: () => { close(); start(i, f.service); } }, icon(service(f.service)), verbOn(i, f.via ? say`${service(f.service).name} with ${f.via}` : service(f.service).name), svg('play'))),
    !o.length && el('p', {}, i.kind === 'page' ? say('A saved page.') : say('Not on your services in the country the PC appears to be in.')),
    el('div', { class: 'also' }, saveButton(i), ...(['film', 'tv'].includes(i.kind) ? fromModules('titleButtons', i) : []), !ownKind(i.kind) && mine.recent.some(r => r.key === i.key) && el('button', { onclick: async () => { close(); try { await call('/v1/forget', { key: i.key }); toast(say`Removed ${i.title} from the list`); await fetchMine(); redraw(); } catch (e) { toast(e.message); } } }, svg('close'), say('Remove from recent'))),
    i.text && el('p', { class: 'text' }, i.text),
    hasEpisodes(i) && el('div', { id: 'eps' }, el('p', {}, finding(i))),
    el('div', { id: 'kin' }),
    here(o).length > 0 && el('div', { class: 'here' }, el('h3', {}, say('Watch on this phone instead')), el('div', {}, ...here(o).map(f => el('a', { href: f.url, target: '_blank', rel: 'noopener noreferrer', 'aria-label': say`Open on this phone in ${service(f.service).name}` }, icon(service(f.service)))))),
    (o.length || i.kind === 'page') && el('button', { class: 'page', onclick: () => { close(); start(i, o[0]?.service, false); } }, say('Open its page without playing'))));
  openSheet($('#sheet'));
  if (hasEpisodes(i)) episodes(i);
  const box = $('#kin'); together(i).then(groups => box.isConnected && box.replaceChildren(...groups.map(g => el('section', {}, el('div', { class: 'eh' }, el('h3', {}, g.name), el('button', { type: 'button', onclick: () => family([g], i.key) }, say('See all'))), el('div', { class: 'row' }, ...g.items.map(x => familyTile(x, i.key))))))
    || box.querySelectorAll('[aria-current]').forEach(t => { t.parentElement.scrollLeft = t.offsetLeft - t.parentElement.offsetLeft - 20; }));
}
const here = o => o.filter((f, n) => /^https:\/\//.test(f.url) && o.findIndex(x => x.service === f.service) === n);
function saveButton(i) {
  const b = el('button', {}), draw = () => { const on = mine.saved.some(s => s.key === i.key); b.setAttribute('aria-pressed', String(on)); b.replaceChildren(svg('heart'), say(on ? 'Saved' : 'Save')); };
  b.addEventListener('click', async () => { b.disabled = true; try { const r = await call('/v1/favourite', { key: i.key }); toast(r.saved ? say`Saved ${i.title}` : say`Removed ${i.title}`); await fetchMine(); draw(); redraw(); } catch (e) { if (e.message !== 'unpaired') toast(e.message); } b.disabled = false; });
  draw(); return b;
}
/* what else there is around a title: its episodes, and the others in its series or franchise */
const hasEpisodes = i => i?.kind === 'tv' && /^ts\d+$/.test(i.key) || !!partsOf(i), finding = i => partsOf(i)?.finding() ?? say('Finding the episodes…'), kin = new Map();
async function together(i) {
  if (!i || ownKind(i.kind) || !/^t[ms]\d+$/.test(i.key)) return [];
  if (kin.has(i.key)) return kin.get(i.key);
  const asked = call('/v1/together?q=' + encodeURIComponent(i.key)).then(r => { if (r.failed) kin.delete(i.key); return r.groups; }, () => { kin.delete(i.key); return []; });
  kin.set(i.key, asked); return asked;
}
let near = '';
function drawNear(i) {
  const key = i?.key || '', eps = $('#showEps'), others = $('#showKin'), ep = status.player?.episode;
  const parts = partsOf(i); if (hasEpisodes(i)) eps.querySelector('strong').textContent = parts ? parts.name() : say('Episodes');
  if (parts) eps.querySelector('small').textContent = ep ? ep.title || parts.title(ep) : parts.choose();
  else if (hasEpisodes(i)) eps.querySelector('small').textContent = ep ? say`You are on season ${ep.season}, episode ${ep.number}` : i.seasons ? many(i.seasons, '{0} season', '{0} seasons') : say('Choose another');
  if (key === near) return; near = key;
  eps.hidden = !hasEpisodes(i); others.hidden = true; $('#near').hidden = eps.hidden;
  eps.onclick = () => { sheetOf(i.title, el('div', { id: 'eps' }, el('p', {}, finding(i)))); episodes(i).then(() => $('#eps [aria-current]')?.scrollIntoView({ block: 'center' })); };
  together(i).then(groups => {
    if (near !== key || !groups.length) return;
    const g = groups[0], rest = g.items.filter(x => x.key !== key), at = g.items.findIndex(x => x.key === key);
    // The three that come next, or the last three.
    const three = [...g.items.slice(at + 1), ...rest.slice(-3)].filter((x, n, l) => x.poster && l.indexOf(x) === n).slice(0, 3);
    others.querySelector('.fan').replaceChildren(...three.map(x => el('img', { src: x.poster, alt: '' })));
    others.querySelector('strong').textContent = g.name; others.querySelector('small').textContent = many(rest.length, '{0} more title', '{0} more titles');
    others.onclick = () => family(groups, key);
    others.hidden = $('#near').hidden = false; move(others, { opacity: [0, 1], transform: ['translateY(10px)', 'none'] }, 300);
  });
}
/* a series or franchise in the order it came out, with the title one came from marked */
const familyTile = (i, here) => { const t = tile(own(i)); if (i.key === here) { t.setAttribute('aria-current', 'true'); t.querySelector('small').textContent = onNow(i) ? say('Playing now') : say('This one'); } return t; };
function family(groups, here) {
  sheetOf(null, ...groups.map(g => {
    const grid = el('div', { class: 'grid' }), draw = k => grid.replaceChildren(...g.items.filter(i => !k || i.kind === k).map(i => familyTile(i, here)));
    const kinds = ['film', 'tv'].filter(k => g.items.some(i => i.kind === k)), tabs = kinds.length > 1 && el('div', { class: 'pills' }, ...['', ...kinds].map(k => el('button', { type: 'button', 'aria-pressed': String(!k), onclick: e => {
      for (const b of tabs.children) b.setAttribute('aria-pressed', String(b === e.currentTarget)); draw(k); move(grid, { opacity: [0, 1], transform: ['translateY(10px)', 'none'] }); } }, k ? say(k === 'film' ? 'Films' : 'TV') : say('All'), el('small', {}, String(g.items.filter(i => !k || i.kind === k).length)))));
    draw(''); return el('section', {}, el('h2', {}, g.name), el('p', {}, say('On your services, in the order they came out')), tabs, grid);
  }));
}
function sheetOf(name, ...what) {
  $('#sheet').replaceChildren(el('button', { class: 'round x', 'data-close': '', 'aria-label': say('Close') }, svg('close')), el('div', { class: 'in plain' }, name && el('h2', {}, name), ...what));
  openSheet($('#sheet')); $('#sheet').scrollTop = 0;
}
async function episodes(i) {
  let seasons; const box = $('#eps'), p = partsOf(i);
  try { const r = await call('/v1/episodes?q=' + encodeURIComponent(i.key)); seasons = r.seasons; if (r.at) i = { ...i, episode: r.at }; } catch (e) { box.replaceChildren(el('p', {}, p ? p.failed() : say('The episode list could not be reached.'))); return; }
  if (!seasons.length) { box.remove(); return; }
  const whole = o => service(o.service)?.wholeShow, can = e => { const o = e.offers.filter(o => service(o.service)); return o.find(x => x.service === i.lastService && !whole(x)) || o.find(x => !whole(x)) || o[0]; };
  const list = el('ol'), draw = s => list.replaceChildren(...s.episodes.map(e => { const o = can(e);
    const b = el('button', { onclick: () => { close(); toast(p ? p.starting(i, e) : say`Starting ${i.title}, episode ${e.number}`); act('open', { key: i.key, service: o.service, episode: e.id, play: true }); } },
      el('b', {}, String(e.number)), el('span', {}, el('strong', {}, e.title || (p ? p.title(e) : say`Episode ${e.number}`)), el('small', {}, [partDone(e), p && e.id === i.episode && p.here(), !o && say('not on your services')].filter(Boolean).join(', '))), o && !p && icon(service(o.service)));
    b.disabled = !o; if (e.id === (status?.item?.key === i.key && status.player?.episode?.id || i.episode)) b.setAttribute('aria-current', 'true'); return el('li', {}, b); }));
  const mine = status?.item?.key === i.key && status.player?.episode?.id || i.episode, at = Math.max(0, seasons.findIndex(s => s.episodes.some(e => e.id === mine)));
  const pick = el('div', { class: 'pills', role: 'group', 'aria-label': p ? p.group() : say('Season') }, ...seasons.map((s, n) => el('button', { type: 'button', 'aria-pressed': String(n === at), onclick: e => {
    for (const b of pick.children) b.setAttribute('aria-pressed', String(b === e.currentTarget)); draw(s); move(list, { opacity: [0, 1], transform: ['translateY(10px)', 'none'] }); } }, s.number ? say`Season ${s.number}` : s.title || (p ? p.name() : say('Specials')))));
  box.replaceChildren(el('h3', {}, p ? p.name() : say('Episodes')), seasons.length > 1 && pick, list); draw(seasons[at]); const b = pick.children[at]; pick.scrollLeft = b.offsetLeft - pick.offsetLeft - 20;
}
const icon = (s, c = '') => { const letter = () => el('span', { class: `${c} letter`, role: 'img', 'aria-label': s.name }, s.name[0]); if (!s.icon) return letter(); const i = el('img', { src: s.icon, alt: s.name, class: c }); if (s.iconBack) i.style.background = s.iconBack; i.addEventListener('error', () => i.replaceWith(letter()), { once: true }); return i; };
let moved = -1e9; const moving = () => performance.now() - moved < 250; // nothing is faded in or fetched while a list moves
addEventListener('scroll', () => { moved = performance.now(); }, { capture: true, passive: true });
const arrived = new Set(); // posters seen before do not fade in again when a list is redrawn
const longWord = t => { const n = Math.max(...t.split(/[\s-]+/).map(w => w.length)); return n > 11 ? ' longest' : n > 8 ? ' long' : ''; };
const tile = i => {
  const o = offers(i), art = el('span', { class: 'art' }, i.title);
  if (i.poster) { const p = el('img', { src: i.poster, alt: '', loading: 'lazy', decoding: 'async' }); p.addEventListener('error', () => p.remove());
    if (!arrived.has(i.poster)) p.addEventListener('load', () => { arrived.add(i.poster); if (!moving()) move(p, [{ opacity: 0 }, {}], 300); }, { once: true }); art.append(p); if (ownKind(i.kind)?.lettering) art.append(el('span', { class: 'words' + longWord(i.title) }, el('strong', {}, i.title), i.author && el('small', {}, i.author))); }
  if (o[0] && !ownKind(i.kind)) art.append(icon(service(o[0].service), 'badge'));
  if (i.position && i.duration) { const b = el('i'); b.style.setProperty('--at', Math.min(1, i.position / i.duration)); art.append(b); }
  const lettered = ownKind(i.kind)?.lettering && i.poster; // its cover says title and author already
  const t = el('button', { class: 'tile', onclick: () => details(i) }, art, lettered ? '' : el('span', { class: 'name' }, i.title), el('small', {}, lettered && under(i) === i.author ? say('Not started') : under(i) || '\u00a0'));
  skin.bind(t, i); return t;
};
const row = (name, items, grid) => items.length ? el('section', {}, name && el('h2', {}, name), el('div', { class: grid ? 'grid' : 'row' }, ...items.map(tile))) : null;
function stage(i) {
  staged = i;
  const pic = el('div', { class: 'pic' }), o = offers(i)[0]; picture(pic, i);
  return el('div', { class: 'stage' }, pic, el('h1', {}, i.title), el('p', {}, [i.author, under(i)].filter((x, n, a) => x && a.indexOf(x) === n).join(', ')),
    el('div', { class: 'go' }, o && el('button', { class: 'main', onclick: () => start(i, o.service) }, svg('play'), ownKind(i.kind) ? verb(i) : verbOn(i, service(o.service).name)), el('button', { onclick: () => details(i) }, say('Details'))));
}
/* what is yours, and what there is to browse */
let tab = 'home', only = '', sort = 'all', options = null, turn = 0, typing;
const mine = { recent: [], saved: [], of: {}, marks: {} }, browsed = new Map(), tops = {};
const searching = () => $('#q').value.trim().length > 1;
const redraw = () => { lastLists = ''; if (!searching()) drawTab(); };
async function fetchMine() {
  const [r, f] = await Promise.all([call('/v1/recent'), call('/v1/favourites')]);
  Object.assign(mine, { recent: r.items, saved: f.items });
  // A module with a mark is asked again only when that changes; one without, every time.
  await Promise.all([...modules].map(async ([id, m]) => {
    const mark = status?.marks?.[id]; if (!m.fetch || mark != null && mark === mine.marks[id]) return;
    mine.of[id] = await m.fetch(); mine.marks[id] = mark; if (mark != null) mine.region = null;
  }));
  if (!mine.region) mine.region = (await call('/v1/options')).region;
  keep.set('mine', 1, mine);
}
async function refresh() { if (moving()) return setTimeout(refresh, 400); try { await fetchMine(); if (!searching() && tab !== 'options') drawTab(); } catch { } }
/* Popular titles: a first screenful at once, then as many as the catalogue gives. */
// Kept lists belong to one set of services and one country.
const seenMark = () => services.map(s => s.id) + '|' + mine.region + (status?.only ? '|' + status.only : '');
const shelfKey = (kind, s) => kind + '|' + (s || '');
async function popular(kind, s) {
  const key = shelfKey(kind, s), had = browsed.get(key);
  if (had && (had.busy || had.items && Date.now() - had.at < 18e5)) return;
  const now = { busy: true, items: had?.items || keep.get(key, seenMark()), at: Date.now() }; browsed.set(key, now);
  for (const count of [40, 100]) {
    try { now.items = (await call('/v1/browse', { kind, service: s || '', count })).items; now.error = null; if (browsed.get(key) !== now) return; if (count === 40) keep.set(key, seenMark(), now.items); }
    catch (e) { if (e.message === 'unpaired') { browsed.delete(key); return; } if (!now.items) now.error = e.message; now.at = 0; break; }
    if (!searching() && (tab === 'home' || tab === kind && only === (s || ''))) { lastLists = ''; drawTab(); }
    if (now.items.length < count) break;
  }
  now.busy = false; if (now.error) { now.at = Date.now() - 17.8e5; if (!searching()) { lastLists = ''; drawTab(); } }
}
const note = (...t) => el('p', { class: 'note' }, ...t);
function put(...what) {
  const at = $('#scroll').scrollTop, rows = new Map([...document.querySelectorAll('#lists section')].map(x => [x.querySelector('h2')?.textContent, x.querySelector('.row')?.scrollLeft]));
  $('#lists').replaceChildren(...what.flat(3).filter(Boolean));
  $('#scroll').scrollTop = at; for (const x of document.querySelectorAll('#lists section')) { const l = rows.get(x.querySelector('h2')?.textContent); if (l) x.querySelector('.row').scrollLeft = l; }
}
function lists() { if (paired && tab === 'home' && !searching()) drawTab(); }
function drawTab() {
  if (searching() || !status) return;
  chips();
  if (tab === 'home') return home();
  if (tab === 'options') return drawOptions();
  if (ownKind(tab)) return ownPage(ownKind(tab));
  popular(tab, only); const p = browsed.get(shelfKey(tab, only)), key = [tab, only, p?.items?.length, p?.error].join('|') + marks();
  if (key === lastLists) return; lastLists = key;
  const at = only && service(only)?.name, name = at ? (tab === 'film' ? say`Popular films on ${at}` : say`Popular TV shows on ${at}`) : say(tab === 'film' ? 'Popular films' : 'Popular TV shows');
  put(p?.items ? row(name, p.items.map(own), true) || note(at ? say`Nothing is listed for ${at} in this country just now.` : say('Nothing is listed on your services in this country just now.')) : note(p?.error || say('Loading…')));
}
// How far each title is, in minutes. The one that plays moves on all the time, and the lists are not drawn again for that.
const minute = i => real() && i.key === status?.item?.key ? 'now' : Math.round((i.position || 0) / 60);
const marks = () => mine.recent.map(r => r.key + minute(r)).join();
function home() {
  popular('film'); popular('tv');
  const f = browsed.get('film|'), t = browsed.get('tv|');
  const going = i => i.position && i.duration && i.position / i.duration < .93, now = i => i.key !== status?.item?.key || !real();
  // The stage takes what was watched last. A module's own title takes it only when there is nothing to watch.
  const first = [...mine.recent].filter(i => offers(i).length).sort((x, y) => (going(y) ? 1 : 0) - (going(x) ? 1 : 0) || new Date(y.at || 0) - new Date(x.at || 0))[0] || [...mine.saved, ...(f?.items || []), ...fromModules('spare')].find(i => offers(i).length);
  const key = 'home' + JSON.stringify([mine.recent, mine.saved, fromModules('items')].map(l => l.map(i => [i.key, i.poster, minute(i), i.offers?.length]))) + services.map(s => s.id) + !!real() + status?.item?.key + JSON.stringify(mine.marks) + [f, t].map(p => p?.items?.slice(0, 40).map(i => i.key));
  if (key === lastLists) return; lastLists = key;
  const more = (name, kind, p) => { const r = p?.items && row(name, p.items.slice(0, 40).map(own)); r?.querySelector('h2').append(el('button', { class: 'all', onclick: () => go(kind) }, say('See all'))); return r; };
  put(!real() && first && stage(first), el('div', { class: 'row services' }, ...services.map(s => el('button', { 'aria-label': say`Open ${s.name} on the PC`, onclick: () => s.paste ? pasteSheet(s) : act('open', { service: s.id }) }, icon(s)))),
    inOrder([[10, row(say('Pick up where you left off'), mine.recent.filter(i => now(i) && (real() || i !== first)))], [20, row(say('Saved'), mine.saved)], [60, more(say('Popular films'), 'film', f)], [61, more(say('Popular TV shows'), 'tv', t)],
      ...fromModules('home', i => now(i) && (real() || i !== first))]));
  drawCards(!!real());
}
function ownPage(m) {
  const key = tab + JSON.stringify(mine.of[m.id], (k, v) => k === 'position' || k === 'duration' ? Math.round(v / 60) : v); // not for every second
  if (key === lastLists) return;
  lastLists = key; put(m.page());
}
/* the row of choices above a list */
function chips() {
  const find = searching(), box = $('#chips'), show = find || tab === 'film' || tab === 'tv'; box.hidden = !show; if (!show) return;
  const key = JSON.stringify([find, find && sort, only, services.map(s => s.id), status?.only]); if (box.dataset.key === key) return; box.dataset.key = key;
  const at = box.scrollLeft, chip = (on, act, name, ...k) => el('button', { 'aria-pressed': String(on), 'aria-label': name, onclick: () => { act(); lastLists = ''; $('#scroll').scrollTop = 0; find ? search(true) : drawTab(); chips(); } }, ...k);
  box.replaceChildren(...(find ? [['all', say('All')], ['film', say('Films')], ['tv', say('TV')], ...[...modules.values()].filter(m => m.kind && m.available()).map(m => [m.kind, m.label])].map(([k, t]) => chip(sort === k, () => { sort = k; if (ownKind(k)) only = ''; }, null, t)) : []),
    ...(find && ownKind(sort) ? [] : [!find && chip(!only, () => only = '', null, say('All services')), ...services.filter(s => !s.module && !s.paste && within(s.id)).map(s => chip(only === s.id, () => only = only === s.id ? '' : s.id, say`Only ${s.name}`, icon(s)))].filter(Boolean)));
  box.scrollLeft = at;
}
function go(to) {
  if (searching() || $('#q').value) { $('#q').value = ''; $('#clear').hidden = true; clearTimeout(typing); turn++; } else tops[tab] = $('#scroll').scrollTop;
  const order = [...document.querySelectorAll('[data-tab]')].map(b => b.dataset.tab), way = Math.sign(order.indexOf(to) - order.indexOf(tab));
  const same = to === tab; tab = to; $('#q').blur(); $('#remote').classList.remove('searching'); $('#remote').classList.toggle('away', tab !== 'home');
  for (const b of document.querySelectorAll('[data-tab]')) b.dataset.tab === tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current');
  if (tab !== 'film' && tab !== 'tv') only = '';
  if (tab === 'options') options = null;
  lastLists = ''; $('#lists').replaceChildren(); drawTab(); if (status) draw(); $('#scroll').scrollTop = same ? 0 : tops[tab] || 0;
  mark(); if (!same) for (const e of [$('#lists'), $('#live')]) move(e, { opacity: [0, 1], transform: [`translateX(${way * 36}px)`, 'none'] }, 280);
}
/* The light over the section you are in. */
function mark() {
  const b = $('[data-tab][aria-current]'), m = $('#mark'); if (!b?.offsetWidth) return;
  m.style.transform = `translateX(${b.offsetLeft + b.offsetWidth / 2 - 14}px)`; if (!m.classList.contains('on')) requestAnimationFrame(() => requestAnimationFrame(() => m.classList.add('on')));
}
addEventListener('resize', mark);
$('#nav').addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) go(b.dataset.tab); });
$('[data-tab=home]').setAttribute('aria-current', 'page');

/* options: the everyday ones. Accounts, tokens and paired devices stay on the PC. */
async function drawOptions() {
  if (!options) { put(note(say('Loading…'))); try { options = await call('/v1/options'); } catch (e) { if (tab === 'options' && !searching()) put(note(e.message)); return; } if (tab !== 'options' || searching()) return; }
  const o = options, set = async b => { try { options = await call('/v1/options', b); if (b.region != null || b.hide || b.show) browsed.clear(); await poll(); } catch (e) { if (e.message !== 'unpaired') toast(e.message); } if (tab === 'options' && !searching()) drawOptions(); };
  const flip = (name, small, on, act, pic) => { const i = el('input', { type: 'checkbox', role: 'switch', onchange: e => act(e.target.checked) }); i.checked = on; return el('label', { class: 'lock' }, pic, el('span', {}, name, small && el('small', {}, small)), i); };
  const sw = (k, name, small) => flip(name, small, o.switches[k], v => set({ [k]: v }));
  const land = countryName;
  const region = el('select', { onchange: e => set({ region: e.target.value }) }, ...['', 'GB', 'IE', 'FR', 'BE', 'CH', 'DE', 'ES', 'US', 'CA', 'AU'].map(c => { const x = el('option', { value: c }, c ? land(c) : o.autoRegion ? say`Automatic (${land(o.region)})` : say('Automatic')); x.selected = c === (o.autoRegion ? '' : o.region); return x; }));
  const panel = (k, { name }) => o.panels.includes(k) && el('button', { onclick: async () => { try { await call('/v1/panel', o.panel === k ? {} : { name: k }); options = null; drawOptions(); } catch (e) { toast(e.message); } } }, o.panel === k ? say`Close the ${name} panel` : say`Open the ${name} panel`);
  const skins = el('select', { onchange: e => set({ skin: e.target.value }) }, ...[{ id: '', name: 'Foyer' }, ...o.skins].map(s => { const x = el('option', { value: s.id }, s.name); x.selected = s.id === o.skin; return x; }));
  const tongues = el('select', { onchange: e => set({ language: e.target.value }) }, ...[{ code: '', name: say('Same as Windows') }, ...o.languages].map(l => { const x = el('option', { value: l.code }, l.name); x.selected = l.code === o.language; return x; }));
  const extras = Object.entries(o.modules || {}).filter(([, x]) => x.extension);
  put(el('div', { class: 'opts' },
    el('h2', {}, say('Playing')), sw('fullOnPlay', say('Fill the screen when something starts')), sw('skipAds', say('Press “Skip ad”'), say('When the service offers it')), sw('skipIntros', say('Skip intros and recaps')), sw('nextEpisode', say('Next episode at the end'), say('May cut off scenes in the credits')),
    el('button', { onclick: where }, svg('screen'), say('Choose screen and sound')),
    extras.length > 0 && el('h2', {}, say('Extras')), ...extras.map(([, x]) => sw(x.switch, x.name, say(o.switches[x.switch] && x.state !== 'On' ? x.state : x.note))),
    o.panels.length > 0 && el('div', { class: 'go' }, ...extras.map(([id, x]) => panel(id, x))), o.panels.length > 0 && el('p', {}, say('The panels open on the PC’s screen.')),
    el('h2', {}, say('Look')), el('label', { class: 'lock' }, el('span', {}, say('Skin'), el('small', {}, say('For the PC and this remote'))), skins), flip(say('Effects'), null, o.effects, v => set({ effects: v })),
    el('h2', {}, say('Your services')), ...o.services.map(s => flip(s.name, null, s.shown, v => set(v ? { show: s.id } : { hide: s.id }), icon(s))),
    el('label', { class: 'lock' }, el('span', {}, say('Country'), el('small', {}, say('Automatic follows your VPN'))), region),
    el('h2', {}, say('Foyer')), el('label', { class: 'lock' }, el('span', {}, say('Language'), el('small', {}, say('For the PC and this remote'))), tongues), sw('groupSeries', say('Group search results by series')), sw('track', say('Remember what I play'), say('Kept on the PC')), ...fromModules('options', sw), sw('preload', say('Keep my services ready'), say('Quicker to switch, uses more memory')),
    el('p', {}, say('Signing in and paired devices are in Settings on the PC.'))));
}

/* The link of a video, for a service that is used by pasting one: here, or in the search box. */
function watchLink(text, s = services.find(s => s.paste && /^(https?:\/\/)?[\w.-]+\.[a-z]+\//i.test(text.trim()) && new RegExp(s.paste).test(text))) {
  if (!s || !new RegExp(s.paste).test(text)) return false; navigator.vibrate?.(8); toast(say`Opening it on the PC`); act('watch', { link: text.trim() }); return true;
}
function pasteSheet(s) {
  const q = el('input', { type: 'text', inputmode: 'url', autocomplete: 'off', autocapitalize: 'off', placeholder: 'https://…', 'aria-label': say`Link to a ${s.name} video` }), bad = el('p', { role: 'alert' });
  const watch = quiet => { if (watchLink(q.value, s)) { q.blur(); close(); } else if (!quiet) bad.textContent = say`That is not a link to a ${s.name} video.`; };
  const f = el('form', { class: 'paste' }, el('h2', {}, icon(s), say`Watch a ${s.name} video`), el('p', {}, say('Copy the link of a video and paste it here.')), q, bad, el('button', { class: 'main' }, say('Watch on the PC')));
  f.addEventListener('submit', e => { e.preventDefault(); watch(); }); q.addEventListener('paste', () => setTimeout(() => watch(true))); q.addEventListener('input', () => { bad.textContent = ''; });
  $('#sheet').replaceChildren(el('button', { class: 'x', 'data-close': '', 'aria-label': say('Close') }, svg('close')), f); openSheet($('#sheet')); q.focus({ preventScroll: true });
}

/* search */
function results(r, q) {
  const { groups, rest } = r.group ? bySeries(r.items) : { groups: [], rest: r.items }, name = service(only)?.name;
  const look = ownKind(sort) ? [] : services.filter(s => s.search && within(s.id));
  put(groups.map(g => row(g.name, g.items.map(own))), row(groups.length ? say('Other titles') : '', rest.map(own), true),
    !r.items.length && note(ownKind(sort) ? ownKind(sort).none(q) : name ? say`Nothing called “${q}” is on ${name}.` : say`Nothing called “${q}” is on your services.`),
    look.length > 0 && el('div', { class: 'look' }, el('h3', {}, say('Look on a service, on the PC')), el('div', {}, ...look.map(s => el('button', { 'aria-label': say`Search ${s.name} on the PC`, onclick: () => { toast(say`Searching ${s.name} on the PC`); act('open', { service: s.id, q }); } }, icon(s))))), !r.more && videoList(q, !only && sort === 'all' && !inTitles(q, r.items)));
}
/* Whether any title really has the words looked for. The catalogue nearly always answers with something a little like them. */
const inTitles = (q, items) => { const words = t => String(t || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().match(/[\p{L}\p{N}]+/gu) || [], want = words(q).filter(w => !/^(the|a|an|le|la|les|l)$/.test(w)); return items.some(i => { const has = words(i.title); return want.every(w => has.some(x => x.startsWith(w))); }); };
/* Videos on YouTube: by themselves when nothing else was found, otherwise when asked for. */
function videoList(q, none) {
  if (!services.some(s => s.id === 'youtube') || ownKind(sort)) return null;
  const box = el('div', { class: 'videos' }), head = el('h2', {}, say('Videos on YouTube')), at = turn;
  const ask = async () => { box.replaceChildren(head, el('p', {}, say('Looking on YouTube…'))); let r; try { r = await call('/v1/videos?q=' + encodeURIComponent(q)); } catch (e) { r = { error: e.message }; } if (at !== turn) return;
    if (r.items?.length) box.replaceChildren(head, ...r.items.map(v => el('button', { class: 'vid', onclick: () => { navigator.vibrate?.(8); toast(say`Starting ${v.title} on the PC`); go('home'); act('watch', { link: v.url }); } }, el('span', { class: 'still' }, v.image && el('img', { src: v.image, alt: '', loading: 'lazy' }), v.length && el('b', {}, v.length)), el('span', {}, el('strong', {}, v.title), el('small', {}, v.by)))));
    else box.replaceChildren(head, el('p', {}, r.noKey ? say('To see videos here, add your own free YouTube key in Settings on the PC.') : r.error || say`YouTube has nothing called “${q}”.`)); };
  if (none) setTimeout(() => at === turn && ask(), 600); else box.append(el('button', { onclick: ask }, say('Look on YouTube'))); return box;
}
async function search() {
  const q = $('#q').value.trim(), at = ++turn, ask = { q, kind: sort, service: only, count: 40 };
  try {
    const r = await call('/v1/browse', ask); if (at !== turn) return;
    lastLists = ''; $('#scroll').scrollTop = 0; results(r, q);
    if (r.more) { const g = await call('/v1/browse', { ...ask, series: true }); if (at === turn && !g.more) results(g, q); }
  } catch (e) { if (at === turn && e.message !== 'unpaired') toast(e.message); }
}
$('#q').addEventListener('input', () => {
  if (watchLink($('#q').value)) { $('#clear').click(); $('#q').blur(); return; }
  clearTimeout(typing); turn++; const on = searching(), was = $('#remote').classList.contains('searching');
  if (on && !was) { tops[tab] = $('#scroll').scrollTop; only = ''; sort = 'all'; }
  $('#clear').hidden = !$('#q').value; $('#remote').classList.toggle('searching', on); chips(); if (status) draw();
  if (!on) { if (was) { only = ''; lastLists = ''; $('#lists').replaceChildren(); drawTab(); } return; }
  typing = setTimeout(search, 220);
});
$('#clear').addEventListener('click', () => { $('#q').value = ''; $('#q').dispatchEvent(new Event('input')); $('#q').focus(); });
$('#find').addEventListener('submit', e => { e.preventDefault(); $('#q').blur(); });
let n = 0, lastPoll = 0;
setInterval(() => { if (paired && (!document.hidden || silence && !silence.paused) && !(moving() && performance.now() - lastPoll < 5000)) { lastPoll = performance.now(); poll(); if (++n % 6 === 0) refresh(); } }, 1200);
document.addEventListener('visibilitychange', () => { if (paired && !document.hidden) { poll(); refresh(); } });
(async () => {
  await dress(null);
  await loadModules('phone.js');
  // A module with a kind of its own gets a tab, before Options.
  for (const m of modules.values()) if (m.kind) $('[data-tab=options]').before(el('button', { 'data-tab': m.kind, hidden: '' }, svg(m.icon), m.label));
  if ([...modules.values()].some(m => m.kind)) for (const a of ['placeholder', 'aria-label']) $('#q').setAttribute(a, say`Search films, TV and ${andList([...modules.values()].filter(m => m.kind).map(m => m.label.toLowerCase()))}`);
  try { status = await call('/v1/status'); services = status.services; Object.assign(mine, keep.get('mine', 1) || {}); show(true); draw(); drawTab(); refresh(); } catch (e) { if (e.message !== 'unpaired') { show(false); $('#problem').textContent = say('Cannot reach Foyer. Is it open on the PC?'); } } })();
