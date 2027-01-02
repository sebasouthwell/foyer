'use strict';
/* The cinema without any picture: what is solid, where the seats are, how people move and what a dart hits. No side effects, so that
   it can be tested by itself. Metres; y is up and the screen is at the far end, towards -z. */
const CinemaRules = (() => {
  const box = (x0, x1, y0, y1, z0, z1, look, extra) => ({ x0, x1, y0, y1, z0, z1, look, ...extra });
  const UP = 2.7, ROWS = 7, DEEP = 1.6, FIRST = -4, STEP = .45;   // UP: how high the back row and the other rooms are
  const SCREEN = { x: 0, y: 4.98, z: -13.72, w: 14, h: 7.875 };
  const BAR = { x: 0, y: .71, z: -12.36, w: 7.2, h: .72 }; // the controls, on the front of the stage under the screen
  /* For practice, on the walls of the arena; turn is the way each one faces. */
  const TARGETS = [[35.94, 5.3, 12, -1], [35.94, 4.7, 26, -1], [18, 5.5, 8.06, 0], [29, 4.9, 8.06, 0], [20, 5.1, 29.94, 2], [31, 5.6, 29.94, 2]].map(([x, y, z, q]) => ({ x, y, z, turn: q * Math.PI / 2 }));
  /* Where a look from p along d meets the controls: 0 to 1 from the left and from the top, or null. near takes in what is around them too. */
  const pointed = (p, d, near = 0) => { if (d.z > -.01 || p.z < BAR.z || p.z > 9.9) return null; const t = (BAR.z - p.z) / d.z, u = (p.x + d.x * t - BAR.x) / BAR.w + .5, v = .5 - (p.y + d.y * t - BAR.y) / BAR.h; return u >= -near && u <= 1 + near && v >= -near * 3 && v <= 1 + near * 3 ? { u, v } : null; };
  /* The machines along the wall of the lobby, by where each one begins, and the ropes of the queue: x, and from where to where. The long one ends at the corner of the counter. */
  const ARCADES = [19.2, 20.7, 22.2], ROPES = [[3.5, 18.5, 20.94], [1.9, 18.5, 19.7]];
  const struck = (d, n) => { const t = TARGETS[n]; return Math.hypot(d.x - t.x, d.y - t.y, d.z - t.z) < .72; };

  const solids = [
    // ---- the auditorium: x -9..9, z -14..10 ----
    box(-9, 9, -1, 0, -14, FIRST + DEEP, 'carpet'),
    ...Array.from({ length: ROWS - 1 }, (_, i) => box(-9, 9, -1, STEP * (i + 1), FIRST + DEEP * (i + 1), i === ROWS - 2 ? 10 : FIRST + DEEP * (i + 2), 'carpet')),
    box(-9.4, -9, -1, 10, -14, 10, 'drape'), box(9, 9.4, -1, 10, -14, 10, 'drape'), box(-9.4, 9.4, -1, 10, -14.4, -14, 'black'),
    box(-9.4, 9.4, 10, 10.3, -14.4, 10.4, 'black'),
    box(-7, 7, 0, .7, -14, -12.4, 'stage'),
    // the curtains beside the screen, and a loudspeaker in front of each
    box(-9, -7.05, 0, 9, -14, -12.95, 'none'), box(7.05, 9, 0, 9, -14, -12.95, 'none'), box(-8.5, -7.6, 0, 2, -12.95, -12.3, 'none'), box(7.6, 8.5, 0, 2, -12.95, -12.3, 'none'),
    // the wall behind the last row, with a door at each side
    box(-9.4, -8.3, UP, 10, 10, 10.4, 'drape'), box(-6.3, 6.3, UP, 10, 10, 10.4, 'drape'), box(8.3, 9.4, UP, 10, 10, 10.4, 'drape'),
    box(-8.3, -6.3, UP + 2.7, 10, 10, 10.4, 'drape'), box(6.3, 8.3, UP + 2.7, 10, 10, 10.4, 'drape'),
    // ---- the lobby: x -12..12, z 10.4..25 ----
    box(-12, 12, UP - .5, UP, 10, 25, 'marble'), box(-12, 12, UP + 4.8, UP + 5.1, 10.4, 25, 'plaster'),
    box(-12.4, -12, UP, UP + 4.8, 10, 25.4, 'panel'), box(-12.4, 12.4, UP, UP + 4.8, 25, 25.4, 'panel'),
    box(-12.4, -9.4, UP, UP + 4.8, 10, 10.4, 'panel'), box(9.4, 12.4, UP, UP + 4.8, 10, 10.4, 'panel'),
    box(12, 12.4, UP, UP + 4.8, 10, 16, 'panel'), box(12, 12.4, UP, UP + 4.8, 19, 25.4, 'panel'), box(12, 12.4, UP + 3, UP + 4.8, 16, 19, 'panel'),
    box(-3.6, 3.6, UP, UP + 1.1, 21, 21.9, 'counter'), box(-3.6, -2.7, UP, UP + 1.1, 21.9, 25, 'counter'), box(2.7, 3.6, UP, UP + 1.1, 21.9, 22.6, 'counter'), box(2.7, 3.6, UP, UP + 1.1, 23.8, 25, 'counter'), // the gate for the staff is between these two
    box(-2.7, 2.7, UP, UP + .95, 24.35, 25, 'shelf'), box(-2.5, 2.5, UP + 1.6, UP + 2.4, 24.72, 25, 'none'),
    ...ROPES.map(([x, z0, z1]) => box(x - .06, x + .06, UP, UP + 1.02, z0 - .06, z1 + .06, 'none')),
    box(-11.3, -10.2, UP, UP + .48, 13, 16, 'none'), box(-11.75, -11.3, UP, UP + 1, 13, 16, 'none'), box(-11.7, -10.25, UP, UP + .7, 12.78, 13.06, 'none'), box(-11.7, -10.25, UP, UP + .7, 15.94, 16.22, 'none'), box(-9.25, -8.35, UP, UP + .46, 14.05, 14.95, 'none'),
    ...ARCADES.map(z => box(-11.9, -11, UP, UP + 1.9, z, z + .9, 'arcade')),
    // ---- the arena: x 12.4..36, z 8..30 ----
    box(12, 36, UP - .5, UP, 8, 30, 'court'), box(12.4, 36, UP + 7, UP + 7.3, 8, 30, 'black'),
    box(12.4, 36.4, UP, UP + 7, 7.6, 8, 'brick'), box(12.4, 36.4, UP, UP + 7, 30, 30.4, 'brick'), box(36, 36.4, UP, UP + 7, 8, 30, 'brick'),
    box(12, 12.4, UP, UP + 7, 7.6, 10, 'brick'), box(12, 12.4, UP, UP + 7, 25.4, 30.4, 'brick'), box(12, 12.4, UP + 4.8, UP + 7, 10, 25.4, 'brick'),
    // somewhere to hide: a raised middle with steps, and crates around it
    box(21, 27, UP, UP + 1.5, 16.5, 21.5, 'deck'), box(20, 21, UP, UP + 1, 17.5, 20.5, 'deck'), box(19, 20, UP, UP + .5, 17.5, 20.5, 'deck'), box(27, 28, UP, UP + 1, 17.5, 20.5, 'deck'), box(28, 29, UP, UP + .5, 17.5, 20.5, 'deck'),
    box(23, 25, UP + 1.5, UP + 2.5, 18.6, 19.4, 'crate'),
    ...[[15.5, 11], [15.5, 26], [32, 11], [32, 26], [23.3, 10.5], [23.3, 26.4], [33.4, 18.5]].map(([x, z], i) => box(x, x + 1.4, UP, UP + 1.4, z, z + 1.4, 'crate', { tint: i })),
    ...[[16.9, 11.2], [30.6, 26.2], [24.7, 26.4]].map(([x, z], i) => box(x, x + 1.1, UP, UP + 1, z, z + 1.1, 'crate', { tint: i + 3 })),
    ...[[18.5, 14], [29.3, 14], [18.5, 23.6], [29.3, 23.6]].map(([x, z]) => box(x, x + 2.4, UP, UP + 1.25, z, z + .35, 'barrier')),
  ];
  /* Double doors, each one solid while it is shut. along: the way the wall runs; swing: to which side the two leaves open. */
  const DOORS = [{ x: -7.3, z: 10.2, along: 'x', w: 2, h: 2.7, swing: 1 }, { x: 7.3, z: 10.2, along: 'x', w: 2, h: 2.7, swing: 1 }, { x: 12.2, z: 17.5, along: 'z', w: 3, h: 3, swing: 1 }, { x: 3.15, z: 23.2, along: 'z', w: 1.2, h: 1.05, swing: -1, gate: true }];
  const leaves = DOORS.map((d, n) => d.along === 'x' ? box(d.x - d.w / 2, d.x + d.w / 2, UP, UP + d.h, d.z - .06, d.z + .06, 'none', { door: n, off: true }) : box(d.x - .06, d.x + .06, UP, UP + d.h, d.z - d.w / 2, d.z + d.w / 2, 'none', { door: n, off: true })); solids.push(...leaves);
  /* Lets the doors be solid or not. One that shuts on somebody lets them walk out first. */
  const doors = (open, p) => leaves.forEach((s, n) => { s.off = !!open[n] || s.off && !!p && over(p, s); });
  /* The curtains in front of the screen, solid while they are shut. Somebody behind them can walk out first. */
  const cloth = box(-7.05, 7.05, 0, 9, -14, -12.8, 'none', { off: true }); solids.push(cloth);
  const hung = (shut, p) => { cloth.off = !shut || cloth.off && !!p && over(p, cloth); };
  /* When they move. A short pause leaves them open, and after a longer one they close. Once a film is over they close too, and later show the board again.
     step(dt, film, runs): runs is whether the film plays now. ended: this is the cinema just after a film. part(): open them, as something is about to begin. at: 0 open, 1 shut. */
  const SLIDE = 3.2, PAUSED = 6, LAST = 1.5, REST = 5;
  function curtains(shut, ended) {
    let at = shut ? 1 : 0, to = at, wait = 0, was = null;
    return { get at() { return at; }, get to() { return to; }, part() { to = 0; wait = -4; },
      step(dt, film, runs) { const old = to; if (was !== runs) { if (was !== null || runs) wait = Math.min(wait, 0); was = runs; } wait += dt; if (film) { if (runs) { if (wait > .5) to = 0; } else if (wait > PAUSED) to = 1; } else to = ended && wait > LAST && wait < LAST + SLIDE + REST ? 1 : 0;
        at = to > at ? Math.min(to, at + dt / SLIDE) : Math.max(to, at - dt / SLIDE); return to !== old; } };
  }
  /* The door that someone stands at and looks towards, or -1. */
  const doorNear = (p, yaw) => DOORS.findIndex(d => { const dx = d.x - p.x, dz = d.z - p.z, across = d.along === 'x' ? Math.abs(dx) : Math.abs(dz), off = d.along === 'x' ? Math.abs(dz) : Math.abs(dx), l = Math.hypot(dx, dz) || 1; return Math.abs(p.y - UP) < .8 && across < d.w / 2 + .5 && off < 2 && (l < .8 || (-Math.sin(yaw) * dx - Math.cos(yaw) * dz) / l > .2); });
  /* Panels on the walls with a switch and a dimmer, for the room each one is in. */
  const PANEL = { w: .36, h: .5 }, SWITCHES = [['hall', -5.85, 9.97, 2], ['hall', 5.85, 9.97, 2], ['lobby', -5.85, 10.43, 0], ['lobby', 11.97, 15.4, -1], ['arena', 12.43, 15.4, 1]].map(([room, x, z, q]) => ({ room, x, y: UP + 1.4, z, turn: q * Math.PI / 2 }));
  /* The panel that a look from p along d meets within reach, with where on it: 0 to 1 from the left and from the top. */
  function panelAt(p, d, reach = 2.6) {
    for (let n = 0; n < SWITCHES.length; n++) { const s = SWITCHES[n], nx = Math.sin(s.turn), nz = Math.cos(s.turn), to = d.x * nx + d.z * nz; if (to > -.05) continue; const t = ((s.x - p.x) * nx + (s.z - p.z) * nz) / to; if (t < 0 || t > reach) continue;
      const u = ((p.x + d.x * t - s.x) * nz - (p.z + d.z * t - s.z) * nx) / PANEL.w + .5, v = .5 - (p.y + d.y * t - s.y) / PANEL.h; if (u >= -.15 && u <= 1.15 && v >= -.1 && v <= 1.1) return { n, room: s.room, u: Math.min(1, Math.max(0, u)), v: Math.min(1, Math.max(0, v)) }; } return null;
  }
  /* Where the popcorn machine is served from. */
  const CORN = { x: -1.9, z: 21 }, cornNear = (p, yaw) => { const dx = CORN.x - p.x, dz = CORN.z + .4 - p.z; return Math.abs(dz) < 2 && Math.abs(dx) < 1.3 && Math.abs(p.y - UP) < .5 && -Math.sin(yaw) * dx - Math.cos(yaw) * dz > .2; };
  /* The taps behind the counter, each with the number of its drink, and the one that somebody looks at from nearby, or -1. */
  const TAPS = [[1.1, 24.56], [1.4, 24.56], [1.7, 24.56], [2, 24.56], [.2, 24.51], [.56, 24.51]].map(([x, z], t) => ({ x, z, t }));
  function tapNear(p, yaw) { const ahead = -Math.cos(yaw); if (Math.abs(p.y - UP) > .5 || p.z < 22.8 || p.z > 24.4 || Math.abs(p.x) > 2.6 || ahead < .5) return -1; const x = p.x - Math.sin(yaw) / ahead * (24.55 - p.z); let best = -1, far = .24; TAPS.forEach((t, n) => { const d = Math.abs(t.x - x); if (d < far && Math.abs(t.x - p.x) < 1) { far = d; best = n; } }); return best; }
  /* The machine that someone stands at and looks towards, or -1. */
  const arcadeNear = (p, yaw) => Math.abs(p.y - UP) < .5 && p.x < -9.6 && Math.sin(yaw) > .5 ? ARCADES.findIndex(z => Math.abs(z + .45 - p.z) < .6) : -1;
  const roomOf = p => p.x > 12.2 ? 'arena' : p.z < 10.2 ? 'hall' : 'lobby';
  /* Doors and lights as everyone in there has them. hall: null leaves the house lights to the film. rev: the newest one counts. */
  const level = (v, auto) => v === null && auto ? null : Number.isFinite(v) ? Math.round(Math.min(1, Math.max(0, v)) * 100) / 100 : auto ? null : 1;
  const tidy = s => ({ rev: Number.isInteger(s?.rev) && s.rev > 0 && s.rev < 1e9 ? s.rev : 0, doors: DOORS.map((_, n) => s?.doors?.[n] === true), light: { hall: level(s?.light?.hall, true), lobby: level(s?.light?.lobby), arena: level(s?.light?.arena) } });

  /* Each row is one solid, so that people walk along it and not through it. */
  const seats = [];
  for (let r = 0; r < ROWS; r++) {
    const floor = STEP * r, z = FIRST + DEEP * r + 1.1;
    for (let n = 0; n < 12; n++) seats.push({ x: -6.05 + n * 1.1, y: floor, z });
    solids.push(box(-6.65, 6.65, floor, floor + .62, z - .25, z + .3, 'none'), box(-6.65, 6.65, floor, floor + 1.02, z + .25, z + .42, 'none'));
  }

  const SIZE = .3, TALL = 1.72, LIFT = .52, EYE = 1.58, SMALL = 1.12, LOW = .92; // SMALL and LOW: the same for somebody who crouches
  const over = (p, s, r = SIZE) => p.x + r > s.x0 && p.x - r < s.x1 && p.z + r > s.z0 && p.z - r < s.z1;
  const clear = (p, y, low = p.low) => !solids.some(s => !s.off && over(p, s) && y + .001 < s.y1 && y + (low ? SMALL : TALL) > s.y0);
  /* The highest thing a person could be standing on here, no more than a step above their feet. */
  const ground = (p, reach = LIFT) => { let y = -9; for (const s of solids) if (!s.off && s.y1 <= p.y + reach + .001 && s.y1 > y && over(p, s)) y = s.y1; return y; };

  const person = at => ({ x: at.x, y: at.y, z: at.z, vx: 0, vy: 0, vz: 0, ground: true });
  /* go: { x, z } along the floor, each -1..1 and already turned to where the person faces; run, jump, low: crouching. Who crouches under something stays low until there is room. */
  function walk(p, go, dt) {
    for (let left = Math.min(dt, .25); left > 1e-6; left -= .02) tread(p, go, Math.min(left, .02)); return p;
  }
  function tread(p, go, dt) {
    if (go.low) p.low = true; else if (p.low && clear(p, p.y, false)) p.low = false;
    const most = Math.hypot(go.x, go.z) || 1, pace = (p.low ? 1.7 : go.run ? 5.6 : 3.3) / Math.max(1, most), grip = 1 - Math.exp(-dt * (p.ground ? 12 : 3));
    p.vx += (go.x * pace - p.vx) * grip; p.vz += (go.z * pace - p.vz) * grip;
    if (go.jump && p.ground) { p.vy = 5; p.ground = false; }
    for (const a of ['x', 'z']) {
      const was = p[a], y = p.y; p[a] += p['v' + a] * dt; if (clear(p, p.y)) continue;
      const up = ground(p); if (up > p.y && p.vy <= .5 && clear(p, up)) { p.y = up; p.ground = true; p.vy = 0; } else { p[a] = was; p.y = y; p['v' + a] = 0; }
    }
    const floor = ground(p, .05);
    if (p.ground && p.vy <= 0) { const down = ground(p, .05); if (p.y - down <= LIFT) p.y = down; else p.ground = false; }
    if (!p.ground) {
      p.vy -= 14 * dt; const y = p.y + p.vy * dt;
      if (p.vy <= 0 && y <= floor) { p.y = floor; p.vy = 0; p.ground = true; } else if (p.vy > 0 && !clear(p, y)) p.vy = 0; else p.y = y;
    }
    if (p.y < -5) Object.assign(p, person(SPAWNS[0])); // nobody should ever fall out, but if they do
  }

  /* When a line from a to b first meets a box, 0..1, or null. */
  function meets(a, b, s, grow = 0) {
    let t0 = 0, t1 = 1;
    for (const k of ['x', 'y', 'z']) {
      const lo = s[k + '0'] - grow, hi = s[k + '1'] + grow, d = b[k] - a[k];
      if (Math.abs(d) < 1e-9) { if (a[k] < lo || a[k] > hi) return null; continue; }
      let n = (lo - a[k]) / d, f = (hi - a[k]) / d; if (n > f) [n, f] = [f, n]; t0 = Math.max(t0, n); t1 = Math.min(t1, f); if (t0 > t1) return null;
    }
    return t0;
  }
  const PACE = 30, DROP = 3.5;
  const dart = (from, way, by) => ({ x: from.x, y: from.y, z: from.z, vx: way.x * PACE, vy: way.y * PACE, vz: way.z * PACE, by, age: 0 });
  /* Moves a dart. Gives { person } or { wall: true } once it has hit something, with the dart left there. people: [{ id, x, y, z, safe }] */
  function fly(d, dt, people) {
    const from = { x: d.x, y: d.y, z: d.z }; d.age += dt; d.vy -= DROP * dt; const to = { x: d.x + d.vx * dt, y: d.y + d.vy * dt, z: d.z + d.vz * dt };
    let first = 2, what = null;
    for (const s of solids) { if (s.off) continue; const t = meets(from, to, s); if (t != null && t < first) { first = t; what = { wall: true }; } }
    for (const p of people) { if (p.safe || p.id === d.by) continue; const t = meets(from, to, { x0: p.x - .34, x1: p.x + .34, y0: p.y, y1: p.y + (p.low ? 1.2 : 1.8), z0: p.z - .34, z1: p.z + .34 }); if (t != null && t < first) { first = t; what = { person: p.id }; } }
    const t = Math.min(1, first); for (const k of ['x', 'y', 'z']) d[k] = from[k] + (to[k] - from[k]) * t; return what;
  }

  const SPAWNS = [[0, 14], [-4, 13.5], [4, 13.5], [-6.5, 18], [6.5, 18], [-2, 17], [2, 17], [8, 13], [-7, 12]].map(([x, z]) => ({ x, y: UP, z, yaw: 0 }));
  /* The free seat closest to where someone is, if it is within reach. taken: numbers of seats. */
  function seatNear(p, taken, reach = 1.5) {
    let best = -1, far = reach; seats.forEach((s, i) => { if (taken.includes(i) || Math.abs(s.y - p.y) > .7) return; const d = Math.hypot(s.x - p.x, s.z - p.z); if (d < far) { far = d; best = i; } }); return best;
  }
  /* The middle of a cup in the holder of a seat, for who sits at s. */
  const holder = s => ({ x: s.x - .55, y: s.y + .718, z: s.z - .235 });
  /* Where to stand after a seat: in front of it. */
  /* The free seat somebody looks at, along the row they are in. Who looks at none, with their back to one they stand right in front of, gets that. */
  function seatSeen(p, yaw, taken) {
    let best = -1, least = 9; seats.forEach((s, i) => {
      if (taken.includes(i) || Math.abs(s.y - p.y) > .7) return; const x = s.x - p.x, z = s.z - p.z, d = Math.hypot(x, z); if (d > 2.6 || z < -.3) return; // not over its back
      const off = Math.abs(Math.atan2(Math.sin(Math.atan2(-x, -z) - yaw), Math.cos(Math.atan2(-x, -z) - yaw))), score = off * 1.6 + d * .35; if (off < .75 && score < least) { least = score; best = i; }
    }); return best >= 0 ? best : seatNear(p, taken, .95);
  }
  const beside = n => { const s = seats[n]; return { x: s.x, y: s.y, z: s.z - .62 }; };

  /* What goes to the others about a person, and back. Anything odd from outside becomes null. */
  const SIT = 1, ARMED = 2, DOWN = 4, AWAY = 8, CORNY = 16, CUP = 32, PUT = 64, TASTE = 7, LOWER = 1024; // CUP: has a drink, PUT: it stands in the holder, and from bit 7 on which drink it is
  const pack = p => [Math.round(p.x * 100), Math.round(p.y * 100), Math.round(p.z * 100), Math.round(p.yaw * 100), Math.round(p.pitch * 100), p.flags | 0, p.seat ?? -1];
  function unpack(a) {
    if (!Array.isArray(a) || a.length !== 7 || !a.every(n => Number.isFinite(n) && Math.abs(n) < 1e5)) return null;
    const keep = (n, lo, hi) => Math.min(hi, Math.max(lo, n / 100)), seat = Math.round(a[6]);
    return { x: keep(a[0], -40, 40), y: keep(a[1], -6, 12), z: keep(a[2], -40, 40), yaw: a[3] / 100, pitch: keep(a[4], -1.6, 1.6), flags: a[5] & 2047, seat: seats[seat] ? seat : -1 };
  }
  return { solids, seats, ARCADES, ROPES, arcadeNear, DOORS, SWITCHES, PANEL, doors, doorNear, panelAt, roomOf, tidy, SCREEN, BAR, TARGETS, pointed, struck, SPAWNS, UP, EYE, TALL, SIT, ARMED, DOWN, AWAY, CORNY, CUP, PUT, TASTE, LOWER, LOW, TAPS, tapNear, holder, hung, curtains, cornNear, person, walk, clear, ground, meets, dart, fly, seatNear, seatSeen, beside, pack, unpack };
})();
if (typeof module === 'object') module.exports = CinemaRules;
