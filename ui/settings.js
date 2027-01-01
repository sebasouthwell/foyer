'use strict';
/* How the Settings screen is laid out: tabs, and a search over all of them. What is in it comes as numbered parts, from app.js
   and from modules; the number decides the tab, so a module needs to know nothing about tabs. */
const setView = { tab: 'services', find: '' };
const TABS = [['services', say('Services'), 0], ['look', say('Look'), 15], ['playing', say('Playing'), 20], ['controller', say('Controller'), 45], ['skipping', say('Skipping'), 50],
  ['extras', say('Extras'), 60], ['watching', say('Search and history'), 80], ['phone', say('Phone and control'), 110], ['added', say('Apps and skins'), 125], ['about', say('About'), 126]];
const tabFor = n => TABS.findLast(t => n >= t[2])[0];
// Other words people may look for, by the heading of the section.
const ALSO = Object.fromEntries([
  [say('Your services'), say('login account password icon logo country vpn')],
  [say('Look'), say('theme colour color dark skin logo font')],
  [say('Screen and sound'), say('tv television monitor display speaker audio volume')],
  [say('Playing'), say('full screen fullscreen')],
  [say('Controller'), say('gamepad joystick xbox playstation')],
  [say('Browser extensions'), say('chrome edge brave addon add-on plugin crx menu popup')],
  [say('Skipping'), say('advert intro recap credits')],
  [say('Speed'), say('slow fast memory startup')],
  [say('What you watch'), say('history privacy recent')],
  [say('Phone remote'), say('iphone ipad android mobile wifi qr pair')],
  [say('Local control'), say('api token port script stream deck')],
  [say('Add apps and skins'), say('github import module extension plugin zip')],
  [say('About Foyer'), say('update upgrade version release support donate thanks')],
  [say('Getting started'), say('help tour welcome')],
  [say('Language'), say('english french translate words')],
]);

/** Goes to Settings, on the tab named. */
function openSettings(tab) { setView.find = ''; if (tab) setView.tab = tab; send('screen', { id: 'settings' }); if (state.active === 'settings') drawSettings(); }
/** When Settings opens: where the dot on the rail points, if there is one. */
function settingsOpened() { setView.find = ''; if (newer()) setView.tab = 'about'; else if (extraNewer()) setView.tab = 'extras'; else if (extraNews()) setView.tab = 'added'; }

if (sessionStorage.tab) { setView.tab = sessionStorage.tab; delete sessionStorage.tab; } // after a change of language
const bare = t => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); // so that accents need not be typed
function layOutSettings(parts) {
  const root = $('#settings');
  if (!root.querySelector('.set-body')) {
    const find = h('input', { type: 'search', class: 'field', id: 'setFind', placeholder: say('Search settings'), 'aria-label': say('Search settings'), spellcheck: 'false', autocomplete: 'off',
      oninput: e => { setView.find = e.target.value; drawSettings(true); }, onkeydown: e => { if (e.key === 'Escape' && setView.find) { e.stopPropagation(); setView.find = ''; drawSettings(true); } } });
    root.replaceChildren(h('header', {}, h('h1', {}, say('Settings')), find,
      h('button', { class: 'btn', id: 'setTour', title: say('A quick look at what each part of Foyer does'), onclick: () => send('screen', { id: 'home' }) || startTour() }, say('Welcome tour'))), h('nav', { role: 'tablist', 'aria-label': say('Settings'), 'aria-orientation': 'vertical' }), h('div', { class: 'set-body', role: 'tabpanel', tabindex: '-1' }));
  }
  const field = $('#setFind'), body = root.querySelector('.set-body'), seek = bare(setView.find.trim()).split(/\s+/).filter(Boolean);
  if (field.value !== setView.find) field.value = setView.find;
  const all = parts.filter(p => p && p[1]).sort((a, b) => a[0] - b[0]).map(p => ({ tab: tabFor(p[0]), nodes: p.slice(1).flat(3).filter(Boolean) })).filter(p => p.nodes.length);
  const tabs = TABS.filter(t => all.some(p => p.tab === t[0]));
  if (!tabs.some(t => t[0] === setView.tab)) setView.tab = tabs[0][0];
  // Drawn only when they differ, so that the one in use keeps the focus.
  const nav = root.querySelector('nav'), dot = { about: !!newer(), extras: !!extraNewer(), added: extraNews() }, mark = JSON.stringify([tabs, dot, seek.length ? '' : setView.tab]);
  if (nav.dataset.mark !== mark) {
    const had = nav.contains(document.activeElement);
    nav.replaceChildren(...tabs.map(([id, name]) => h('button', { role: 'tab', id: 'tab-' + id, 'aria-selected': String(!seek.length && id === setView.tab), tabindex: id === setView.tab ? '0' : '-1', onclick: () => setTab(id) }, name, dot[id] && h('i', { class: 'live', title: say('Something new') }))));
    nav.dataset.mark = mark; if (had) nav.querySelector('[tabindex="0"]').focus();
  }
  if (!seek.length) { body.replaceChildren(...all.filter(p => p.tab === setView.tab).flatMap(p => p.nodes)); return body; }
  // A section whose heading fits is shown whole; otherwise only its lines that fit, under the heading.
  const out = [], fits = t => seek.every(w => bare(t).includes(w));
  for (const p of all) {
    const sections = []; for (const n of p.nodes) { if (n.tagName === 'H2' || !sections.length) sections.push([]); sections.at(-1).push(n); }
    for (const s of sections) {
      const name = s[0].textContent, about = `${name} ${ALSO[name] || ''}`;
      if (fits(about)) { out.push(...s); continue; }
      const hits = s.slice(1).filter(n => n.tagName !== 'P' && fits(`${about} ${n.textContent}`));
      if (hits.length) out.push(s[0], ...hits);
    }
  }
  body.replaceChildren(...(out.length ? out : [h('p', { class: 'none', role: 'status' }, say`Nothing in Settings matches “${setView.find.trim()}”.`)]));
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
