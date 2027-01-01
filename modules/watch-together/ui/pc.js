'use strict';
/* Watch parties: the party itself, its panel on the PC, and what the phone is told. link.js connects people and sync.js decides
   who has to catch up. The host is at the centre: everyone is connected to the host, who passes on what they say. */
(() => {
  const ID = 'watch-together', base = document.currentScript.src.replace(/pc\.js.*$/, ''), V = 1, MOST = 8;
  const CHEERS = ['😂', '😍', '😮', '😢', '👏', '🔥', '🍿', '💀'];
  document.head.append(h('link', { rel: 'stylesheet', href: base + 'pc.css' }));
  const loaded = Promise.all(['link.js', 'sync.js'].map(f => new Promise(done => document.head.append(h('script', { src: base + f, onload: done, onerror: done })))));
  const tellIt = (act, o) => tell(ID, act, o);
  const clean = (s, most) => String(s ?? '').replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, ' ').trim().slice(0, most);
  const GIF = /^https:\/\/(media\d*|i)\.giphy\.com\/[\w./-]+\.(gif|webp)$/;
  /* Videos on other websites: shared only when the host presses for it, and opened only when the guest agrees to that site. */
  const address = u => { try { const x = new URL(String(u)); return /^https?:$/.test(x.protocol) && !x.username && x.href.length < 2000 ? x : null; } catch { return null; } };
  const samePage = (a, b) => { a = address(a); b = address(b); return !!a && !!b && a.host === b.host && a.pathname === b.pathname && a.searchParams.get('v') === b.searchParams.get('v'); };
  /* A video from the host's PC goes by a number that says nothing. Each PC plays it from a page of its own, which ends with that number: see PartyFiles.cs. */
  const FILE = /^[0-9a-f]{16}$/, BLOCK = 262144, PIECE = 65000, fileAt = u => /^http:\/\/127\.0\.0\.1:\d+\/[0-9a-f]{32}\/([0-9a-f]{16})$/.exec(String(u))?.[1] || null;
  const fileOf = x => x && FILE.test(x.file) && Number.isSafeInteger(x.size) && x.size > 0 ? { key: 'f:' + x.file, file: x.file, title: clean(x.title, 200) || say('Video'), size: x.size, lock: !!x.lock } : null;
  const mine = () => status(ID).services || [], byId = id => mine().find(s => s.id === id);

  /* phase: off, opening, host, looking, connecting, password, confirm, guest or lost. direct: a party without relays, where each guest gets a Foyer code. */
  let P = { phase: 'off', note: '' }, turn = 0;
  const on = () => P.phase !== 'off', inside = () => P.phase === 'host' || P.phase === 'guest';
  const fresh = o => ({ note: '', people: [], list: [], both: [], lines: [], next: [], unread: 0, narrow: true, missing: {}, target: null, guests: new Map(), ...o });
  const keep = () => { on() && (P.code || P.role === 'host') ? sessionStorage.party = JSON.stringify({ role: P.role, code: P.code, direct: P.direct, password: P.password, has: P.has }) : delete sessionStorage.party; };

  function line(l) {
    P.lines.push({ n: (P.lines.at(-1)?.n || 0) + 1, ...l }); if (P.lines.length > 150) P.lines.shift();
    if (!l.mine && !l.quiet) P.unread++; // until the chat is on screen: see draw
    for (const x of extras.values()) x.on.line?.(l);
    if (l.cheer) tellIt('over', { who: l.who, text: l.text }); // over the picture for everyone, whoever sent it
    else if (!l.mine && (state.panel !== ID || full())) tellIt('over', { who: l.quiet ? '' : l.who, text: l.gif ? say('Sent a GIF') : l.text });
    changed();
  }
  const full = () => innerWidth === screen.width && innerHeight >= screen.height - 2;
  const quiet = text => line({ quiet: true, text });

  /* ---- the overlap of services ---- */
  // Compared by id and by the site they are for, since anyone can add a service of their own under any id.
  const has = s => { const m = byId(s.id); return !!m && m.site === s.site; };
  function overlap() {
    if (P.role !== 'host') return;
    const inParty = [...P.guests.values()].filter(g => g.has);
    P.both = P.list.map(s => s.id).filter(id => inParty.every(g => g.has.includes(id)));
    P.missing = Object.fromEntries(inParty.map(g => [g.id, P.list.filter(s => !g.has.includes(s.id)).map(s => s.name)]).filter(([, m]) => m.length));
    all({ t: 'both', ids: P.both }); narrow();
  }
  let narrowed = 'null';
  function narrow() {
    const others = P.role === 'host' ? [...P.guests.values()].some(g => g.has) : P.phase === 'guest';
    const ids = inside() && others && P.narrow && P.both.length ? P.both : null, now = JSON.stringify(ids);
    if (now !== narrowed) { narrowed = now; tellIt('only', { ids }); } changed();
  }

  /* ---- other modules may send data of their own through the party: modules.get('watch-together').channel(name, on) ---- */
  /* on.receive(from, data), on.changed() and on.line(chat line). It gives { send(data, quick), close(), ids, me, can }. Only those who have opened the
     same channel get anything, and everyone learns who they are. from and ids are the numbers in people. */
  const extras = new Map(), NAMED = /^[a-z][a-z0-9-]{0,40}$/;
  function channel(name, on) {
    const x = { on, ids: [] }; extras.set(name, x); hello(name); const up = o => P.role === 'host' ? deliver(0, o, null) : P.phase === 'guest' && P.carries && (o.q ? P.link?.quick(o) : P.link?.send(o));
    return { send(d, quick) { if (inside()) up({ t: 'x', c: name, d, ...(quick && { q: 1 }) }); }, close() { if (extras.get(name) !== x) return; extras.delete(name); if (P.role === 'host') whoIn(name); else P.link?.send({ t: 'x-', c: name }); }, get ids() { return inside() ? x.ids : []; }, get me() { return P.role === 'host' ? 0 : P.id; }, get can() { return P.role === 'host' || !!P.carries; } };
  }
  const hello = name => { if (P.role === 'host') whoIn(name); else if (P.phase === 'guest') P.link?.send({ t: 'x+', c: name }); };
  const inIt = name => [...(extras.has(name) ? [0] : []), ...[...P.guests.values()].filter(g => g.has && g.x.has(name)).map(g => g.id)];
  function whoIn(name) { if (P.phase !== 'host') return; const ids = inIt(name); all({ t: 'xs', c: name, ids }); areIn(name, ids); }
  function areIn(name, ids) {
    const had = (P.rooms ||= {})[name] || []; P.rooms[name] = ids; const x = extras.get(name); if (x) { x.ids = ids; x.on.changed?.(); } const me = P.role === 'host' ? 0 : P.id;
    if (name === 'virtual-cinema') for (const id of ids) if (!had.includes(id) && id !== me) { const p = P.people.find(p => p.id === id); if (p) quiet(say`${p.name} is in the virtual cinema`); } changed();
  }
  function deliver(from, m, but) { // at the host: to everyone else who is in it
    for (const g of P.guests.values()) if (g !== but && g.has && g.x.has(m.c)) { const o = { t: 'x', c: m.c, d: m.d, f: from }; m.q ? g.link.quick(o) : g.link.send(o); } if (from !== 0) extras.get(m.c)?.on.receive?.(from, m.d);
  }

  /* ---- host ---- */
  const all = (o, but) => { for (const g of P.guests.values()) if (g.has && g !== but) g.link.send(o); };
  const people = () => { const l = [{ id: 0, name: P.me, host: true }, ...[...P.guests.values()].filter(g => g.has).map(g => ({ id: g.id, name: g.name, state: g.state }))]; P.people = l; all({ t: 'people', people: l }); changed(); };
  const shareList = () => mine().filter(s => s.shown).map(({ id, name, site }) => ({ id, name, site }));
  const secretOf = p => clean(p, 100);
  async function start({ code, direct = settings.togetherDirect, password } = {}) {
    if (on() || !ready()) return; direct = !!direct; const t = ++turn; P = fresh({ phase: 'opening', role: 'host', me: settings.togetherName, direct, password: secretOf(password) }); changed(); await loaded;
    if (direct !== !!settings.togetherDirect) send('settings', { change: { togetherDirect: direct } }); // the same next time
    if (t !== turn) return; P.code = direct ? null : partyLink.tidy(code) || partyLink.newCode(); P.list = shareList(); P.lead = partySync.leader(); P.ids = 1;
    if (direct) { P.phase = 'host'; keep(); people(); tellIt('watch', { on: true }); return inviteText(); }
    const room = await partyLink.host(P.code, { password: P.password, relays: partyLink.relaysFrom(settings.togetherRelays), full: () => P.guests.size >= MOST, arrive,
      changed: r => { if (t !== turn) return; P.relays = r.map(x => ({ name: new URL(x.url).hostname, up: x.up, refused: x.refused })); changed(); } });
    if (t !== turn) return room.close(); P.room = room; P.phase = 'host'; keep(); people(); tellIt('watch', { on: true });
  }
  function arrive(link, on) {
    if (P.role !== 'host' || P.guests.size >= MOST) return link.close();
    if (P.invite?.joining) P.invite = null;
    const g = { id: P.ids++, link, name: '', state: 'away', has: null, said: [], x: new Set(), sent: 0, second: 0 }, party = P; P.guests.set(g.id, g);
    const late = setTimeout(() => { if (!g.name) link.close(); }, 15000);
    on.close = () => { clearTimeout(late); if (P !== party || !P.guests.delete(g.id)) return; if (g.has) { quiet(say`${g.name} left`); people(); overlap(); for (const c of g.x) whoIn(c); } };
    on.message = m => {
      if (P !== party) return;
      if (m.t === 'hello' && !g.name) {
        g.name = clean(m.name, 24) || say('Guest'); if (P.people.some(p => p.name === g.name)) g.name = (g.name + ' ' + (g.id + 1)).slice(0, 28);
        if (m.v !== V) { link.send({ t: 'bye', why: 'version', v: V }); link.close(); return; }
        link.send({ t: 'welcome', v: V, you: g.id, name: g.name, host: P.me, services: P.list, x: 1 }); g.files = m.f === 1;
      } else if (!g.name) return;
      // Only answers about the host's own list are taken, so nobody's other services are ever known here.
      else if (m.t === 'confirm' && Array.isArray(m.has)) {
        const first = !g.has; g.has = P.list.map(s => s.id).filter(id => m.has.includes(id)); if (first) quiet(say`${g.name} joined`); people(); overlap();
        link.send({ t: 'may', share: settings.togetherShare }); if (P.next.length) link.send({ t: 'next', next: P.next }); if (first && P.target) titleTo(g); if (P.coming != null) link.send({ t: 'soon', title: P.coming }); if (P.at) link.send({ t: 'at', ...P.at, pos: partySync.where(P.at, performance.now()) });
        for (const c of Object.keys(P.rooms || {})) link.send({ t: 'xs', c, ids: P.rooms[c] });
      } else if (!g.has) return;
      else if (m.t === 'x+' && NAMED.test(m.c) && g.x.size < 8) { g.x.add(m.c); whoIn(m.c); }
      else if (m.t === 'x-' && g.x.delete(m.c)) whoIn(m.c);
      else if (m.t === 'x' && g.x.has(m.c)) { const s = Math.floor(performance.now() / 1000); if (s !== g.second) { g.second = s; g.sent = 0; } if (++g.sent <= 90 && JSON.stringify(m.d ?? null).length < 4000) deliver(g.id, m, g); }
      else if (m.t === 'need') feed(g, m.id, m.i);
      else if (m.t === 'state' && ['ok', 'wait', 'away'].includes(m.state)) { g.state = m.state; people(); }
      else if (m.t === 'cannot') { const s = P.list.find(s => s.id === P.target?.service)?.name || ''; quiet(m.why === 'service' ? say`${g.name} doesn’t have ${s}` : say`${P.target?.title || ''} isn’t on ${s} where ${g.name} is`); }
      else if (m.t === 'ask' && settings.togetherShare && P.coming == null && performance.now() - (P.named || 0) > 3000) { // not one about the film before
        if (Number.isFinite(m.to) && m.to >= 0) { send('player', { command: 'seekTo', value: m.to }); everyone(say`${g.name} went to ${clock(m.to)}`); }
        if (typeof m.playing === 'boolean' && m.playing !== P.at?.playing) { send('player', { command: m.playing ? 'play' : 'pause' }); everyone(m.playing ? say`${g.name} pressed play` : say`${g.name} paused`); }
        setTimeout(() => tellIt('now'), 200);
      } else if (['say', 'suggest', 'vote', 'drop'].includes(m.t)) {
        const now = Date.now(); g.said = g.said.filter(x => now - x < 6000); if (g.said.push(now) > 12) return;
        if (m.t === 'suggest') suggested(m.item, g.id, g.name); else if (m.t === 'vote') voted(m.key, g.id); else if (m.t === 'drop') dropped(m.key, g.id); else { const l = words(m); if (l) pass({ who: g.name, ...l }, g); }
      }
    };
  }
  const words = m => GIF.test(m.gif) ? { gif: m.gif } : CHEERS.includes(m.cheer) ? { text: m.cheer, cheer: true } : clean(m.text, 500) ? { text: clean(m.text, 500) } : null;
  const pass = (l, from) => { all({ t: 'said', ...l }, from); line({ ...l, mine: !from }); };
  const everyone = (text, mine) => { all({ t: 'said', quiet: true, text }); line({ quiet: true, text, mine }); }; // in the host's language

  /* ---- up next: anyone suggests and votes, the host starts one ---- */
  const POSTER = /^https:\/\/images\.justwatch\.com\/[\w./-]+$/;
  const pickOf = i => i && /^t[ms]\d{1,12}$/.test(i.key) ? { key: i.key, title: clean(i.title, 200), year: +i.year > 1800 && +i.year < 2200 ? +i.year : undefined, poster: POSTER.test(i.poster) ? i.poster : undefined } : null;
  const order = l => l.sort((a, b) => b.votes.length - a.votes.length); // equal ones stay in the order they came
  const tellNext = () => { order(P.next); all({ t: 'next', next: P.next }); changed(); };
  function suggested(i, id, who) { const p = pickOf(i), had = p && P.next.find(x => x.key === p.key); if (!p) return; if (had) { if (!had.votes.includes(id)) had.votes.push(id); } else { if (P.next.length >= 30 || P.next.filter(x => x.from === id).length >= 8) return; P.next.push({ ...p, by: who, from: id, votes: [id] }); everyone(say`${who} suggests ${p.title}`, id === 0); } tellNext(); }
  function voted(key, id) { const x = P.next.find(x => x.key === key); if (!x) return; x.votes = x.votes.includes(id) ? x.votes.filter(v => v !== id) : [...x.votes, id]; tellNext(); }
  function dropped(key, id) { const had = P.next.length; P.next = P.next.filter(x => !(x.key === key && (id === 0 || x.from === id))); if (P.next.length !== had) { tellNext(); sweep(); } }
  const suggest = i => { const p = pickOf(i); if (!inside() || !p) return; P.role === 'host' ? suggested(p, 0, P.me) : P.link?.send({ t: 'suggest', item: p }); toast(say`Suggested ${p.title}`); };
  const vote = key => P.role === 'host' ? voted(key, 0) : P.link?.send({ t: 'vote', key }), drop = key => P.role === 'host' ? dropped(key, 0) : P.link?.send({ t: 'drop', key });
  const begin = key => { const x = P.role === 'host' && P.next.find(x => x.key === key); if (x?.file) playFile(x); else if (x) tellIt('start', { item: x }); };

  /* ---- a video from the host's PC ---- */
  /* Those of this PC, whether picked here or sent from the phone. What came from the phone is deleted once it is neither playing nor listed. */
  const own = new Map(); let playing = null;
  const sweep = () => { for (const [id, x] of own) if (x.temp && id !== playing && !P.next?.some(n => n.file === id)) { own.delete(id); tellIt('forget', { of: id }); } };
  function brought(f, then) { // after it was looked through and decided on
    const x = fileOf({ ...f, file: f.id }); if (!x || P.phase === 'guest') return; own.set(x.file, { ...x, temp: !!f.temp });
    if (P.phase !== 'host') { playing = x.file; tellIt('file', { of: x.file }); sweep(); } else if (then === 'list') addFile(x); else playFile(x);
  }
  function addFile(p) {
    if (!p || P.next.some(x => x.key === p.key)) return; if (P.next.length >= 30) return toast(say('The list is full.'));
    P.next.push({ ...p, by: P.me, from: 0, votes: [0] }); everyone(say`${P.me} suggests ${p.title}`, true); tellNext();
  }
  function playFile(x) { playing = x.file; P.opening = performance.now(); tellFile(x); tellIt('file', { of: x.file }); dropped(x.key, 0); sweep(); }
  function tellFile(x) { P.coming = null; P.target = { file: x.file, title: x.title, size: x.size, lock: !!settings.togetherProtect, called: say('From your PC') }; (P.shown ||= new Set()).add(x.file); P.share = P.title = null; P.gone = 0; P.lead = partySync.leader(); P.at = null; for (const g of P.guests.values()) if (g.has) { g.wants = []; titleTo(g); } changed(); }
  function titleTo(g) { const t = P.target; if (t.file && !g.files) return quiet(say`${g.name} needs a newer Foyer to watch videos from your PC`); g.link.send({ t: 'title', ...t, ...(t.file && { called: '' }) }); }
  /* Parts go to each guest one after the other, as fast as their line takes them. */
  async function feed(g, id, i) {
    if (!FILE.test(id) || id !== P.target?.file || !Number.isInteger(i) || i < 0 || i * BLOCK >= P.target.size) return; const q = g.wants ||= []; if (q.includes(i)) return; q.push(i); if (q.length > 24) q.shift(); if (g.feeding) return; g.feeding = true;
    try { while (q.length && P.guests?.get(g.id) === g && P.target?.file) { const file = P.target.file, n = q[0], b = await piece(file, n); if (b && P.target?.file === file) for (let at = 0; at < b.length; at += PIECE) { const some = b.subarray(at, at + PIECE), m = new Uint8Array(16 + some.length), v = new DataView(m.buffer); for (let k = 0; k < 8; k++) m[k] = parseInt(file.substr(k * 2, 2), 16); v.setUint32(8, n); v.setUint32(12, at); m.set(some, 16); if (!await g.link.bytes(m)) return; } const k = q.indexOf(n); if (k >= 0) q.splice(k, 1); } }
    finally { g.feeding = false; }
  }
  const un64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0)), reading = new Map(); let asked = 0; // parts being read from the disk
  const piece = (id, i) => new Promise(done => { const n = ++asked, late = setTimeout(() => got({ n }), 10000); reading.set(n, d => { clearTimeout(late); done(d ? un64(d) : null); }); tellIt('read', { of: id, i, n }); });
  const got = m => { const f = reading.get(m.n); reading.delete(m.n); f?.(m.data); };
  /* At a guest: what comes is put together, and handed to Foyer once a part is whole. */
  const coming = new Map(); function bytes(buf) {
    const t = P.target; if (!t?.file) return; const m = new Uint8Array(buf), v = new DataView(buf), id = [...m.subarray(0, 8)].map(x => x.toString(16).padStart(2, '0')).join(''), i = v.getUint32(8), at = v.getUint32(12), long = Math.min(BLOCK, t.size - i * BLOCK), some = m.subarray(16); if (id !== t.file || long <= 0 || at + some.length > long) return;
    const key = id + i; let p = at === 0 ? null : coming.get(key); if (at === 0) { p = { all: new Uint8Array(long), had: 0 }; coming.set(key, p); if (coming.size > 30) coming.delete(coming.keys().next().value); } if (!p || p.had !== at) return; p.all.set(some, at); p.had += some.length;
    if (p.had === long) { coming.delete(key); let s = ''; for (let k = 0; k < long; k += 32768) s += String.fromCharCode(...p.all.subarray(k, k + 32768)); tellIt('came', { of: id, i, data: btoa(s) }); }
  }

  /* ---- guest ---- */
  const WHY = () => ({ full: say('That party is full.'), nobody: say('No party answered. Check the code, and that the host’s party is still open.'), relays: say('The relays could not be reached. Check the internet connection, or ask for a Foyer code, which needs no relay.'),
    blocked: say('The host was found, but your two networks do not allow a direct connection. Another network, such as a phone’s hotspot, may work.') });
  /* A short code or a Foyer code, whichever it is. */
  async function enterCode(text, password) { if (on()) return; await loaded; password = secretOf(password); partyLink.peek(text) ? joinText(text, password) : join(text, 0, password); }
  function askPassword(entry, wrong) { off(); P = fresh({ phase: 'password', role: 'guest', me: settings.togetherName, entry, note: wrong ? say('That password is not right.') : '' }); changed(); if (state.panel !== ID) tellIt('over', { who: '', text: say('This party has a password.') }); }
  function password(p) { p = secretOf(p); if (P.phase !== 'password' || !p) return; const { entry } = P; P = { phase: 'off', note: '' }; enterCode(entry, p); }
  async function join(code, again, password = P.password) {
    if (on() && !again || !ready()) return; await loaded; const tidy = partyLink.tidy(code);
    if (!tidy) { P.note = say('A code has 12 letters and numbers, such as ABCD-EFGH-JKMN.'); return changed(); }
    const t = ++turn; P = again ? Object.assign(P, { phase: 'looking' }) : fresh({ phase: 'looking', role: 'guest', me: settings.togetherName, code: tidy, password }); changed();
    try {
      const { connection, on } = await partyLink.join(tidy, { password, relays: partyLink.relaysFrom(settings.togetherRelays), stopped: () => t !== turn, step: s => { if (t === turn) { P.phase = s; changed(); } } });
      if (t !== turn) return connection.close(); enter(connection, on);
    } catch (e) { if (t !== turn) return; if (e.why === 'password' || e.why === 'wrong') return askPassword(tidy, e.why === 'wrong'); if (e.why === 'later') return off(say('There were too many wrong passwords. Try again in ten minutes.')); if (again && again < 5) return lost(again + 1); off(again ? say('The connection to the party was lost.') : WHY()[e.why] || WHY().nobody); }
  }
  function lost(n = 1) { const t = turn; P.phase = 'lost'; narrow(); setTimeout(() => { if (t === turn && P.phase === 'lost') join(P.code, n); }, [1500, 4000, 10000, 20000, 40000][n - 1]); }
  function enter(link, on) {
    const party = P; P.link = link; P.follow = partySync.follower(); P.phase = 'connecting'; P.mood = ''; changed();
    on.close = () => { if (P !== party || P.link !== link) return; P.link = null; P.at = null; P.code ? lost() : off(say('The connection to the party was lost.')); };
    on.bytes = b => { if (P === party) bytes(b); };
    on.message = m => {
      if (P !== party) return;
      if (m.t === 'welcome') {
        if (m.v !== V) return off(say('One of you needs a newer Foyer. Update both, then try again.'));
        P.id = +m.you; P.me = clean(m.name, 28); P.host = clean(m.host, 24); P.carries = !!m.x; offered(m.services);
      } else if (m.t === 'services') offered(m.services);
      else if (m.t === 'bye') { const who = P.host || say('The host'); off(m.why === 'version' ? say('One of you needs a newer Foyer. Update both, then try again.') : say`${who} ended the party. What you are watching carries on.`); }
      else if (P.phase === 'connecting') return;
      else if (m.t === 'people' && Array.isArray(m.people)) { P.people = m.people.slice(0, MOST + 1).map(p => ({ id: +p.id, name: clean(p.name, 28), host: !!p.host, state: ['ok', 'wait', 'away'].includes(p.state) ? p.state : undefined })); changed(); }
      else if (m.t === 'both' && Array.isArray(m.ids)) { P.both = m.ids.filter(id => P.list.some(s => s.id === id)); narrow(); }
      else if (m.t === 'next' && Array.isArray(m.next)) { P.next = m.next.slice(0, 30).map(x => ({ ...(pickOf(x) || fileOf(x)), by: clean(x.by, 28), from: +x.from, votes: (Array.isArray(x.votes) ? x.votes : []).slice(0, 12).map(Number) })).filter(x => x.key); changed(); }
      else if (m.t === 'xs' && NAMED.test(m.c) && Array.isArray(m.ids)) areIn(m.c, m.ids.slice(0, MOST + 1).map(Number));
      else if (m.t === 'x') { if (Number.isInteger(m.f)) extras.get(m.c)?.on.receive?.(m.f, m.d); }
      else if (m.t === 'may') { P.may = !!m.share; }
      else if (m.t === 'said') { const l = m.quiet ? { quiet: true, text: clean(m.text, 200) } : words(m.cheer ? { cheer: m.text } : m); if (l) line({ who: clean(m.who, 28), ...l }); }
      else if (m.t === 'title' && /^t[ms]\d+$/.test(m.key)) { const was = P.target; P.target = { key: m.key, title: clean(m.title, 200), service: String(m.service), episode: m.episode ? String(m.episode) : null, called: clean(m.called, 60) }; P.coming = null; P.at = null; P.agree = null; if (P.phase === 'guest' && !(P.mood === 'ok' && was?.key === P.target.key && was.service === P.target.service && was.episode === P.target.episode)) openTarget(); changed(); }
      else if (m.t === 'soon') { P.coming = clean(m.title, 200); P.at = null; changed(); if (state.panel !== ID || full()) tellIt('over', { who: P.host, text: P.coming ? say`is opening ${P.coming}` : say('is opening something else') }); }
      else if (m.t === 'title' && fileOf(m)) { const f = fileOf(m); P.target = { file: f.file, title: f.title, size: f.size, lock: f.lock, called: say`From ${P.host}’s PC` }; P.coming = null; P.at = null; P.agree = null; coming.clear(); if (P.phase === 'guest') openTarget(); changed(); }
      else if (m.t === 'title' && address(m.url)) { P.target = { url: address(m.url).href, title: clean(m.title, 200), site: address(m.url).host }; P.coming = null; P.at = null; if (P.phase === 'guest') openTarget(); changed(); }
      else if (m.t === 'idle') { P.coming = null; P.at = null; P.target = null; changed(); }
      else if (m.t === 'at' && Number.isFinite(m.pos) && P.coming == null) { const was = P.at; P.at = { playing: !!m.playing, pos: m.pos, t: performance.now(), advert: !!m.advert, waits: Array.isArray(m.waits) ? m.waits.slice(0, 8).map(x => clean(x, 28)) : [] }; if (!was || was.playing !== P.at.playing) tellIt('now'); if (was?.advert !== P.at.advert || String(was?.waits) !== String(P.at.waits)) changed(); }
    };
    link.send({ t: 'hello', v: V, name: settings.togetherName, f: 1 });
  }
  function offered(list) {
    const l = (Array.isArray(list) ? list : []).slice(0, 60).map(s => ({ id: clean(s?.id, 40), name: clean(s?.name, 40), site: clean(s?.site, 80) })).filter(s => s.id && s.name);
    const known = P.asked && l.every(s => P.asked.includes(s.id)); P.list = l;
    P.ticks = Object.fromEntries(l.map(s => [s.id, P.has && P.asked?.includes(s.id) ? P.has.includes(s.id) : has(s) && !!byId(s.id).shown]));
    if (known) confirm(); else { P.phase = 'confirm'; changed(); if (state.panel !== ID) tellIt('over', { who: '', text: say('Watch together needs an answer: which of these services do you have?') }); }
  }
  function confirm() { // answers only what the host asked about
    if (!P.link) return; P.has = P.list.filter(s => P.ticks[s.id] && has(s)).map(s => s.id); P.asked = P.list.map(s => s.id); P.link.send({ t: 'confirm', has: P.has });
    P.phase = 'guest'; P.mood = ''; keep(); tellIt('watch', { on: true }); narrow(); if (P.target && !P.opened) openTarget(); for (const c of extras.keys()) hello(c);
  }
  let shielded = false; const shield = on => { if (on !== shielded) { shielded = on; tellIt('shield', { on }); } }; // see Shield in WatchTogether.cs
  function openTarget() {
    const t = P.target; if (!t) return; P.follow.reset(performance.now()); P.opened = t; P.openedAt = performance.now(); P.until = P.openedAt + 60000; P.wrong = '';
    if (t.file) { shield(t.lock); tellIt('away', { of: t.file, title: t.title, size: t.size, lock: t.lock }); mood('wait'); return changed(); }
    if (t.url) {
      if (!(P.sites ||= []).includes(t.site)) { P.agree = t; P.until = 0; changed(); if (state.panel !== ID) tellIt('over', { who: P.host, text: say`wants to open a video on ${t.site}. Answer in Watch together.` }); return; }
      P.agree = null; tellIt('page', { url: t.url }); mood('wait'); return changed();
    }
    if (!P.has.includes(t.service)) { P.wrong = say`You don’t have ${P.list.find(s => s.id === t.service)?.name || say('that service')}`; P.until = 0; P.link.send({ t: 'cannot', why: 'service' }); return changed(); }
    // Without knowing the episode, pressing Play could start another one.
    tellIt('open', { key: t.key, title: t.title, service: t.service, episode: t.episode, play: t.key[1] === 'm' || !!t.episode }); mood('wait'); changed();
  }

  /* ---- once a second: what plays here ---- */
  /* Friends hear at once that something else is coming, before it is certain what. Until then nobody is moved about by the new film's clock. */
  function ahead(title) { title = clean(title, 200); if (P.coming === title) return; P.coming = title; P.at = null; all({ t: 'soon', title }); changed(); }
  function tick({ player: p, service: s, item, page, place, sure, opening }) {
    const now = performance.now(); if (P.phase === 'host' && !p && opening && opening.key !== P.target?.key) { P.gone = 0; return ahead(opening.title); } if (P.phase === 'guest') { const t = P.target, f = page && fileAt(page.url); shield(!!t?.lock && (f === t.file || now < (P.until || 0))); }
    const real = p && (p.note || p.advert || p.begun || p.playing && !p.muted || p.duration > 90) && (s || page) ? p : null;
    if (P.phase === 'host') {
      const file = real && page && fileAt(page.url); // a file that was played before may be opened again from its tab
      if (file && file === P.target?.file) { P.gone = 0; if (p.duration > 0) { const rate = Math.ceil(P.target.size * 8 / p.duration / 1e5) / 10; if (rate !== P.rate) { P.rate = rate; changed(); } } return step(p, now, [...P.guests.values()].filter(g => g.has && g.files && g.state === 'wait').map(g => g.name)); }
      // One that was shared before and is opened again from its tab. Any other is offered first, as a page is.
      if (file && own.has(file) && P.shown?.has(file) && now - (P.opening || 0) > 10000) return tellFile(own.get(file));
      const mineHere = file && own.has(file) && !P.shown?.has(file) ? { file, url: page.url, title: own.get(file).title, own: true } : null;
      const web = mineHere || real && page && !file && address(page.url) ? { url: address(page.url).href, title: clean(page.title, 200), site: address(page.url).host } : null, offer = web && !samePage(web.url, P.target?.url) ? web : null;
      if (P.share?.url !== offer?.url) { P.share = offer; changed(); }
      if (web && !offer) { P.gone = 0; step(p, now, [...P.guests.values()].filter(g => g.has && g.state === 'wait').map(g => g.name)); }
      else if (real && item) {
        P.gone = 0; const tv = item.kind === 'tv', ep = p.episode; if (P.title !== item.key + place) { P.title = item.key + place; P.since = now; }
        // Which episode it is takes a moment to find out. After a while the show alone is better than nothing.
        const same = P.target?.key === item.key && P.target.service === s, here = same && place === P.place, certain = sure !== false && (!tv || !!ep), late = now - P.since > 15000;
        const named = here ? !tv || !ep || P.target.episode === ep.id : same && certain && (!tv || P.target.episode === ep.id);
        if (named) { P.place = place; if (P.coming != null) { P.coming = null; changed(); } }
        else if (!certain && !late) return ahead(sure === false ? '' : item.title);
        else {
          P.place = place; P.coming = null;
          P.target = { key: item.key, title: item.title, service: s, episode: ep?.id || null, called: ep ? say`Season ${ep.season}, episode ${ep.number}` : '' }; P.lead = partySync.leader(); P.at = null; P.named = now; all({ t: 'title', ...P.target }); dropped(item.key, 0); changed();
        }
        if (P.target?.key !== item.key) return;
        step(p, now, [...P.guests.values()].filter(g => g.has?.includes(P.target.service) && g.state === 'wait').map(g => g.name));
      } else if ((P.gone = (P.gone || 0) + 1) === 6 && (P.target || P.coming != null)) { P.target = P.at = P.title = P.coming = null; P.waits = []; all({ t: 'idle' }); changed(); }
    } else if (P.phase === 'guest' && P.link) {
      const t = P.target; if (!t) return mood('away');
      const here = t.file ? real && p.onScreen && page && fileAt(page.url) === t.file : t.url ? real && p.onScreen && page && samePage(page.url, t.url) : real && p.onScreen && s === t.service && (item ? item.key === t.key : now - (P.openedAt || 0) > 8000) && !(t.episode && p.episode && p.episode.id !== t.episode);
      if (here) P.until = 0; const r = P.follow.step(here ? p : null, P.at, now, P.may);
      if (r.command) send('player', { command: r.command[0], value: r.command[1] }); if (r.asks) P.link.send({ t: 'ask', ...r.asks });
      mood(r.state === 'away' && now < (P.until || 0) ? 'wait' : r.state);
    }
  }
  function step(p, now, slow) {
    const r = P.lead.step(p, now, slow, settings.togetherWait), waits = P.lead.holding ? slow : []; if (String(waits) !== String(P.waits || [])) { P.waits = waits; changed(); }
    if (r.command) send('player', { command: r.command[0], value: r.command[1] });
    if (r.say) { P.at = r.say; all({ t: 'at', playing: r.say.playing, pos: r.say.pos, advert: r.say.advert, waits }); }
  }
  function share() { if (P.phase !== 'host' || !P.share) return; if (P.share.own) { playing = P.share.file; P.share = null; return tellFile(own.get(playing)); } P.target = P.share; P.share = P.title = P.coming = null; P.lead = partySync.leader(); P.at = null; all({ t: 'title', ...P.target }); changed(); tellIt('now'); }
  function agree() { if (P.phase !== 'guest' || !P.agree) return; (P.sites ||= []).push(P.agree.site); openTarget(); }
  function mood(m) { if (P.mood === m) return; P.mood = m; P.link?.send({ t: 'state', state: m }); changed(); }

  /* ---- leaving never touches what plays ---- */
  function off(note = '') {
    turn++; const was = P; P = { phase: 'off', note }; for (const x of extras.values()) { x.ids = []; x.on.changed?.(); } delete sessionStorage.party; was.room?.close(); was.link?.close(); for (const g of was.guests?.values() || []) g.link.close(); was.invite?.close?.();
    reading.clear(); coming.clear(); shield(false); sweep(); tellIt('fileover'); tellIt('watch', { on: false }); if (narrowed !== 'null') { narrowed = 'null'; tellIt('only', { ids: null }); } changed(); if (note && state.panel !== ID) { toast(note); tellIt('over', { who: '', text: note }); }
  }
  function leave() { if (P.role === 'host') for (const g of P.guests?.values() || []) g.link.send({ t: 'bye' }); off(); }
  function speak(m) { if (!inside()) return; const l = words(m); if (!l) return; if (P.role === 'host') pass({ who: P.me, ...l }); else { P.link?.send({ t: 'say', ...m }); line({ who: P.me, ...l, mine: true }); } }
  const ready = () => !!settings.togetherNoted && !!settings.togetherName;

  /* Without relays: a code for one friend, and the one they send back. */
  async function inviteText() {
    await loaded; if (P.phase !== 'host') return; P.invite?.close?.(); const party = P, busy = P.invite = { busy: true }; changed();
    const i = await partyLink.invite(arrive, P.password); if (P !== party || P.invite !== busy) return i.close(); P.invite = i; changed();
  }
  async function accept(text) {
    const i = P.invite; if (P.phase !== 'host' || !i?.accept) return;
    try { await i.accept(text); } catch (e) { i.note = e.message === 'other' ? say('That answer belongs to another code.') : say('That is not an answer to this code.'); return changed(); }
    const now = P.invite = { joining: true, close: i.close }; changed(); // gone once they arrive
    setTimeout(() => { if (P.invite !== now) return; i.close(); P.invite = { note: say('The two PCs could not connect. Make a new code.') }; changed(); }, 30000);
  }
  async function joinText(text, password) {
    if (on() || !ready()) return; await loaded; const t = ++turn; P = fresh({ phase: 'connecting', role: 'guest', me: settings.togetherName, direct: true }); changed();
    try { const r = await partyLink.answer(text, password); if (t !== turn) return r.close(); P.reply = r.text; P.invite = r; changed(); const { connection, on } = await r.opened; if (t !== turn) return connection.close(); P.reply = null; P.invite = null; enter(connection, on); }
    catch (e) { if (t !== turn) return; const m = e.message; if (m === 'password' || m === 'wrong') return askPassword(text, m === 'wrong'); off(m === 'text' ? say('That code is not complete. Copy all of it and try again.') : m === 'answer' ? say('That is an answer. The host pastes it under their own code.') : say('The two PCs could not connect. Ask for a new code.')); }
  }

  /* ---- what the phone and the panel are told ---- */
  let gifs = null, gifTurn = 0;
  const seen = () => ({ phase: P.phase, role: P.role, note: P.note, code: P.role === 'host' ? P.code : null, direct: P.phase === 'off' ? !!settings.togetherDirect : !!P.direct, locked: P.role === 'host' && !!P.password, reply: P.reply || null, invite: P.role === 'host' && P.invite ? { busy: !!P.invite.busy, joining: !!P.invite.joining, text: P.invite.text, note: P.invite.note } : null, name: settings.togetherName, noted: settings.togetherNoted, tab: settings.togetherTab, me: P.me, host: P.host, people: P.people || [],
    list: P.phase === 'confirm' ? P.list.map(s => ({ ...s, on: !!P.ticks[s.id], can: has(s) })) : [], both: P.both || [], bothNames: (P.list || []).filter(s => P.both.includes(s.id)).map(s => s.name), narrow: !!P.narrow,
    missing: Object.entries(P.missing || {}).map(([id, m]) => ({ name: P.guests?.get(+id)?.name, services: m })), coming: P.coming ?? null, now: P.target && { title: P.target.title, called: P.target.called, service: P.target.site || P.list.find(s => s.id === P.target.service)?.name }, share: P.share && { site: P.share.site, title: P.share.title, own: !!P.share.own }, agree: P.agree && { site: P.agree.site, title: P.agree.title },
    rate: P.target?.file && P.role === 'host' ? P.rate || 0 : 0, mood: P.mood, wrong: P.wrong, advert: !!P.at?.advert, waits: (P.role === 'host' ? P.waits : P.at?.waits) || [], lines: P.lines?.slice(-80) || [], next: (P.next || []).map(x => ({ key: x.key, title: x.title, year: x.year, poster: x.poster, by: x.by, votes: x.votes.length, mine: x.votes.includes(P.role === 'host' ? 0 : P.id), own: P.role === 'host' || x.from === P.id })), pill: pill(), cheers: CHEERS, gifs: !!settings.togetherGiphy });
  let soon, titled = false; function changed() { if (soon) return; soon = setTimeout(() => { soon = 0; if (!settings) return; tellIt('state', { party: seen() }); drawRail(); drawModulePanels(); if (inside() !== titled) { titled = inside(); drawCard(); } }, 30); }
  const acts = { start: m => start({ direct: m?.direct, password: m?.password }), join: m => enterCode(m.code, m.password), password: m => password(m.password), invite: () => inviteText(), accept: m => accept(m.text), leave, say: m => speak({ text: m.text }), cheer: m => speak({ cheer: m.cheer }), gif: m => speak({ gif: m.gif }), again: () => openTarget(), share, agree, suggest: m => suggest(m.item), vote: m => vote(m.key), drop: m => drop(m.key), begin: m => begin(m.key), narrow: m => { P.narrow = !!m.on; narrow(); },
    tick: m => { if (P.phase === 'confirm' && m.id in P.ticks) { P.ticks[m.id] = !!m.on; changed(); } }, confirm: () => P.phase === 'confirm' && confirm(),
    name: m => { const name = clean(m.name, 24); if (name) send('settings', { change: { togetherName: name } }); }, noted: () => send('settings', { change: { togetherNoted: true } }) };

  /* The one line that says how it is going: what needs an answer first, then who is waited for, then who is here. */
  function pill() {
    if (!on() || P.phase === 'opening') return null; const people = (P.people || []).map(p => p.name), waits = (P.role === 'host' ? P.waits : P.at?.waits) || [], n = people.length;
    const wait = P.phase === 'confirm' ? say('Which services do you have?') : P.phase === 'password' ? say('Password needed') : P.phase === 'lost' ? say('Reconnecting…') : !inside() ? say('Connecting…') : P.agree ? say`${P.host} shares a video` : waits.length ? say`Waiting for ${waits.join(', ')}` : '';
    const together = (P.people || []).filter(p => p.host || p.state === 'ok').length;
    return { people: people.length ? people : [P.me || '?'], news: P.unread > 0, wait: !!wait, text: wait || (n < 2 ? say('Nobody else here yet') : P.at?.playing ? many(together, '{0} watching', '{0} watching') : P.target ? say`Paused, ${n} here` : many(n, '{0} person here', '{0} people here')) };
  }

  /* ---- the panel ---- */
  const NOTE = () => h('div', { class: 'tw-note' }, h('p', {}, h('b', {}, say('Watch together')), ' ', say('Your PCs connect to each other, so the people you invite can see your internet address. Public relays run by volunteers help you find each other. They see your address too, but not your chat or what you watch. A party with Foyer codes uses no relay. Either way a server of Cloudflare’s tells your PC its own address.')),
    h('p', {}, h('b', {}, 'Teleparty'), ' ', say('A separate company runs this. It logs your internet address and uses Google Analytics. It says it doesn’t store your chat. Its own privacy policy applies.')));
  const copy = (text, said) => navigator.clipboard.writeText(text).then(() => toast(said), () => toast(say('Copying did not work. Select the text instead.')));
  // The code comes last, as a message pasted into one line has nothing else to show where it ends.
  const invitation = code => [say('Watch with me in Foyer, which is free: https://github.com/sebasouthwell/foyer'), P.password && say('You also need the password, which I send separately.'), say`Open Watch together and paste this under Join a friend: ${code}`].filter(Boolean).join(' ');
  const moodText = p => p.host ? say('Host') : p.state === 'wait' ? say('Loading or in adverts') : p.state === 'away' ? say('Not at the film') : say('In step');
  const field = (o, go, label) => h('form', { class: 'tw-form', onsubmit: e => { e.preventDefault(); const i = e.target.querySelector('input'), v = i.value.trim(); if (v && go(v) !== false) i.value = ''; } }, h('input', { class: 'field wide', type: 'text', autocomplete: 'off', spellcheck: false, ...o }), h('button', { class: 'btn' + (o.main === false ? '' : ' main') }, label));
  let keys = [], parts = null, gifOpen = false, view = 'chat';
  const TABS = () => [['chat', say('Chat')], ['next', say('Up next')], ['people', say('People')]];
  const look = v => { view = v; changed(); };
  /* Each part is drawn again only when what it shows is different, so that what is being typed stays. */
  function part(n, key, make) { key = JSON.stringify(key); if (keys[n] === key) return; keys[n] = key; const k = [make()].flat(3).filter(Boolean); parts[n].replaceChildren(...k); parts[n].hidden = !k.length; }
  function draw(box, open) {
    if (!open) { keys = []; parts = null; box.replaceChildren(); return; }
    if (!parts) { parts = ['tw-top', 'tw-log', 'tw-say', 'tw-tabs', 'tw-top tw-more'].map(c => h('div', { class: c })); parts[1].setAttribute('role', 'log'); parts[1].setAttribute('aria-live', 'polite');
      box.replaceChildren(h('header', {}, h('h2', {}, say('Watch together')), h('button', { 'aria-label': say('Close'), title: say('Close'), onclick: () => send('panel', { id: ID }) }, icon('i-close'))), parts[0], parts[3], parts[4], parts[1], parts[2]); }
    const chat = inside() && view === 'chat'; if (P.unread && chat) { P.unread = 0; changed(); }
    const s = seen(); part(0, [{ ...s, lines: 0, next: 0, pill: 0 }, P.relays, P.rooms, meta.extras], () => top(s));
    part(3, [inside(), view, s.next.length, s.people.length, P.unread], () => !inside() ? null : h('div', { role: 'tablist' }, TABS().map(([k, name]) => h('button', { role: 'tab', 'aria-selected': String(view === k), onclick: () => look(k) }, name, k === 'next' && s.next.length > 0 && h('small', {}, s.next.length), k === 'people' && h('small', {}, s.people.length), k === 'chat' && P.unread > 0 && h('small', { class: 'new' }, P.unread)))));
    part(4, [inside(), view, view === 'next' ? s.next : [{ ...s, lines: 0, next: 0, pill: 0 }, P.relays, P.rooms, meta.extras]], () => !inside() || view === 'chat' ? null : view === 'next' ? nextList(s) : peopleList(s));
    const log = parts[1], low = log.scrollHeight - log.scrollTop - log.clientHeight < 80;
    part(1, [chat, s.lines, [...shownGifs]], () => !chat ? null : s.lines.length ? s.lines.map((l, i) => said(l, s.lines[i - 1])) : h('p', { class: 'small' }, say('Say hello. Messages stay between your PCs and are gone when the party ends.'))); if (low) log.scrollTop = log.scrollHeight;
    part(2, [chat, s.gifs, gifOpen, gifs], () => !chat ? null : [gifOpen && gifBox(), h('div', { class: 'tw-cheers' }, CHEERS.map(e => h('button', { 'aria-label': say`Send ${e}`, onclick: () => speak({ cheer: e }) }, e)), s.gifs && h('button', { class: 'gif', 'aria-pressed': String(gifOpen), onclick: () => { gifOpen = !gifOpen; if (gifOpen && !gifs) askGifs(''); changed(); } }, 'GIF')),
      field({ maxLength: 500, placeholder: say('Message'), 'aria-label': say('Message') }, v => speak({ text: v }), say('Send'))]);
  }
  const shownGifs = new Set();
  const said = (l, before) => h('div', { class: 'tw-line' + (l.quiet ? ' quiet' : '') + (l.mine ? ' mine' : '') + (l.cheer ? ' cheer' : '') }, !l.quiet && (before?.who !== l.who || before?.quiet) && h('b', {}, l.who),
    l.gif ? (l.mine || settings.togetherGiphy || shownGifs.has(l.n) ? h('img', { src: l.gif, alt: 'GIF', loading: 'lazy' }) : h('button', { class: 'btn', title: say('GIPHY will see your internet address'), onclick: () => { shownGifs.add(l.n); changed(); } }, say('Show the GIF'))) : h('span', {}, l.text));
  function askGifs(q) { gifs = { busy: true }; gifTurn++; tellIt('gifs', { q, request: gifTurn }); changed(); }
  const gifBox = () => h('div', { class: 'tw-gifs' }, field({ placeholder: say('Search GIPHY'), 'aria-label': say('Search GIPHY'), main: false }, v => { askGifs(v); return false; }, say('Search')),
    gifs?.error ? h('p', { class: 'small' }, gifs.error) : gifs?.busy ? h('p', { class: 'small' }, say('Looking…')) : h('div', { class: 'grid' }, (gifs?.items || []).map(g => h('button', { 'aria-label': g.title || 'GIF', onclick: () => { speak({ gif: g.url }); gifOpen = false; changed(); } }, h('img', { src: g.small, alt: '', loading: 'lazy' })))), h('p', { class: 'small' }, 'Powered by GIPHY'));
  const leaveButton = () => h('button', { class: 'btn', onclick: leave }, say(P.role === 'host' ? 'End the party' : 'Leave'));
  function top(s) {
    if (!s.noted) return [h('p', {}, say('Watch the same film with friends who also have Foyer. Everyone uses their own account.')), h('h3', {}, say('Before the first time')), NOTE(), h('button', { class: 'btn main', onclick: acts.noted }, say('OK, go on'))];
    if (!s.name) return [h('p', {}, say('What should your friends see you as?')), field({ maxLength: 24, placeholder: say('Your name'), 'aria-label': say('Your name') }, v => acts.name({ name: v }), say('Save'))];
    const note = s.note && h('p', { class: 'tw-told', role: 'status' }, s.note);
    if (s.phase === 'off') return [note, h('p', {}, say('Start a party and send a friend the code. What you open then opens for them too, on their own account.')), startBox(),
      h('h3', {}, say('Join a friend')), h('p', { class: 'small' }, say('Paste or type the code they sent you, short or long.')), field({ maxLength: 6000, placeholder: 'ABCD-EFGH-JKMN', 'aria-label': say('Party code'), main: false }, v => { enterCode(v); return false; }, say('Join')),
      h('p', { class: 'small' }, say`Your friends see you as ${s.name}.`, ' ', h('button', { class: 'link', onclick: () => openSettings('playing') }, say('Change'))),
      h('h3', {}, say('Your own videos')), h('p', { class: 'small' }, say('From this PC, or from your phone with the phone remote.')), pickButton(say('Play a video from this PC'))];
    if (s.phase === 'opening') return h('p', {}, say('Getting ready…'));
    if (s.phase === 'password') return [note, h('p', {}, say('This party has a password. Ask the host for it.')), field({ type: 'password', maxLength: 100, placeholder: say('Password'), 'aria-label': say('Password') }, v => password(v), say('Join')), leaveButton()];
    if (P.reply) return [h('p', {}, say('Send this code back to your friend. The party opens once they paste it.')), h('textarea', { class: 'field tw-long', readOnly: true, rows: 6, 'aria-label': say('Answer') }, P.reply), h('div', { class: 'go' }, h('button', { class: 'btn main', onclick: () => copy(P.reply, say('Copied the answer')) }, say('Copy')), leaveButton())];
    if (['looking', 'connecting', 'lost'].includes(s.phase)) return [h('p', { role: 'status' }, s.phase === 'looking' ? say('Looking for the party…') : s.phase === 'lost' ? say('The connection dropped. Trying again. What you are watching carries on.') : say('Connecting…')), leaveButton()];
    if (s.phase === 'confirm') return [h('p', {}, say`${s.host} shares these services. Which do you have too?`), s.list.map(x => h('label', { class: 'line' }, h('span', { class: 'what' }, x.name, !x.can && h('small', {}, say('Not in your Foyer'))), h('input', { type: 'checkbox', class: 'switch', checked: x.on, disabled: !x.can, onchange: e => acts.tick({ id: x.id, on: e.target.checked }) }))),
      h('p', { class: 'small' }, say('The host only learns your answers to this list. Your other services are not mentioned.')), h('div', { class: 'go' }, h('button', { class: 'btn main', onclick: confirm }, say('Confirm')), leaveButton())];
    return nowBox(s);
  }
  /* How friends get in is chosen for each party, and the choice is there again next time. */
  const draft = { password: '' };
  function startBox() {
    draft.direct ??= !!settings.togetherDirect; const way = (direct, name, note) => h('label', {}, h('input', { type: 'radio', name: 'tw-way', checked: draft.direct === direct, onchange: () => { draft.direct = direct; } }), h('span', {}, h('strong', {}, name), h('small', {}, note)));
    return h('form', { class: 'tw-start', onsubmit: e => { e.preventDefault(); const o = { ...draft }; draft.password = ''; start(o); } }, h('fieldset', {}, h('legend', {}, say('How friends join')), way(false, say('Short code'), say('12 letters and numbers, the same for everyone. Public relays help you find each other.')), way(true, say('Foyer code'), say('No relay at all. Each friend gets a longer code of their own and sends one back.'))),
      h('input', { class: 'field wide', type: 'text', maxLength: 100, autocomplete: 'off', spellcheck: false, placeholder: say('Password, if you want one'), 'aria-label': say('Password, if you want one'), value: draft.password, oninput: e => { draft.password = e.target.value; } }), h('button', { class: 'btn main' }, say('Start a party')));
  }
  const secretLine = () => P.password && h('p', { class: 'small' }, say('Friends also need the password:'), ' ', h('b', { class: 'tw-secret' }, P.password));
  function codeBox(s) {
    const i = s.invite, note = i?.note && h('p', { class: 'tw-told', role: 'status' }, i.note);
    if (i?.busy) return h('p', { class: 'small' }, say('Getting ready…')); if (i?.joining) return h('p', { role: 'status' }, say('Connecting…'));
    if (!i?.text) return [note, h('button', { class: 'btn', onclick: inviteText }, s.people.length > 1 ? say('Make a code for another friend') : say('Make a Foyer code'))];
    return h('ol', { class: 'tw-steps' }, h('li', {}, h('span', {}, say('Send this code to one friend.')), h('textarea', { class: 'field tw-long', readOnly: true, rows: 6, 'aria-label': say('Foyer code'), onfocus: e => e.target.select() }, i.text), h('button', { class: 'btn main', onclick: () => copy(invitation(i.text), say('Copied the invite')) }, say('Copy invite'))),
      h('li', {}, h('span', {}, say('Paste the code they send back.')), field({ 'aria-label': say('Their answer'), placeholder: say('Their answer'), main: false }, v => { accept(v); }, say('Connect')), note));
  }
  const inviteBox = s => s.direct ? [codeBox(s), secretLine()] : [h('div', { class: 'tw-invite' }, h('strong', {}, s.code), h('button', { class: 'btn main', onclick: () => copy(invitation(s.code), say('Copied the invite')) }, say('Copy invite'))), secretLine()];
  const cover = x => x.poster ? h('img', { src: x.poster, alt: '', loading: 'lazy' }) : h('span', { class: 'blank' });
  const pickButton = name => h('button', { class: 'btn', onclick: () => tellIt('pick') }, icon('i-plus'), name);
  const addButton = s => s.role === 'host' && [pickButton(say('Add a video from this PC')), h('p', { class: 'small' }, say('You look at it first. Then it plays from here for everyone, straight from your PC to theirs. They see its name. Videos on your phone can be added from the phone remote. Only share what you may.'))];
  const nextList = s => [suggestedList(s), addButton(s)], suggestedList = s => s.next.length ? [s.next.map(x => h('div', { class: 'tw-pick' }, cover(x), h('span', {}, h('strong', {}, x.title), h('small', {}, [x.year, say`from ${x.by}`].filter(Boolean).join(', ')),
      h('span', { class: 'go' }, h('button', { class: 'btn', 'aria-pressed': String(x.mine), 'aria-label': say`Vote for ${x.title}`, onclick: () => vote(x.key) }, '👍 ' + x.votes), s.role === 'host' && h('button', { class: 'btn main', onclick: () => begin(x.key) }, say(x.key[1] === 's' ? 'Episodes' : 'Play')),
        x.own && h('button', { class: 'btn', 'aria-label': say`Remove ${x.title}`, title: say('Remove'), onclick: () => drop(x.key) }, icon('i-close')))))), h('p', { class: 'small' }, s.role === 'host' ? say('You start one for everyone.') : say`${s.host} starts one for everyone.`)]
    : h('p', {}, say('Nothing suggested yet. Choose a film or show and press Suggest; everyone can vote here.'));
  function peopleList(s) {
    const down = P.relays && !P.relays.some(r => r.up);
    return [s.role === 'host' && [inviteBox(s),
      down && h('p', { class: 'small' }, say('No relay answers right now, so the code does not work yet. A Foyer code works without them.')),
      !s.direct && h('details', { open: !!(down || s.invite) }, h('summary', {}, say('Invite without relays')), codeBox(s))],
      h('ul', { class: 'tw-people' }, s.people.map(p => { const m = s.missing.find(x => x.name === p.name); return h('li', {}, h('i', { class: p.host ? 'ok' : p.state || 'away' }), h('span', {}, p.name, h('small', {}, moodText(p), m && h('br'), m && say`Doesn’t have ${m.services.join(', ')}`))); })),
      cinemaOffer(s), s.people.length > 1 && (s.bothNames.length ? h('label', { class: 'line' }, h('span', { class: 'what' }, say('Show only what everyone has'), h('small', {}, s.bothNames.join(', '))), h('input', { type: 'checkbox', class: 'switch', checked: s.narrow, onchange: e => acts.narrow({ on: e.target.checked }) })) : h('p', { class: 'small' }, say('You have no service in common, so everything stays listed.'))), leaveButton()];
  }
  /* Going to the cinema together is an extra that not everyone has. */
  const cinemaOffer = (s, now) => { const there = (P.rooms?.['virtual-cinema'] || []).map(id => s.people.find(p => p.id === id)?.name).filter(Boolean), offer = extraOffer('virtual-cinema'); return offer && (!now || there.length > 0) && [h('h3', {}, say('Virtual cinema')), h('p', { class: 'small' }, there.length ? say`${there.join(', ')} went in. Get it to walk around with them.` : say('Walk around a cinema together and watch on its screen.')), offer]; };
  const comingText = s => s.role === 'host' ? (s.coming ? say`Opening ${s.coming} for everyone…` : say('Finding out what you opened…')) : s.coming ? say`${s.host} is opening ${s.coming}…` : say`${s.host} is opening something else…`;
  const nowBox = s => [s.role === 'host' && s.people.length < 2 && view === 'chat' && inviteBox(s), h('div', { class: 'tw-now' }, s.coming != null ? h('span', { role: 'status' }, comingText(s)) : s.now ? [h('strong', {}, s.now.title), h('small', {}, [s.now.called, s.now.service].filter(Boolean).join(', '))] : h('span', {}, s.role === 'host' ? say('Open a film or an episode and it opens for everyone.') : say`Waiting for ${s.host} to open something.`),
        s.rate > 0 && s.people.length > 1 && h('p', { class: 'small' }, say`This needs ${(s.rate * (s.people.length - 1)).toLocaleString(locale, { maximumFractionDigits: 1 })} Mbit/s of upload from your PC`),
        s.waits.length > 0 && h('p', { class: 'small' }, say`Waiting for ${s.waits.join(', ')}`), s.advert && s.role === 'guest' && h('p', { class: 'small' }, say`${s.host} is in adverts`), s.wrong && h('p', { class: 'small' }, s.wrong),
        s.agree && [h('p', { class: 'small' }, say`${s.host} wants everyone to open a video on ${s.agree.site}. That site will see your internet address.`), h('button', { class: 'btn main', onclick: agree }, say('Open it'))],
        s.share && [h('p', { class: 'small' }, s.share.own ? say`You have ${s.share.title} open. Friends see it only if you share it.` : say`You have a video open on ${s.share.site}. Friends get its address only if you share it.`), h('button', { class: 'btn main', onclick: share }, say('Share with the party'))],
        s.role === 'guest' && s.now && !s.wrong && !s.agree && s.mood === 'away' && h('button', { class: 'btn main', onclick: openTarget }, say('Go to it'))), view === 'chat' && cinemaOffer(s, true)];

  let shared = '';
  addModule(ID, {
    receive(d) {
      if (d.tick) { if (d.now) tick(d.now); }
      else if (d.started && d.why) toast(say('None of your shared services has that in your country.'));
      else if (d.video) brought(d.video, d.then); else if (d.part) got(d.part); else if (d.need) { if (P.phase === 'guest' && P.target?.file === d.need.id) P.link?.send({ t: 'need', ...d.need }); }
      else if (d.act) acts[d.act.act]?.(d.act);
      else if (d.gifs) { if (d.request === gifTurn) { gifs = d.gifs; changed(); } }
      else if (d.opened && d.why && P.phase === 'guest' && P.target?.key === d.opened) { P.until = 0; P.link?.send({ t: 'cannot', why: d.why }); const at = P.list.find(s => s.id === P.target.service)?.name; P.wrong = d.why === 'service' ? say`You don’t have ${at}` : say`It isn’t on ${at} in your country`; changed(); }
    },
    pill, pressed: () => { view = 'chat'; send('panel', { id: ID }); },
    titleButtons: i => inside() && [h('button', { class: 'btn', onclick: () => suggest(i) }, icon('i-people'), say('Suggest'))],
    channel, people: () => (inside() && P.people) || [],
    state: () => P, acts, // for looking at from the console and tests
    panel: { icon: 'i-people', label: () => say('Watch together'), on: () => settings.togetherTab || on(), live: () => P.unread > 0 || P.phase === 'confirm' || !!P.agree, draw(box, open) {
      // The host's services changed: everyone is asked about new ones.
      const now = JSON.stringify([shareList().map(s => s.id), settings.togetherShare, settings.togetherTab, settings.togetherName, settings.togetherNoted, !!settings.togetherGiphy]);
      if (now !== shared) { shared = now; if (P.phase === 'host') { const l = shareList(); if (JSON.stringify(l) !== JSON.stringify(P.list)) { P.list = l; all({ t: 'services', services: l }); overlap(); } all({ t: 'may', share: settings.togetherShare }); } changed(); }
      draw(box, open);
    } },
    settings: change => { const sw = (k, name, note) => h('label', { class: 'line' }, h('span', { class: 'what' }, name, note && h('small', {}, note)), h('input', { type: 'checkbox', class: 'switch', checked: settings[k], onchange: e => change({ [k]: e.target.checked }) }));
      const text = (k, name, note, o = {}) => h('div', { class: 'line' }, h('span', { class: 'what' }, name, h('small', {}, note)), h('input', { class: 'field', type: 'text', value: settings[k], autocomplete: 'off', spellcheck: false, 'aria-label': name, ...o, onchange: e => change({ [k]: e.target.value.trim() }) }));
      return [[42, h('h2', {}, say('Watch together')), NOTE(), sw('togetherTab', say('Show Watch together in the side menu')), text('togetherName', say('Your name'), say('What friends see in a party'), { maxLength: 24 }),
        sw('togetherShare', say('Everyone may pause and skip'), say('In parties you start. Off: only you can.')), sw('togetherWait', say('Wait for people who are loading or in adverts'), say('In parties you start')), sw('togetherFloat', say('Show messages over the video')),
        sw('togetherProtect', say('Protect videos from your PC'), say('Friends get no way to save them, and their Foyer stays out of screenshots and recordings. This makes copying hard, not impossible.')),
        text('togetherGiphy', say('GIPHY key'), say('For searching GIFs. Free from developers.giphy.com. GIPHY then sees your internet address and what you search for.'), { type: 'password' }),
        text('togetherRelays', say('Relays'), say('Empty uses nos.lol, with two spares. Otherwise addresses that start with wss://, with spaces between them.'))]]; },
  });
  // Foyer's screens load again when the language changes. The party goes on.
  const before = sessionStorage.party && JSON.parse(sessionStorage.party); delete sessionStorage.party;
  if (before) { const go = () => { if (!settings || !status(ID).services) return setTimeout(go, 200); before.role === 'host' ? start(before) : join(before.code, 0, before.password); }; go(); }
})();
