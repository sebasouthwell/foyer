'use strict';
/* How two Foyers find each other and connect. The invite code gives both a room name and a key. Offers and answers, locked with
   that key, go through public Nostr relays; once two PCs are connected (WebRTC) nothing more goes through a relay. The host
   goes on listening there for others who join. */
const partyLink = (() => {
  const RELAYS = ['wss://nos.lol', 'wss://relay.damus.io', 'wss://relay.primal.net']; // the first is the usual one, the others are spares
  const STUN = [{ urls: 'stun:stun.cloudflare.com:3478' }], KIND = 25050; // a short-lived kind, which relays do not store
  const utf = new TextEncoder(), hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
  const bytes = h => Uint8Array.from(h.match(/../g), x => parseInt(x, 16)), num = b => BigInt('0x' + hex(b)), b32 = n => bytes(n.toString(16).padStart(64, '0'));
  const sha = async (...parts) => { const all = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let at = 0; for (const p of parts) { all.set(p, at); at += p.length; } return new Uint8Array(await crypto.subtle.digest('SHA-256', all)); };
  const b64 = b => { let s = ''; for (const x of new Uint8Array(b)) s += String.fromCharCode(x); return btoa(s); }, un64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));

  /* Schnorr signatures as Nostr wants them (BIP 340). The key is made up for each party and guards nothing. */
  const P = 2n ** 256n - 2n ** 32n - 977n, N = 0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141n;
  const G = [0x79be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798n, 0x483ada7726a3c4655da4fbfc0e1108a8fd17b448a68554199c47d08ffb10d4b8n, 1n];
  const mod = (a, m = P) => { a %= m; return a < 0n ? a + m : a; };
  const pow = (b, e, m) => { let r = 1n; for (b = mod(b, m); e; e >>= 1n) { if (e & 1n) r = r * b % m; b = b * b % m; } return r; };
  const twice = ([x, y, z]) => { if (!z) return [0n, 1n, 0n]; const a = x * x % P, b = y * y % P, c = b * b % P, d = mod(2n * ((x + b) ** 2n - a - c)), e = 3n * a % P, X = mod(e * e - 2n * d); return [X, mod(e * (d - X) - 8n * c), 2n * y * z % P]; };
  const plus = (p, q) => {
    if (!p[2]) return q; if (!q[2]) return p;
    const a = p[2] * p[2] % P, b = q[2] * q[2] % P, u = p[0] * b % P, v = q[0] * a % P, s = p[1] * b * q[2] % P, t = q[1] * a * p[2] % P;
    if (u === v) return s === t ? twice(p) : [0n, 1n, 0n];
    const h = mod(v - u), r = mod(t - s), hh = h * h % P, hhh = h * hh % P, w = u * hh % P, X = mod(r * r - hhh - 2n * w); return [X, mod(r * (w - X) - s * hhh), h * p[2] * q[2] % P];
  };
  const times = k => { let r = [0n, 1n, 0n], q = G; for (; k; k >>= 1n) { if (k & 1n) r = plus(r, q); q = twice(q); } const z = pow(r[2], P - 2n, P), zz = z * z % P; return [r[0] * zz % P, r[1] * zz * z % P]; };
  const tagged = async (tag, ...parts) => { const t = await sha(utf.encode(tag)); return sha(t, t, ...parts); };
  async function sign(secret, hash, extra = crypto.getRandomValues(new Uint8Array(32))) {
    let d = num(secret); const p = times(d); if (p[1] & 1n) d = N - d;
    const mask = await tagged('BIP0340/aux', extra), t = b32(d ^ num(mask));
    let k = mod(num(await tagged('BIP0340/nonce', t, b32(p[0]), hash)), N); const r = times(k); if (r[1] & 1n) k = N - k;
    const e = mod(num(await tagged('BIP0340/challenge', b32(r[0]), b32(p[0]), hash)), N); return hex(b32(r[0])) + hex(b32(mod(k + e * d, N)));
  }

  /* 12 letters and digits, about 60 bits, with none that look alike. Stretched, so that guessing one takes long. */
  const LETTERS = '23456789ABCDEFGHJKMNPQRSTVWXYZ'.slice(0, 30);
  const newCode = () => { let s = ''; while (s.length < 12) { const [b] = crypto.getRandomValues(new Uint8Array(1)); if (b < 240) s += LETTERS[b % 30]; } return s.match(/.{4}/g).join('-'); };
  const tidy = c => { const s = String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); return s.length === 12 && [...s].every(x => LETTERS.includes(x)) ? s.match(/.{4}/g).join('-') : null; };
  async function open(code) {
    const base = await crypto.subtle.importKey('raw', utf.encode(tidy(code)), 'PBKDF2', false, ['deriveBits']);
    const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: utf.encode('foyer watch together 1'), iterations: 300000 }, base, 512));
    const key = await crypto.subtle.importKey('raw', bits.slice(32), 'AES-GCM', false, ['encrypt', 'decrypt']);
    return { room: hex(bits.slice(0, 32)),
      lock: async o => { const iv = crypto.getRandomValues(new Uint8Array(12)), c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, utf.encode(JSON.stringify(o)))); return b64(iv) + '.' + b64(c); },
      unlock: async s => { try { const [iv, c] = s.split('.').map(un64); return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, c))); } catch { return null; } } };
  }

  const wait = ms => new Promise(r => setTimeout(r, ms));
  /* One connection to one relay. It comes back by itself, more and more slowly, and never sends anything again on its own. */
  function relay(url, room, me, heard, changed) {
    let ws, over = false, tries = 0, timer; const self = { url, up: false, refused: '', send, close() { over = true; clearTimeout(timer); self.up = false; try { ws?.close(); } catch { } } };
    function connect() {
      if (over) return; try { ws = new WebSocket(url); } catch { return; }
      const since = Date.now(), slow = setTimeout(() => ws.close(), 10000);
      ws.onopen = () => { clearTimeout(slow); self.up = true; ws.send(JSON.stringify(['REQ', 'foyer', { kinds: [KIND], '#x': [room], since: Math.floor(Date.now() / 1000) - 45 }])); changed(); };
      ws.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch { return; }
        if (m[0] === 'EVENT' && typeof m[2]?.content === 'string' && m[2].content.length < 60000 && m[2].pubkey !== me.pub) heard(m[2].content, self);
        else if (m[0] === 'OK' && m[2] === false || m[0] === 'CLOSED') { self.refused = String(m[3] ?? m[2] ?? '').slice(0, 120); changed(); } };
      ws.onclose = () => { clearTimeout(slow); self.up = false; changed(); if (over) return; if (Date.now() - since > 60000) tries = 0; timer = setTimeout(connect, Math.min(300000, 4000 * 2 ** tries++) * (.7 + Math.random() * .6)); };
    }
    async function send(content) {
      if (!self.up || ws.readyState !== 1) return false;
      const at = Math.floor(Date.now() / 1000), tags = [['x', room]], id = await sha(utf.encode(JSON.stringify([0, me.pub, at, KIND, tags, content])));
      ws.send(JSON.stringify(['EVENT', { id: hex(id), pubkey: me.pub, created_at: at, kind: KIND, tags, content, sig: await sign(me.secret, id) }])); return true;
    }
    connect(); return self;
  }
  async function identity() { const secret = b32(mod(num(crypto.getRandomValues(new Uint8Array(32))), N - 1n) + 1n); return { secret, pub: hex(b32(times(num(secret))[0])) }; }
  const relaysFrom = text => { const own = String(text || '').split(/[\s,]+/).filter(u => /^wss:\/\/[^\s]+$|^ws:\/\/127\.0\.0\.1:\d+\/?$/.test(u)); return own.length ? own.slice(0, 5) : RELAYS; };

  const gathered = pc => Promise.race([wait(2500), new Promise(r => { const look = () => pc.iceGatheringState === 'complete' && r(); pc.addEventListener('icegatheringstatechange', look); look(); })]);
  const peer = () => new RTCPeerConnection({ iceServers: STUN });
  /* Both ends of a connection look the same from outside: send(object), close(), and what is heard goes to on.message and on.close. */
  function ends(pc, ch, on) {
    let over = false; const stop = () => { if (over) return; over = true; clearTimeout(lost); try { ch.close(); } catch { } pc.close(); on.close?.(); }; let lost;
    ch.onmessage = e => { if (typeof e.data !== 'string' || e.data.length > 20000) return; let m; try { m = JSON.parse(e.data); } catch { return; } if (m && typeof m === 'object') on.message?.(m); };
    ch.onclose = stop;
    // A second way for what is out of date a moment later, such as where someone stands: what gets lost is not sent again. An older Foyer does not open it and hears nothing of it.
    let quick = null; try { quick = pc.createDataChannel('quick', { negotiated: true, id: 100, ordered: false, maxRetransmits: 0 }); quick.onmessage = ch.onmessage; } catch { }
    pc.addEventListener('connectionstatechange', () => { clearTimeout(lost); if (pc.connectionState === 'failed') stop(); else if (pc.connectionState === 'disconnected') lost = setTimeout(stop, 12000); });
    return { send(o) { if (!over && ch.readyState === 'open' && ch.bufferedAmount < 1e6) ch.send(JSON.stringify(o)); }, quick(o) { if (!over && quick?.readyState === 'open' && quick.bufferedAmount < 1e5) quick.send(JSON.stringify(o)); }, close() { setTimeout(stop, 150); }, get open() { return !over && ch.readyState === 'open'; } };
  }

  /* host: goes on answering offers until closed. arrive(connection, on) is told of each one; full() says when there is no room. */
  async function host(code, { relays, arrive, full, changed }) {
    const room = await open(code), me = await identity(), seen = new Set();
    const heard = async (content, from) => {
      const m = await room.unlock(content); if (m?.v !== 1 || m.type !== 'offer' || typeof m.id !== 'string' || seen.has(m.id)) return;
      if (seen.size > 500) return; seen.add(m.id); // the same offer comes through more than one relay
      if (full()) { from.send(await room.lock({ v: 1, type: 'full', to: m.id })); return; }
      const pc = peer();
      try {
        pc.ondatachannel = ({ channel }) => { const on = {}, c = ends(pc, channel, on), go = () => arrive(c, on); channel.readyState === 'open' ? go() : channel.onopen = go; };
        await pc.setRemoteDescription({ type: 'offer', sdp: String(m.sdp) }); await pc.setLocalDescription(); await gathered(pc);
        await from.send(await room.lock({ v: 1, type: 'answer', to: m.id, sdp: pc.localDescription.sdp }));
        setTimeout(() => { if (pc.connectionState !== 'connected') pc.close(); }, 45000);
      } catch (e) { console.warn('together: an offer could not be answered', e.message); pc.close(); }
    };
    const all = relays.map(u => relay(u, room.room, me, heard, () => changed(all)));
    return { relays: all, close() { for (const r of all) r.close(); } };
  }
  /* guest: tries the usual relay first and the spares after a moment, and leaves them all once connected. */
  async function join(code, { relays, step, stopped }) {
    const room = await open(code), me = await identity(), id = hex(crypto.getRandomValues(new Uint8Array(12))), pc = peer(), ch = pc.createDataChannel('foyer'), on = {}, all = [];
    let answered = false, why = '', done; const c = ends(pc, ch, on), opened = new Promise((r, no) => { done = no; ch.onopen = r; });
    opened.catch(() => { });
    const leave = () => { for (const r of all) r.close(); };
    try {
      await pc.setLocalDescription(); await gathered(pc);
      const offer = await room.lock({ v: 1, type: 'offer', id, sdp: pc.localDescription.sdp });
      const heard = async content => {
        const m = await room.unlock(content); if (m?.v !== 1 || m.to !== id || answered) return;
        if (m.type === 'full') { why = 'full'; done(Error('full')); return; }
        if (m.type === 'answer') { answered = true; step('connecting'); try { await pc.setRemoteDescription({ type: 'answer', sdp: String(m.sdp) }); } catch (e) { done(e); } }
      };
      const sent = new Map(), tell = async () => { for (const r of all) if (r.up && !answered && (sent.get(r) || 0) < 2) { sent.set(r, (sent.get(r) || 0) + 1); await r.send(offer); } };
      const use = u => { const r = relay(u, room.room, me, heard, () => { if (r.up && !sent.has(r)) setTimeout(tell, 250); }); all.push(r); };
      step('looking'); use(relays[0]);
      const spares = setTimeout(() => { if (!answered) relays.slice(1).forEach(use); }, 4000), again = setTimeout(tell, 14000);
      const late = setTimeout(() => { why ||= answered ? 'blocked' : all.some(r => r.up) ? 'nobody' : 'relays'; done(Error(why)); }, 32000), look = setInterval(() => { if (stopped()) { why = 'stopped'; done(Error(why)); } }, 300);
      try { await opened; } finally { clearTimeout(spares); clearTimeout(again); clearTimeout(late); clearInterval(look); }
      leave(); return { connection: c, on };
    } catch (e) { leave(); c.close(); throw Object.assign(Error(why || 'nobody'), { why: why || 'nobody' }); }
  }
  /* Without relays: the offer and the answer as texts that people send each other. */
  const pack = o => 'foyer1.' + b64(utf.encode(JSON.stringify(o))), unpack = (s, type) => { try { const o = JSON.parse(new TextDecoder().decode(un64(String(s).match(/foyer1\.([\w+/=]+)/)[1]))); if (o.type === type && typeof o.sdp === 'string') return o; } catch { } throw Error('text'); };
  async function invite(arrive) {
    const pc = peer(), ch = pc.createDataChannel('foyer'), on = {}, c = ends(pc, ch, on); let used = false; ch.onopen = () => arrive(c, on);
    await pc.setLocalDescription(); await gathered(pc);
    return { text: pack({ type: 'offer', sdp: pc.localDescription.sdp }), accept: async t => { await pc.setRemoteDescription({ type: 'answer', sdp: unpack(t, 'answer').sdp }); used = true; }, close() { if (!used) c.close(); } };
  }
  async function answer(text) {
    const offer = unpack(text, 'offer'), pc = peer(), on = {}; let fail;
    const opened = new Promise((r, no) => { fail = no; pc.ondatachannel = ({ channel }) => { const c = ends(pc, channel, on), go = () => { clearTimeout(late); r({ connection: c, on }); }; channel.readyState === 'open' ? go() : channel.onopen = go; }; }); opened.catch(() => { });
    const late = setTimeout(() => { pc.close(); fail(Error('late')); }, 600000);
    try { await pc.setRemoteDescription({ type: 'offer', sdp: offer.sdp }); } catch { throw Error('text'); }
    await pc.setLocalDescription(); await gathered(pc);
    return { text: pack({ type: 'answer', sdp: pc.localDescription.sdp }), opened, close() { clearTimeout(late); pc.close(); } };
  }
  return { host, join, invite, answer, newCode, tidy, relaysFrom, RELAYS, test: { sign, times, b32, hex, bytes, num, open } };
})();
