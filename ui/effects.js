'use strict';
/* A skin's effects, on one see-through canvas above the screen. Nothing here can be pressed or read by anything else.
   They stop while something covers Foyer's own screens or the page is hidden, and stand still for people who ask for less motion. */
const effects = (() => {
  const still = matchMedia('(prefers-reduced-motion: reduce)'), phone = location.protocol !== 'https:', SCALE = phone ? .45 : .6, FPS = phone ? 20 : 30; // a phone has less to spare, and a battery
  let canvas, c, W = 0, H = 0, list = [], running = false, paused = false, last = 0, accent = '#ffffff', sparks = [], glitchAt = 0, moved = -1e9;
  const rand = (a, b) => a + Math.random() * (b - a), rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)).join(',');
  const puffs = new Map();
  function puff(col) { // one soft cloud, drawn once for each colour
    if (puffs.has(col)) return puffs.get(col);
    const p = document.createElement('canvas'); p.width = p.height = 256; const x = p.getContext('2d');
    for (let i = 0; i < 26; i++) {
      const a = rand(0, 6.28), d = rand(0, 62), r = rand(26, 66), px = 128 + Math.cos(a) * d, py = 128 + Math.sin(a) * d * .7, g = x.createRadialGradient(px, py, 0, px, py, r);
      g.addColorStop(0, `rgba(${rgb(col)},.42)`); g.addColorStop(1, `rgba(${rgb(col)},0)`); x.fillStyle = g; x.fillRect(0, 0, 256, 256);
    }
    if (puffs.size > 12) puffs.clear(); puffs.set(col, p); return p;
  }
  const glow = (x, y, r, col, a) => { const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(${rgb(col)},${a})`); g.addColorStop(1, `rgba(${rgb(col)},0)`); c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); };
  const many = (n, make) => Array.from({ length: Math.round(n) }, make);

  /* Each effect: make() what it is built of, then draw it. t is seconds, k its speed from .4 to 1.6. */
  const KINDS = {
    mist: {
      make: e => many(5 + e.amount * 9, (_, i) => ({ x: Math.random(), y: i % 3 ? rand(.72, 1.05) : rand(0, .9), s: rand(.7, 1.5), v: rand(.004, .014) * (i % 2 ? 1 : -1), p: rand(0, 6) })),
      draw(e, t, k) {
        const p = puff(e.colour);
        for (const m of e.of) {
          const w = Math.max(W, H) * .62 * m.s, span = 1 + w / W * 2, x = (((m.x + t * m.v * k) % span + span) % span) * W - w, y = m.y * H - w * .28 + Math.sin(t * .2 + m.p) * 12;
          c.globalAlpha = (.19 + .08 * Math.sin(t * .3 + m.p)) * (.35 + e.amount * .8); c.drawImage(p, x, y, w, w * .6);
        }
        c.globalAlpha = 1;
      } },
    embers: { make: e => many(12 + e.amount * 50, () => ({ x: Math.random(), y: Math.random(), s: rand(.5, 1.7), v: rand(.02, .07), p: rand(0, 6) })),
      draw(e, t, k) { for (const m of e.of) { const y = 1 - ((m.y + t * m.v * k) % 1), a = Math.sin(y * 3.1) * (.5 + .5 * Math.sin(t * 5 * m.v * 20 + m.p)); if (a > .05) glow((m.x + Math.sin(t * .6 + m.p) * .02) * W, y * H, 3.2 * m.s, e.colour, a); } } },
    dust: { make: e => many(10 + e.amount * 60, () => ({ x: Math.random(), y: Math.random(), s: rand(.4, 1.2), v: rand(.003, .012), p: rand(0, 6) })),
      draw(e, t, k) { for (const m of e.of) glow(((m.x + t * m.v * k) % 1) * W, ((m.y + Math.sin(t * .2 + m.p) * .03 + 1) % 1) * H, 2.4 * m.s, e.colour, .18 + .22 * Math.sin(t * .7 + m.p) ** 2); } },
    rain: { make: e => many(20 + e.amount * 110, () => ({ x: Math.random() * 1.2, y: Math.random(), l: rand(8, 22), v: rand(.7, 1.3) })),
      draw(e, t, k) { c.strokeStyle = `rgba(${rgb(e.colour)},.26)`; c.lineWidth = .8; c.beginPath(); for (const m of e.of) { const y = (m.y + t * m.v * k) % 1.1, x = m.x - y * .12; c.moveTo(x * W, y * H); c.lineTo(x * W + m.l * .12, y * H - m.l); } c.stroke(); } },
    snow: { make: e => many(16 + e.amount * 80, () => ({ x: Math.random(), y: Math.random(), s: rand(.8, 2.2), v: rand(.02, .06), p: rand(0, 6) })),
      draw(e, t, k) { c.fillStyle = `rgba(${rgb(e.colour)},.5)`; for (const m of e.of) { c.beginPath(); c.arc((m.x + Math.sin(t * .4 + m.p) * .02) * W, ((m.y + t * m.v * k) % 1.05) * H, m.s, 0, 6.3); c.fill(); } } },
    /* A bolt with a soft glow, never closer together than five seconds, and never a flash of the whole screen. */
    lightning: { make: () => ({ next: 0, bolt: null }),
      draw(e, t, k) {
        const s = e.of; if (!s.next) s.next = t + rand(2, 6);
        if (t > s.next) {
          let x = rand(.1, .9) * W, y = 0; const line = [[x, y]]; const end = rand(.3, .6) * H;
          while (y < end) { x += rand(-16, 16); y += rand(8, 22); line.push([x, y]); }
          s.bolt = { line, at: t }; s.next = t + rand(5, 12) / (.4 + e.amount) / k + 5;
        }
        if (!s.bolt) return; const a = 1 - (t - s.bolt.at) / .55; if (a <= 0) { s.bolt = null; return; }
        for (const [w, o] of [[9, .1], [3.5, .25], [1.1, .8]]) { c.strokeStyle = `rgba(${rgb(e.colour)},${a * a * o})`; c.lineWidth = w; c.beginPath(); s.bolt.line.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.stroke(); }
      } },
    /* Turning circles of made-up signs, that draw themselves and fade. */
    sigils: { make: e => many(1 + e.amount * 3, (_, i) => fresh(i * 4)),
      draw(e, t, k) {
        for (const m of e.of) {
          m.at ||= t + m.wait; const g = (t - m.at) * k / m.life; if (g < 0) continue; if (g > 1) { Object.assign(m, fresh(rand(0, 4)), { at: 0 }); continue; }
          const a = Math.sin(g * Math.PI) * .42, r = m.r * Math.min(W, H), turn = t * .16 * m.d, grow = Math.min(1, g * 3.2);
          c.save(); c.translate(m.x * W, m.y * H); c.rotate(turn); c.strokeStyle = `rgba(${rgb(e.colour)},${a})`; c.lineWidth = 1.1;
          for (const q of [1, .82, .4]) { c.beginPath(); c.arc(0, 0, r * q, 0, 6.29 * grow); c.stroke(); }
          for (const n of [0, 1]) { c.beginPath(); for (let i = 0; i <= m.n; i++) { const z = (i * 2 + n) / m.n * 6.283 * grow; c[i ? 'lineTo' : 'moveTo'](Math.cos(z) * r * .82, Math.sin(z) * r * .82); } c.stroke(); }
          for (let i = 0; i < m.signs.length * grow; i++) { c.save(); c.rotate(i / m.signs.length * 6.283); c.translate(0, -r * .91); c.beginPath(); m.signs[i].forEach(([x, y], j) => c[j ? 'lineTo' : 'moveTo'](x * r * .055, y * r * .055)); c.stroke(); c.restore(); }
          c.restore();
        }
      } },
    /* Glass that breaks when it starts, and once in a while somewhere else. The cracks stay, with light moving over the pieces. */
    shatter: { make: () => ({ hit: 0 }),
      draw(e, t, k, once) {
        const s = e.of;
        if (!s.hit || t > s.next) {
          const n = 13, x = rand(.56, .88) * W, y = rand(.14, .36) * H, far = Math.hypot(W, H) * (.34 + e.amount * .3), rings = [.05, .13, .25, .43, .7, 1];
          const turn = Array.from({ length: n }, (_, i) => (i + rand(-.34, .34)) / n * 6.283);
          Object.assign(s, { x, y, n, hit: t, next: t + rand(18, 30) / k, at: rings.map(r => turn.map(a => { const d = far * r * rand(.78, 1.2), b = a + rand(-.09, .09); return [x + Math.cos(b) * d, y + Math.sin(b) * d]; })),
            tone: rings.map(() => turn.map(() => rand(0, 6.283))), whole: rings.map(() => turn.map(() => Math.random() < .72)) });
        }
        const grown = once ? 1 : Math.min(1, (t - s.hit) / .28), old = once ? .7 : Math.min(1, (s.next - t) / 2) * (.55 + .45 * Math.exp(-(t - s.hit) * .7)), col = rgb(e.colour);
        s.at.forEach((ring, r) => {
          if (r / s.at.length > grown) return;
          for (let i = 0; i < s.n; i++) {
            const j = (i + 1) % s.n, a = ring[i], b = ring[j], p = r ? s.at[r - 1][i] : [s.x, s.y], q = r ? s.at[r - 1][j] : [s.x, s.y], lit = Math.max(0, Math.sin(t * .5 + s.tone[r][i])) ** 6;
            c.beginPath(); c.moveTo(...p); c.lineTo(...a); c.lineTo(...b); c.lineTo(...q); c.closePath(); c.fillStyle = `rgba(${col},${(.018 + lit * .1) * old})`; c.fill();
            c.lineWidth = r < 2 ? 1.3 : .8; c.strokeStyle = `rgba(255,255,255,${(.62 - r * .07) * old})`; c.beginPath(); c.moveTo(...p); c.lineTo(...a); if (s.whole[r][i]) c.lineTo(...b); c.stroke();
          }
        });
        if (!once && t - s.hit < .5) glow(s.x, s.y, 46, e.colour, .5 - (t - s.hit));
      } },
    /* A bad signal for a third of a second, now and then: torn lines here, the letters in skin.css. */
    glitch: { make: () => ({ next: 0, until: 0 }),
      draw(e, t, k) {
        const s = e.of; if (!s.next) s.next = t + rand(3, 7);
        if (t > s.next) { s.until = t + .34; s.next = t + rand(9, 24) / (.5 + e.amount) / k; document.documentElement.classList.add('glitching'); clearTimeout(glitchAt); glitchAt = setTimeout(calm, 360); }
        c.fillStyle = `rgba(${rgb(e.colour)},.035)`; c.fillRect(0, (t * 22 % (H + 60)) - 60, W, 44); // the slow band of an old set
        if (t < s.until) for (let i = 0; i < 6; i++) { const y = rand(0, H), w = rand(.15, .7) * W; c.fillStyle = `rgba(${i % 3 ? rgb(e.colour) : i % 2 ? '90,230,255' : '255,80,170'},${rand(.08, .24)})`; c.fillRect(rand(-.1, .8) * W, y, w, rand(1, 7)); }
      } },
  };
  const calm = () => document.documentElement.classList.remove('glitching');
  const fresh = wait => ({ x: Math.random() < .5 ? rand(.02, .22) : rand(.74, .98), y: rand(.12, .9), r: rand(.12, .26), d: Math.random() < .5 ? 1 : -1, n: [5, 7, 8][Math.floor(rand(0, 3))], wait, life: rand(9, 15), at: 0,
    signs: many(14, () => many(rand(3, 6), () => [rand(-1, 1), rand(-1, 1)])) });

  function size() { if (!canvas) return; W = canvas.width = Math.ceil(innerWidth * SCALE); H = canvas.height = Math.ceil((canvas.clientHeight || innerHeight) * SCALE); if (still.matches) frame(0, true); }
  function frame(ms, once) {
    if (!once) { if (!running) return; requestAnimationFrame(frame); if (ms - last < 1000 / FPS - 3 || ms - moved < 160) return; }
    last = ms; const t = ms / 1000 + 40;
    c.globalCompositeOperation = 'source-over'; c.clearRect(0, 0, W, H); c.globalCompositeOperation = 'lighter';
    for (const e of list) if (!once || ['mist', 'dust', 'shatter'].includes(e.kind)) KINDS[e.kind].draw(e, t, .4 + e.speed * 1.2, once);
    sparks = sparks.filter(s => (s.a -= .045) > 0);
    for (const s of sparks) { s.x += s.vx; s.y += s.vy; s.vy += .05; glow(s.x, s.y, 3.4, s.col, s.a); }
  }
  function go() {
    const on = list.length > 0 && !paused && !document.hidden;
    if (canvas) canvas.hidden = !on;
    document.documentElement.toggleAttribute('data-quiet', !on); // stops what turns in skin.css too
    if (!on || still.matches) { running = false; calm(); if (on) frame(0, true); return; }
    if (!running) { running = true; requestAnimationFrame(frame); }
  }
  addEventListener('resize', size); addEventListener('tall', size); document.addEventListener('visibilitychange', go); still.addEventListener('change', go);
  // On a phone they hold still while a list moves, so that all it has goes to the scrolling.
  if (phone) addEventListener('scroll', () => { moved = performance.now(); }, { capture: true, passive: true });
  // Magic answers a press.
  addEventListener('pointerdown', e => { if (running && list.some(x => x.kind === 'sigils' || x.kind === 'embers')) sparks.push(...many(14, () => ({ x: e.clientX * SCALE, y: e.clientY * SCALE, vx: rand(-2.2, 2.2), vy: rand(-2.6, 1), a: rand(.6, 1), col: accent }))); }, { passive: true });

  return {
    use(want, colour) {
      accent = colour;
      const had = new Map(list.map(e => [e.kind, e]));
      list = (want || []).filter(e => KINDS[e.kind]).map(e => { const x = { ...e, colour: e.colour || colour }, old = had.get(e.kind); x.of = old?.amount === x.amount ? old.of : KINDS[e.kind].make(x); return x; });
      if (!list.some(e => e.kind === 'glitch')) calm();
      if (list.length && !canvas) { canvas = document.createElement('canvas'); canvas.id = 'effects'; canvas.setAttribute('aria-hidden', 'true'); c = canvas.getContext('2d'); document.body.append(canvas); size(); }
      go();
    },
    pause(on) { if (paused !== on) { paused = on; go(); } },
    get running() { return running; }, get kinds() { return list.map(e => e.kind); },
  };
})();
