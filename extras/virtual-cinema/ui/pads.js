'use strict';
/* A game controller in the cinema, read from the browser. Only reading: what each button does is in cinema.js. */
const CinemaPads = (() => {
  const NAMES = ['a', 'b', 'x', 'y', 'lb', 'rb', 'lt', 'rt', 'view', 'menu', 'l3', 'r3', 'up', 'down', 'left', 'right'];
  const SIGNS = { xbox: { a: 'A', b: 'B', x: 'X', y: 'Y', lb: 'LB', rb: 'RB', lt: 'LT', rt: 'RT', menu: '☰', view: '⧉', l3: 'L3', r3: 'R3' }, playstation: { a: '✕', b: '○', x: '□', y: '△', lb: 'L1', rb: 'R1', lt: 'L2', rt: 'R2', menu: 'Options', view: 'Create', l3: 'L3', r3: 'R3' } };
  const REST = .18;
  /* A stick rests a little off its middle, so the first part counts as nothing and the rest runs from 0 to 1. */
  const stick = (x, y) => { const n = Math.hypot(x, y); if (!(n > REST)) return { x: 0, y: 0 }; const k = Math.min(1, (n - REST) / (1 - REST)) / n; return { x: x * k, y: y * k }; };
  function reader(list = () => navigator.getGamepads()) {
    let had = new Set(), index = null;
    return {
      /* { move, look, pressed, let, down: sets of names, signs, pad }, or null without a controller. What was held already when it is first seen is not a press. */
      read() {
        let all; try { all = [...list()].filter(p => p?.connected && p.mapping === 'standard'); } catch { return null; } // a page may forbid it
        const busy = p => p.buttons.some(b => b.pressed) || p.axes.some(a => Math.abs(a) > .5), p = all.find(busy) || all.find(p => p.index === index) || all[0]; if (!p) { had = new Set(); index = null; return null; }
        const down = new Set(NAMES.filter((n, i) => p.buttons[i]?.pressed || (p.buttons[i]?.value || 0) > .5)), first = index !== p.index, pressed = first ? new Set() : new Set([...down].filter(n => !had.has(n))), up = first ? had : new Set([...had].filter(n => !down.has(n))); had = down; index = p.index;
        return { move: stick(p.axes[0] || 0, p.axes[1] || 0), look: stick(p.axes[2] || 0, p.axes[3] || 0), pressed, let: up, down, signs: /playstation|dualsense|dualshock|054c|wireless controller/i.test(p.id) ? SIGNS.playstation : SIGNS.xbox, pad: p };
      },
    };
  }
  return { reader, stick, SIGNS };
})();
