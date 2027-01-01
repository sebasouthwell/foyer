'use strict';
/* The games on the machines in the lobby: Snake, Bricks and Meteors. Each is a few rules and a flat drawing of SIZE, and knows nothing of
   the cinema around it. keys: { left, right, up, down, fire }, each true while it is held. press(k) is called once as a key goes down. */
const CinemaGames = (() => {
  const SIZE = { w: 320, h: 240 }, W = SIZE.w, H = SIZE.h, NAMES = ['Snake', 'Bricks', 'Meteors'], within = (n, a, b) => Math.min(b, Math.max(a, n));

  function snake(rand) {
    const S = 16, X = W / S, Y = 13, TOP = 24, WAY = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] };
    const g = { score: 0, over: false, body: [[8, 6], [7, 6], [6, 6]], way: [1, 0], next: [], wait: 0, food: null };
    const put = () => { const free = []; for (let y = 0; y < Y; y++) for (let x = 0; x < X; x++) if (!g.body.some(b => b[0] === x && b[1] === y)) free.push([x, y]); g.food = free[Math.floor(rand() * free.length)] || null; if (!g.food) g.over = true; }; put();
    g.press = k => { const w = WAY[k], last = g.next.at(-1) || g.way; if (w && g.next.length < 3 && (w[0] !== -last[0] || w[1] !== -last[1]) && w !== last) g.next.push(w); };
    g.step = dt => { g.wait += dt; const beat = Math.max(.065, .15 - g.score * .003); while (g.wait > beat && !g.over) { g.wait -= beat; if (g.next.length) g.way = g.next.shift(); const [x, y] = g.body[0], n = [x + g.way[0], y + g.way[1]], eats = g.food[0] === n[0] && g.food[1] === n[1];
      if (n[0] < 0 || n[1] < 0 || n[0] >= X || n[1] >= Y || g.body.slice(0, eats ? undefined : -1).some(b => b[0] === n[0] && b[1] === n[1])) { g.over = true; break; } g.body.unshift(n); if (eats) { g.score++; put(); } else g.body.pop(); } };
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
    g.draw = c => { c.fillStyle = '#161633'; c.fillRect(0, 24, W, H - 24); for (const q of g.wall) { c.fillStyle = TONE[q.r]; c.fillRect(q.x + 1, q.y, BW - 2, BH); c.fillStyle = '#fff5'; c.fillRect(q.x + 1, q.y, BW - 2, 2); } c.fillStyle = '#f4efe4'; c.beginPath(); c.roundRect(g.x - half(), 219, half() * 2, 7, 3); c.fill(); if (g.ball) { c.beginPath(); c.arc(g.ball.x, g.ball.y, 4, 0, 7); c.fill(); } c.fillStyle = '#ff5f8a'; for (let i = 1; i < g.lives; i++) c.fillRect(W - 8 - i * 14, 30, 10, 4); };
    return g;
  }

  function meteors(rand) {
    const g = { score: 0, over: false, lives: 3, x: W / 2, y: 206, rocks: [], shots: [], stars: Array.from({ length: 46 }, () => [rand() * W, rand() * H, .3 + rand()]), wait: .6, gun: 0, time: 0, safe: 0 };
    g.press = () => { };
    g.step = (dt, keys) => {
      g.time += dt; g.safe -= dt; g.gun -= dt; g.x = within(g.x + ((keys.right ? 1 : 0) - (keys.left ? 1 : 0)) * 190 * dt, 10, W - 10); g.y = within(g.y + ((keys.down ? 1 : 0) - (keys.up ? 1 : 0)) * 150 * dt, 110, H - 14);
      if (keys.fire && g.gun <= 0) { g.gun = .2; g.shots.push({ x: g.x, y: g.y - 12 }); } for (const s of g.shots) s.y -= 330 * dt; for (const s of g.stars) { s[1] += s[2] * 40 * dt; if (s[1] > H) { s[1] = 24; s[0] = rand() * W; } }
      if ((g.wait -= dt) <= 0) { g.wait = Math.max(.24, .95 - g.time * .008) * (.7 + rand() * .6); const r = 8 + rand() * 13; g.rocks.push({ x: r + rand() * (W - r * 2), y: 20 - r, r, vx: (rand() - .5) * 50, vy: 48 + rand() * 46 + g.time * .7, a: rand() * 6, w: (rand() - .5) * 4, hp: r > 15 ? 2 : 1, shape: Array.from({ length: 9 }, () => .78 + rand() * .3) }); }
      for (const q of g.rocks) { q.x += q.vx * dt; q.y += q.vy * dt; q.a += q.w * dt; if (q.x < q.r || q.x > W - q.r) { q.vx *= -1; q.x = within(q.x, q.r, W - q.r); }
        const s = g.shots.find(s => !s.gone && Math.hypot(s.x - q.x, s.y - q.y) < q.r + 3); if (s) { s.gone = true; if (--q.hp <= 0) { q.gone = true; g.score += q.r > 15 ? 3 : 1; } }
        if (!q.gone && g.safe <= 0 && Math.hypot(g.x - q.x, g.y - q.y) < q.r + 7) { q.gone = true; g.safe = 1.6; if (--g.lives <= 0) g.over = true; } }
      g.rocks = g.rocks.filter(q => !q.gone && q.y < H + q.r); g.shots = g.shots.filter(s => !s.gone && s.y > 20);
    };
    g.draw = c => { c.fillStyle = '#0b0b1c'; c.fillRect(0, 24, W, H - 24); c.fillStyle = '#cfd6ff'; for (const [x, y, k] of g.stars) { c.globalAlpha = k / 1.4; c.fillRect(x, y, 1.5, 1.5); } c.globalAlpha = 1; for (const q of g.rocks) { c.fillStyle = q.hp > 1 ? '#a08a78' : '#8a7566'; c.strokeStyle = '#d8c3ae'; c.lineWidth = 1.5; c.beginPath(); q.shape.forEach((k, i) => { const a = q.a + i / 9 * 6.2832; c.lineTo(q.x + Math.cos(a) * q.r * k, q.y + Math.sin(a) * q.r * k); }); c.closePath(); c.fill(); c.stroke(); }
      c.fillStyle = '#ffd35c'; for (const s of g.shots) c.fillRect(s.x - 1, s.y - 5, 2.5, 8); if (!g.over && (g.safe <= 0 || Math.floor(g.safe * 10) % 2)) { c.fillStyle = '#63c7f0'; c.beginPath(); c.moveTo(g.x, g.y - 11); c.lineTo(g.x + 9, g.y + 8); c.lineTo(g.x, g.y + 4); c.lineTo(g.x - 9, g.y + 8); c.fill(); c.fillStyle = '#ff9a4d'; c.fillRect(g.x - 2, g.y + 6, 4, 4 + Math.sin(g.time * 40) * 2); } c.fillStyle = '#63c7f0'; for (let i = 1; i < g.lives; i++) { const x = W - 2 - i * 14; c.beginPath(); c.moveTo(x, 29); c.lineTo(x + 5, 39); c.lineTo(x - 5, 39); c.fill(); } };
    return g;
  }

  const MAKE = [snake, bricks, meteors];
  /* One machine: waiting for somebody, being played, or over. best is the most this person has had on it. */
  function machine(n, best = 0, rand = Math.random) {
    let game = MAKE[n](rand), state = 'wait', since = 0; const held = {};
    return {
      get state() { return state; }, get score() { return game.score; }, get best() { return best; }, get game() { return game; },
      press(k) { if (state === 'play') game.press(k); else if (k === 'fire' && since > .5) { game = MAKE[n](rand); state = 'play'; since = 0; held.fire = false; } held[k] = state === 'play'; },
      free(k) { held[k] = false; }, drop() { for (const k in held) held[k] = false; }, leave() { this.drop(); if (state === 'play') { best = Math.max(best, game.score); state = 'wait'; since = 1; } },
      step(dt) { since += dt; if (state !== 'play') return null; const was = game.score, lives = game.lives; game.step(Math.min(dt, .1), held); best = Math.max(best, game.score); if (game.over) { state = 'over'; since = 0; return 'over'; } return game.score > was ? 'point' : game.lives < lives ? 'lost' : null; },
      /* say turns the few words on the screen into the person's language. near: somebody is playing here, so it tells which key starts. */
      draw(c, say, near) {
        c.textBaseline = 'middle'; game.draw(c); c.fillStyle = '#000'; c.fillRect(0, 0, W, 24); c.font = '700 13px "Segoe UI",system-ui,sans-serif'; c.fillStyle = '#fff'; c.textAlign = 'left'; c.fillText(`${say('Score')} ${game.score}`, 8, 13); c.textAlign = 'right'; c.fillStyle = '#ffd35c'; c.fillText(`${say('Best')} ${best}`, W - 8, 13);
        if (state === 'play') return; c.fillStyle = '#000a'; c.fillRect(0, 24, W, H - 24); c.textAlign = 'center'; c.fillStyle = '#fff'; c.font = '700 34px Georgia,serif'; c.fillText(say(state === 'over' ? 'Game over' : NAMES[n]), W / 2, 104, W - 30); c.font = '600 15px "Segoe UI",system-ui,sans-serif'; c.fillStyle = '#ffd35c'; c.fillText(say(near ? 'Press Space to start' : 'Press E to play'), W / 2, 146, W - 30);
      } };
  }
  return { SIZE, NAMES, machine };
})();
if (typeof module === 'object') module.exports = CinemaGames;
