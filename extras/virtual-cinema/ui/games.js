'use strict';
/* The games on the machines in the lobby: Snake, Bricks and Meteors. Each is a few rules and a flat drawing of SIZE, and knows nothing of
   the cinema around it. save() gives what is needed to show a game elsewhere, load(a) takes that, from outside, and says whether it makes
   sense, and glide(dt) moves things on a little until the next one comes. keys: { left, right, up, down, fire }, each true while it is held. press(k) is called once as a key goes down. */
const CinemaGames = (() => {
  const num = (v, lo, hi) => Number.isFinite(v) && v >= lo && v <= hi, whole = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi, tenth = n => Math.round(n * 10) / 10, rows = (a, most, size) => Array.isArray(a) && a.length <= most && a.every(q => Array.isArray(q) && q.length === size && q.every(n => num(n, -2000, 2000)));
  const SIZE = { w: 320, h: 240 }, W = SIZE.w, H = SIZE.h, NAMES = ['Snake', 'Bricks', 'Meteors'], within = (n, a, b) => Math.min(b, Math.max(a, n));

  function snake(rand) {
    const S = 16, X = W / S, Y = 13, TOP = 24, WAY = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] };
    const g = { score: 0, over: false, body: [[8, 6], [7, 6], [6, 6]], way: [1, 0], next: [], wait: 0, food: null };
    const put = () => { const free = []; for (let y = 0; y < Y; y++) for (let x = 0; x < X; x++) if (!g.body.some(b => b[0] === x && b[1] === y)) free.push([x, y]); g.food = free[Math.floor(rand() * free.length)] || null; if (!g.food) g.over = true; }; put();
    g.press = k => { const w = WAY[k], last = g.next.at(-1) || g.way; if (w && g.next.length < 3 && (w[0] !== -last[0] || w[1] !== -last[1]) && w !== last) g.next.push(w); };
    g.step = dt => { g.wait += dt; const beat = Math.max(.065, .15 - g.score * .003); while (g.wait > beat && !g.over) { g.wait -= beat; if (g.next.length) g.way = g.next.shift(); const [x, y] = g.body[0], n = [x + g.way[0], y + g.way[1]], eats = g.food[0] === n[0] && g.food[1] === n[1];
      if (n[0] < 0 || n[1] < 0 || n[0] >= X || n[1] >= Y || g.body.slice(0, eats ? undefined : -1).some(b => b[0] === n[0] && b[1] === n[1])) { g.over = true; break; } g.body.unshift(n); if (eats) { g.score++; put(); } else g.body.pop(); } };
    g.save = () => [g.body.map(([x, y]) => String.fromCharCode(48 + x, 48 + y)).join(''), g.food || [0, 0], g.way];
    g.load = a => { const [b, f, w] = a, spot = q => Array.isArray(q) && q.length === 2 && whole(q[0], 0, X - 1) && whole(q[1], 0, Y - 1); if (typeof b !== 'string' || b.length < 2 || b.length > X * Y * 2 || b.length % 2 || !spot(f) || !Array.isArray(w) || w.length !== 2 || !w.every(n => whole(n, -1, 1))) return false; const body = []; for (let i = 0; i < b.length; i += 2) body.push([b.charCodeAt(i) - 48, b.charCodeAt(i + 1) - 48]); if (!body.every(spot)) return false; g.body = body; g.food = f; g.way = w; return true; };
    g.glide = () => { };
    g.draw = c => { c.fillStyle = '#16301f'; c.fillRect(0, TOP, W, Y * S); c.fillStyle = '#1b3926'; for (let y = 0; y < Y; y++) for (let x = y % 2; x < X; x += 2) c.fillRect(x * S, TOP + y * S, S, S); g.body.forEach(([x, y], i) => { c.fillStyle = i ? i % 2 ? '#7be08a' : '#62c872' : '#d6ffb0'; c.fillRect(x * S + 1, TOP + y * S + 1, S - 2, S - 2); }); const [hx, hy] = g.body[0]; c.fillStyle = '#10241a'; for (const q of [-3, 3]) c.fillRect(hx * S + 7 + (g.way[1] ? q : g.way[0] * 3), TOP + hy * S + 7 + (g.way[0] ? q : g.way[1] * 3), 3, 3); if (g.food) { c.fillStyle = '#ff5f5f'; c.beginPath(); c.arc(g.food[0] * S + 8, TOP + g.food[1] * S + 9, 6, 0, 7); c.fill(); c.fillStyle = '#7be08a'; c.fillRect(g.food[0] * S + 8, TOP + g.food[1] * S + 1, 4, 3); } };
    return g;
  }

  function bricks(rand) {
    const COLS = 10, BW = 30, BH = 11, LEFT = 10, TOP = 40, TONE = ['#ff5f8a', '#ff9a4d', '#ffd35c', '#7be08a', '#63c7f0'];
    const g = { score: 0, over: false, lives: 3, level: 1, x: W / 2, ball: null, wall: [] };
    const build = () => { g.wall = []; for (let r = 0; r < 5; r++) for (let i = 0; i < COLS; i++) g.wall.push({ x: LEFT + i * BW, y: TOP + r * (BH + 3), r }); }, half = () => Math.max(17, 27 - g.level * 2), pace = () => 125 + g.level * 18; build();
    const serve = () => { g.ball = { x: g.x, y: 214, vx: 0, vy: 0, held: .7 }; }; serve();
    g.press = k => { if (k === 'fire' && g.ball.held > 0) g.ball.held = 1e-6; };
    g.step = (dt, keys) => {
      g.x = within(g.x + ((keys.right ? 1 : 0) - (keys.left ? 1 : 0)) * 260 * dt, half(), W - half()); const b = g.ball;
      if (b.held > 0) { b.x = g.x; b.held -= dt; if (b.held <= 0) { const a = (rand() - .5) * 1.1; b.vx = Math.sin(a) * pace(); b.vy = -Math.cos(a) * pace(); } return; }
      for (let left = dt; left > 1e-6 && !g.over; left -= .004) { const d = Math.min(left, .004), ox = b.x, oy = b.y; b.x += b.vx * d; b.y += b.vy * d;
        if (b.x < 4 || b.x > W - 4) { b.vx = Math.abs(b.vx) * (b.x < 4 ? 1 : -1); b.x = within(b.x, 4, W - 4); } if (b.y < 28) { b.vy = Math.abs(b.vy); b.y = 28; }
        if (b.vy > 0 && b.y > 216 && b.y < 226 && Math.abs(b.x - g.x) < half() + 4) { const a = (b.x - g.x) / half() * 1.05; b.vx = Math.sin(a) * pace(); b.vy = -Math.cos(a) * pace(); b.y = 216; }
        const n = g.wall.findIndex(q => b.x > q.x - 3 && b.x < q.x + BW + 1 && b.y > q.y - 4 && b.y < q.y + BH + 4); if (n >= 0) { const q = g.wall[n]; if (oy <= q.y - 4 || oy >= q.y + BH + 4) b.vy *= -1; else b.vx *= -1; b.x = ox; b.y = oy; g.wall.splice(n, 1); g.score += 5 - q.r; if (!g.wall.length) { g.level++; build(); serve(); return; } }
        if (b.y > H + 6) { if (--g.lives <= 0) g.over = true; else serve(); return; } }
    };
    g.save = () => { const on = new Set(g.wall.map(q => q.r * COLS + Math.round((q.x - LEFT) / BW))); return [tenth(g.x), g.level, g.lives, [g.ball.x, g.ball.y, g.ball.vx, g.ball.vy].map(tenth), Array.from({ length: 5 * COLS }, (_, i) => on.has(i) ? 1 : 0).join('')]; };
    g.load = a => { const [x, level, lives, b, wall] = a; if (!num(x, 0, W) || !whole(level, 1, 999) || !whole(lives, 0, 3) || !rows([b], 1, 4) || typeof wall !== 'string' || !/^[01]{50}$/.test(wall)) return false; g.x = x; g.level = level; g.lives = lives; g.ball = { x: b[0], y: b[1], vx: b[2], vy: b[3], held: 0 }; g.wall = [...wall].flatMap((k, i) => k === '1' ? [{ x: LEFT + i % COLS * BW, y: TOP + Math.floor(i / COLS) * (BH + 3), r: Math.floor(i / COLS) }] : []); return true; };
    g.glide = dt => { g.ball.x = within(g.ball.x + g.ball.vx * dt, 4, W - 4); g.ball.y = Math.max(28, g.ball.y + g.ball.vy * dt); };
    g.draw = c => { c.fillStyle = '#161633'; c.fillRect(0, 24, W, H - 24); for (const q of g.wall) { c.fillStyle = TONE[q.r]; c.fillRect(q.x + 1, q.y, BW - 2, BH); c.fillStyle = '#fff5'; c.fillRect(q.x + 1, q.y, BW - 2, 2); } c.fillStyle = '#f4efe4'; c.beginPath(); c.roundRect(g.x - half(), 219, half() * 2, 7, 3); c.fill(); if (g.ball) { c.beginPath(); c.arc(g.ball.x, g.ball.y, 4, 0, 7); c.fill(); } c.fillStyle = '#ff5f8a'; for (let i = 1; i < g.lives; i++) c.fillRect(W - 8 - i * 14, 30, 10, 4); };
    return g;
  }

  /* The outline of a rock follows from its number, so that it looks the same wherever it is shown. */
  const outline = id => Array.from({ length: 9 }, (_, i) => .78 + .3 * Math.abs(Math.sin(id * 12.9898 + i * 78.233) * 43758.5453 % 1));
  function meteors(rand) {
    const g = { score: 0, over: false, lives: 3, x: W / 2, y: 206, rocks: [], shots: [], stars: Array.from({ length: 46 }, () => [rand() * W, rand() * H, .3 + rand()]), wait: .6, gun: 0, time: 0, safe: 0 };
    g.press = () => { };
    g.step = (dt, keys) => {
      g.time += dt; g.safe -= dt; g.gun -= dt; g.x = within(g.x + ((keys.right ? 1 : 0) - (keys.left ? 1 : 0)) * 190 * dt, 10, W - 10); g.y = within(g.y + ((keys.down ? 1 : 0) - (keys.up ? 1 : 0)) * 150 * dt, 110, H - 14);
      if (keys.fire && g.gun <= 0) { g.gun = .2; g.shots.push({ x: g.x, y: g.y - 12 }); } for (const s of g.shots) s.y -= 330 * dt; for (const s of g.stars) { s[1] += s[2] * 40 * dt; if (s[1] > H) { s[1] = 24; s[0] = rand() * W; } }
      if ((g.wait -= dt) <= 0) { g.wait = Math.max(.24, .95 - g.time * .008) * (.7 + rand() * .6); const r = 8 + rand() * 13, id = Math.floor(rand() * 1000); g.rocks.push({ id, x: r + rand() * (W - r * 2), y: 20 - r, r, vx: (rand() - .5) * 50, vy: 48 + rand() * 46 + g.time * .7, a: rand() * 6, w: (rand() - .5) * 4, hp: r > 15 ? 2 : 1, shape: outline(id) }); }
      for (const q of g.rocks) { q.x += q.vx * dt; q.y += q.vy * dt; q.a += q.w * dt; if (q.x < q.r || q.x > W - q.r) { q.vx *= -1; q.x = within(q.x, q.r, W - q.r); }
        const s = g.shots.find(s => !s.gone && Math.hypot(s.x - q.x, s.y - q.y) < q.r + 3); if (s) { s.gone = true; if (--q.hp <= 0) { q.gone = true; g.score += q.r > 15 ? 3 : 1; } }
        if (!q.gone && g.safe <= 0 && Math.hypot(g.x - q.x, g.y - q.y) < q.r + 7) { q.gone = true; g.safe = 1.6; if (--g.lives <= 0) g.over = true; } }
      g.rocks = g.rocks.filter(q => !q.gone && q.y < H + q.r); g.shots = g.shots.filter(s => !s.gone && s.y > 20);
    };
    g.save = () => [tenth(g.x), tenth(g.y), g.lives, g.safe > 0 ? 1 : 0, g.rocks.slice(0, 60).map(q => [q.x, q.y, q.r, q.vx, q.vy, q.a, q.w].map(tenth).concat(q.hp, q.id)), g.shots.slice(0, 30).map(s => [tenth(s.x), tenth(s.y)])];
    g.load = a => { const [x, y, lives, safe, rocks, shots] = a; if (!num(x, 0, W) || !num(y, 0, H) || !whole(lives, 0, 3) || !rows(rocks, 60, 9) || !rows(shots, 30, 2) || !rocks.every(q => num(q[2], 1, 40))) return false; Object.assign(g, { x, y, lives, safe: safe ? .5 : 0 }); g.rocks = rocks.map(([x, y, r, vx, vy, a, w, hp, id]) => ({ x, y, r, vx, vy, a, w, hp, id, shape: outline(id) })); g.shots = shots.map(([x, y]) => ({ x, y })); return true; };
    g.glide = dt => { g.time += dt; for (const q of g.rocks) { q.x += q.vx * dt; q.y += q.vy * dt; q.a += q.w * dt; } for (const s of g.shots) s.y -= 330 * dt; g.shots = g.shots.filter(s => s.y > 20); for (const s of g.stars) { s[1] += s[2] * 40 * dt; if (s[1] > H) s[1] = 24; } };
    g.draw = c => { c.fillStyle = '#0b0b1c'; c.fillRect(0, 24, W, H - 24); c.fillStyle = '#cfd6ff'; for (const [x, y, k] of g.stars) { c.globalAlpha = k / 1.4; c.fillRect(x, y, 1.5, 1.5); } c.globalAlpha = 1; for (const q of g.rocks) { c.fillStyle = q.hp > 1 ? '#a08a78' : '#8a7566'; c.strokeStyle = '#d8c3ae'; c.lineWidth = 1.5; c.beginPath(); q.shape.forEach((k, i) => { const a = q.a + i / 9 * 6.2832; c.lineTo(q.x + Math.cos(a) * q.r * k, q.y + Math.sin(a) * q.r * k); }); c.closePath(); c.fill(); c.stroke(); }
      c.fillStyle = '#ffd35c'; for (const s of g.shots) c.fillRect(s.x - 1, s.y - 5, 2.5, 8); if (!g.over && (g.safe <= 0 || Math.floor(g.safe * 10) % 2)) { c.fillStyle = '#63c7f0'; c.beginPath(); c.moveTo(g.x, g.y - 11); c.lineTo(g.x + 9, g.y + 8); c.lineTo(g.x, g.y + 4); c.lineTo(g.x - 9, g.y + 8); c.fill(); c.fillStyle = '#ff9a4d'; c.fillRect(g.x - 2, g.y + 6, 4, 4 + Math.sin(g.time * 40) * 2); } c.fillStyle = '#63c7f0'; for (let i = 1; i < g.lives; i++) { const x = W - 2 - i * 14; c.beginPath(); c.moveTo(x, 29); c.lineTo(x + 5, 39); c.lineTo(x - 5, 39); c.fill(); } };
    return g;
  }

  const MAKE = [snake, bricks, meteors];
  /* One machine: waiting for somebody, being played, or over. best is the most this person has had on it. */
  function machine(n, best = 0, rand = Math.random) {
    let game = MAKE[n](rand), state = 'wait', since = 0, other = null, heard = 0; const held = {}; // other: the game of someone else, shown instead
    return {
      get state() { return state; }, get score() { return game.score; }, get best() { return best; }, get game() { return game; },
      press(k) { if (state === 'play') game.press(k); else if (k === 'fire' && since > .5) { game = MAKE[n](rand); state = 'play'; since = 0; held.fire = false; } held[k] = state === 'play'; },
      free(k) { held[k] = false; }, drop() { for (const k in held) held[k] = false; }, leave() { this.drop(); if (state === 'play') { best = Math.max(best, game.score); state = 'wait'; since = 1; } },
      /* For the others: what this machine shows. And the way back: watch takes what came from someone else, and refuses what makes no sense. */
      save: () => ({ st: state, sc: game.score, g: game.save() }), get watched() { return !!other; }, unwatch() { other = null; },
      watch(d) { if (!d || !['wait', 'play', 'over'].includes(d.st) || !whole(d.sc, 0, 1e6) || !Array.isArray(d.g)) return false; const it = other?.game || MAKE[n](rand); if (!it.load(d.g)) return false; it.score = d.sc; other = { game: it, state: d.st }; heard = 0; return true; },
      glide(dt) { if (other?.state === 'play' && (heard += dt) < .35) other.game.glide(dt); },
      step(dt) { since += dt; if (state !== 'play') return null; const was = game.score, lives = game.lives; game.step(Math.min(dt, .1), held); best = Math.max(best, game.score); if (game.over) { state = 'over'; since = 0; return 'over'; } return game.score > was ? 'point' : game.lives < lives ? 'lost' : null; },
      /* say turns the few words on the screen into the person's language. near: this person stands at it, so it tells which key starts. who: the name of the one whose game is watched. */
      draw(c, say, near, who) {
        const game2 = other?.game || game, st = other?.state || state; c.textBaseline = 'middle'; game2.draw(c); c.fillStyle = '#000'; c.fillRect(0, 0, W, 24); c.font = '700 13px "Segoe UI",system-ui,sans-serif'; c.fillStyle = '#fff'; c.textAlign = 'left'; c.fillText(`${say('Score')} ${game2.score}`, 8, 13); c.textAlign = 'right'; c.fillStyle = '#ffd35c'; c.fillText(other ? who : `${say('Best')} ${best}`, W - 8, 13, 190);
        if (st === 'play') return; c.fillStyle = '#000a'; c.fillRect(0, 24, W, H - 24); c.textAlign = 'center'; c.fillStyle = '#fff'; c.font = '700 34px Georgia,serif'; c.fillText(say(st === 'over' ? 'Game over' : NAMES[n]), W / 2, 104, W - 30); c.font = '600 15px "Segoe UI",system-ui,sans-serif'; c.fillStyle = '#ffd35c'; c.fillText(other ? say('{0} is playing').replace('{0}', who) : say(near ? 'Press Space to start' : 'Press E to play'), W / 2, 146, W - 30);
      } };
  }
  return { SIZE, NAMES, machine };
})();
if (typeof module === 'object') module.exports = CinemaGames;
