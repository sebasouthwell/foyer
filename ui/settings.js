'use strict';
/* How the Settings screen is laid out: tabs, and a search over all of them. What is in it comes as numbered parts, from app.js
   and from modules; the number decides the tab, so a module needs to know nothing about tabs. */
const setView = { tab: 'services', find: '' };
const TABS = [['services', 'Services', 0], ['look', 'Look', 15], ['playing', 'Playing', 20], ['controller', 'Controller', 45], ['skipping', 'Skipping', 50],
  ['extras', 'Extras', 60], ['watching', 'Search and history', 80], ['phone', 'Phone and control', 110], ['added', 'Apps and skins', 125], ['about', 'About', 126]];
const tabFor = n => TABS.findLast(t => n >= t[2])[0];
// Other words people may look for, by the heading of the section.
const ALSO = { 'Your services': 'login account password icon logo country vpn', Look: 'theme colour color dark skin logo font', 'Screen and sound': 'tv television monitor display speaker audio volume',
  Playing: 'full screen fullscreen', Controller: 'gamepad joystick xbox playstation', 'Browser extensions': 'chrome edge brave addon add-on plugin crx menu popup', Skipping: 'advert intro recap credits', Speed: 'slow fast memory startup', 'What you watch': 'history privacy recent',
  'Phone remote': 'iphone ipad android mobile wifi qr pair', 'Local control': 'api token port script stream deck', 'Add apps and skins': 'github import module extension plugin zip', 'About Foyer': 'update upgrade version release support donate thanks', 'Getting started': 'help tour welcome' };

/** Goes to Settings, on the tab named. */
function openSettings(tab) { setView.find = ''; if (tab) setView.tab = tab; send('screen', { id: 'settings' }); if (state.active === 'settings') drawSettings(); }
/** When Settings opens: where the dot on the rail points, if there is one. */
function settingsOpened() { setView.find = ''; if (newer()) setView.tab = 'about'; else if (extraNews()) setView.tab = 'added'; }

function layOutSettings(parts) {
  const root = $('#settings');
  if (!root.querySelector('.set-body')) {
    const find = h('input', { type: 'search', class: 'field', id: 'setFind', placeholder: 'Search settings', 'aria-label': 'Search settings', spellcheck: 'false', autocomplete: 'off',
      oninput: e => { setView.find = e.target.value; drawSettings(true); }, onkeydown: e => { if (e.key === 'Escape' && setView.find) { e.stopPropagation(); setView.find = ''; drawSettings(true); } } });
    root.replaceChildren(h('header', {}, h('h1', {}, 'Settings'), find), h('nav', { role: 'tablist', 'aria-label': 'Settings', 'aria-orientation': 'vertical' }), h('div', { class: 'set-body', role: 'tabpanel', tabindex: '-1' }));
  }
  const field = $('#setFind'), body = root.querySelector('.set-body'), words = setView.find.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (field.value !== setView.find) field.value = setView.find;
  const all = parts.filter(p => p && p[1]).sort((a, b) => a[0] - b[0]).map(p => ({ tab: tabFor(p[0]), nodes: p.slice(1).flat(3).filter(Boolean) })).filter(p => p.nodes.length);
  const tabs = TABS.filter(t => all.some(p => p.tab === t[0]));
  if (!tabs.some(t => t[0] === setView.tab)) setView.tab = tabs[0][0];
  // Drawn only when they differ, so that the one in use keeps the focus.
  const nav = root.querySelector('nav'), dot = { about: !!newer(), added: extraNews() }, mark = JSON.stringify([tabs, dot, words.length ? '' : setView.tab]);
  if (nav.dataset.mark !== mark) {
    const had = nav.contains(document.activeElement);
    nav.replaceChildren(...tabs.map(([id, name]) => h('button', { role: 'tab', id: 'tab-' + id, 'aria-selected': String(!words.length && id === setView.tab), tabindex: id === setView.tab ? '0' : '-1', onclick: () => setTab(id) }, name, dot[id] && h('i', { class: 'live', title: 'Something new' }))));
    nav.dataset.mark = mark; if (had) nav.querySelector('[tabindex="0"]').focus();
  }
  if (!words.length) { body.replaceChildren(...all.filter(p => p.tab === setView.tab).flatMap(p => p.nodes)); return body; }
  // A section whose heading fits is shown whole; otherwise only its lines that fit, under the heading.
  const out = [], fits = t => words.every(w => t.toLowerCase().includes(w));
  for (const p of all) {
    const sections = []; for (const n of p.nodes) { if (n.tagName === 'H2' || !sections.length) sections.push([]); sections.at(-1).push(n); }
    for (const s of sections) {
      const name = s[0].textContent, about = `${name} ${ALSO[name] || ''}`;
      if (fits(about)) { out.push(...s); continue; }
      const hits = s.slice(1).filter(n => n.tagName !== 'P' && fits(`${about} ${n.textContent}`));
      if (hits.length) out.push(s[0], ...hits);
    }
  }
  body.replaceChildren(...(out.length ? out : [h('p', { class: 'none', role: 'status' }, `Nothing in Settings matches “${setView.find.trim()}”.`)]));
  return body;
}
function setTab(id, by = 0) {
  const open = [...document.querySelectorAll('#settings [role=tab]')].map(b => b.id.slice(4));
  setView.tab = by ? open[(open.indexOf(setView.tab) + by + open.length) % open.length] : id; setView.find = ''; drawSettings(true);
}
document.querySelector('#settings').addEventListener('keydown', e => {
  if (e.target.role !== 'tab' || !['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight'].includes(e.key)) return;
  e.preventDefault(); e.stopPropagation(); setTab('', /Down|Right/.test(e.key) ? 1 : -1); document.querySelector('#settings [aria-selected=true]')?.focus();
});
addEventListener('keydown', e => { if (state.active === 'settings' && e.ctrlKey && e.key.toLowerCase() === 'f') { e.preventDefault(); $('#setFind')?.select(); } });
