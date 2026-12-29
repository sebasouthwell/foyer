'use strict';
/* A game controller on Foyer's own screens. Moving about is the phone's arrow pad (pad() in app.js) with more places to reach:
   the rail, the side panels and the settings. Here are those places, the keyboard for searching, and the signs that say which
   button does what. */
let controllers = [], byPad = false; // byPad: this press came from a controller, not from a phone
const BOXES = ['#rail', '.own-panel', '#settings', '#browse'];
const PLACES = '#rail button, .own-panel button, .own-panel summary, #settings button, #settings input[type=checkbox], #settings select';
const boxOf = e => BOXES.find(b => e?.closest(b));
const reachable = () => [...document.querySelectorAll(byPad ? AIM + ', ' + PLACES : AIM)].filter(e => !e.disabled && e.offsetParent);
const inBox = b => reachable().filter(e => boxOf(e) === b);

/* Going sideways out of one place and into the next. */
let cameFrom = null;
function nextPlace(key) {
  const box = boxOf(aimed), main = state.active === 'settings' ? '#settings' : '#browse', panel = inBox('.own-panel');
  if (key === 'left' && box === main) { cameFrom = aimed; return document.querySelector('#rail [aria-current]') || inBox('#rail')[0]; }
  if (key === 'left' && box === '.own-panel' || key === 'right' && box === '#rail') return cameFrom?.isConnected && cameFrom.offsetParent ? cameFrom : main === '#settings' ? inBox(main)[0] : aimStart();
  if (key === 'right' && box === main && panel.length) { cameFrom = aimed; return panel.find(e => e.getAttribute('aria-checked') === 'true') || panel[1] || panel[0]; }
  return null;
}

/* The rail, the panels and the settings are drawn anew when anything changes. The mark stays where it was. */
let spot = null;
const remember = e => { const b = boxOf(e); byPad ||= b !== '#browse' && !!b; spot = b && b !== '#browse' ? { b, at: inBox(b).indexOf(e) } : null; };
const watcher = new MutationObserver(() => {
  if (!aimed || aimed.isConnected || !spot) return;
  const was = byPad; byPad = true; const all = inBox(spot.b); if (all.length) aim(all[Math.min(Math.max(0, spot.at), all.length - 1)]); byPad = was;
});
for (const b of ['#rail', '#settings', '#skins', '#phone', '#extensions']) watcher.observe($(b), { childList: true, subtree: true });

function controllerKey(key) {
  byPad = true; hints(true);
  try {
    if (tourKey(key)) return;
    if (keys.open) return keys.press(key);
    if (key === 'y') return keys.show();
    if (key === 'x') { const t = aimed?.closest('.title')?.item || (aimed?.closest('#card') && lit); if (t) send('favourite', { item: t }); return; }
    if ((key === 'lb' || key === 'rb') && state.active === 'settings') { setTab('', key === 'rb' ? 1 : -1); return aim(inBox('#settings').find(e => e.closest('.set-body')) || inBox('#settings')[0]); }
    if (key === 'lb' || key === 'rb') {
      if (!['home', 'search'].includes(state.active)) return;
      const all = [...document.querySelectorAll('#filters .seg:first-child button')], at = all.findIndex(b => b.getAttribute('aria-pressed') === 'true');
      all[(at + (key === 'rb' ? 1 : -1) + all.length) % all.length]?.click(); $('#shelves').scrollTop = 0; return aim(aimStart());
    }
    const panel = boxOf(aimed) === '.own-panel' || key === 'back' && OWN_PANELS.includes(state.panel);
    if (key === 'back' && panel) { send('panel', { id: state.panel }); return aim(state.active === 'settings' ? inBox('#settings')[0] : aimStart()); }
    if (key === 'back' && state.active === 'settings') { aim(null); return send('screen', { id: 'home' }); }
    if (key === 'ok' && aimed?.matches('.look, .phone')) setTimeout(() => { byPad = true; const p = inBox('.own-panel'); if (p.length) { cameFrom = null; aim(p.find(e => e.getAttribute('aria-checked') === 'true') || p[1] || p[0]); } byPad = false; }, 350);
    pad(key);
  } finally { byPad = false; }
}

/* ---- the keyboard ---- */
const keys = {
  open: false, text: '', y: 1, x: 0,
  rows: ['1234567890', 'qwertyuiop', "asdfghjkl'", 'zxcvbnm&:-'].map(r => [...r]).concat([['Space', 'Delete', 'Clear', 'Done']]),
  show() {
    if (!['home', 'search'].includes(state.active)) send('screen', { id: 'home' });
    this.open = true; this.text = state.active === 'search' ? $('#q').value : ''; [this.y, this.x] = [1, 0]; aim(null); this.draw();
  },
  hide() { this.open = false; $('#keys')?.remove(); document.body.classList.remove('typing-keys'); hints(true); },
  draw() {
    const box = h('section', { id: 'keys', 'aria-label': 'Keyboard' }, h('output', {}, this.text || h('span', {}, 'Search films, TV shows and more')),
      this.rows.map((r, y) => h('div', { class: y === 4 ? 'wide' : '' }, r.map((k, x) => h('button', { tabindex: '-1', class: y === this.y && x === this.x ? 'on' : '', onclick: () => { [this.y, this.x] = [y, x]; this.hit(k); } }, k)))));
    $('#keys') ? $('#keys').replaceWith(box) : document.body.append(box); document.body.classList.add('typing-keys'); hints(true);
  },
  write(t) { this.text = t.slice(0, 100); this.draw(); typed(this.text); },
  hit(k) {
    if (k === 'Done') return this.done(); if (k === 'Clear') return this.write('');
    this.write(k === 'Delete' ? this.text.slice(0, -1) : this.text + (k === 'Space' ? ' ' : k));
  },
  async done() {
    this.hide(); if (!this.text.trim()) return;
    for (let i = 0; i < 40 && (searching || lastQuery !== this.text.trim()); i++) await new Promise(r => setTimeout(r, 100));
    if (!this.open && state.active === 'search') { byPad = true; aim(document.querySelector('#shelves .poster')); byPad = false; }
  },
  press(k) {
    const row = this.rows[this.y].length, move = (y, x) => { const n = this.rows[y].length; if (n !== row && y !== this.y) x = n < row ? Math.min(n - 1, Math.floor(x / row * n)) : Math.floor((x + .5) / row * n); [this.y, this.x] = [y, x]; this.draw(); };
    if (k === 'ok') this.hit(this.rows[this.y][this.x]); else if (k === 'back') this.hide(); else if (k === 'x') this.hit('Delete'); else if (k === 'y') this.hit('Space'); else if (k === 'rb') this.done();
    else if (k === 'left' || k === 'right') move(this.y, (this.x + (k === 'right' ? 1 : -1) + row) % row);
    else if (k === 'up' || k === 'down') move((this.y + (k === 'down' ? 1 : -1) + 5) % 5, this.x);
  },
};

/* ---- which button does what ---- */
const SIGNS = { xbox: { ok: 'A', back: 'B', x: 'X', y: 'Y', lb: 'LB', rb: 'RB', menu: '☰', view: '⧉', click: 'RT' }, playstation: { ok: '✕', back: '○', x: '□', y: '△', lb: 'L1', rb: 'R1', menu: 'Options', view: 'Create', click: 'R2' } };
const signs = () => SIGNS[controllers.at(-1)?.kind] || SIGNS.xbox;
function hints(on) {
  const own = ['home', 'search', 'settings'].includes(state.active), n = signs(); $('#hints')?.remove(); document.body.classList.toggle('with-pad', !!on);
  if (!on || !own || !controllers.length || $('#tour')) return;
  const list = document.body.classList.contains('pointing') ? [['ok', 'Click'], ['up', 'Back to the selection']] : keys.open ? [['ok', 'Type'], ['x', 'Delete'], ['y', 'Space'], ['rb', 'Done'], ['back', 'Close']]
    : state.active === 'settings' ? [['ok', 'Change'], ['back', 'Home'], ['lb', null], ['rb', 'Next tab']] : [['ok', 'Open'], ['back', 'Back'], ['x', 'Save'], ['y', 'Search'], ['lb', null], ['rb', 'Filter']];
  document.body.append(h('div', { id: 'hints', 'aria-hidden': 'true' }, list.map(([k, t]) => h('span', {}, h('b', { class: (n[k] || 'D-pad').length > 1 ? 'long' : '' }, n[k] || 'D-pad'), t))));
}
addEventListener('pointermove', e => { if (Math.abs(e.movementX) + Math.abs(e.movementY) > 6 && document.body.classList.contains('with-pad') && !document.body.classList.contains('pointing')) hints(false); });

function controllerLines(s, toggle) {
  const n = signs(), names = controllers.map(c => c.name).join(' and ');
  const line = (k, own, playing) => h('tr', {}, h('th', { scope: 'row' }, k), h('td', {}, own), h('td', {}, playing));
  return [h('h2', {}, 'Controller'), h('p', {}, 'Works with Xbox, DualShock 4 and DualSense controllers, by cable or Bluetooth. Foyer listens only while its window is in front, so games are never affected.'),
    toggle('Use a controller', !s.controller ? null : names ? names + ' connected' : 'None found. Turn one on, or pair it in Windows’ Bluetooth settings.', 'controller'),
    s.controller && h('table', { class: 'buttons' }, h('thead', {}, h('tr', {}, h('th', {}, 'Button'), h('th', {}, 'In Foyer'), h('th', {}, 'While something plays'))), h('tbody', {},
      line('D-pad or left stick', 'Move around', 'Left and right skip 10 seconds, up and down change the volume'), line(n.ok, 'Open', 'Play or pause'), line(n.back, 'Back', 'Back to Foyer'),
      line(n.x, 'Save', 'Skip the intro or ad'), line(n.y, 'Search', 'Full screen'), line(`${n.lb} and ${n.rb}`, 'Change the filter, or the tab in Settings', 'Previous and next episode'),
      line(n.menu, 'Play or pause', 'Play or pause'), line(n.view, 'Back to what was open', 'Back to Foyer'), line(`Right stick, then ${n.ok} or ${n.click}`, 'Mouse pointer and click', 'Mouse pointer and click, for profiles and sign-in pages')))];
}
