'use strict';
/* Settings > Look: pick a skin, then change what you like about it. */
const lookSet = o => send('settings', { change: { look: { ...settings.look, ...o } } });
const skinCard = x => {
  const w = h('span', { class: 'swatch' }, h('i'), h('i'), h('i'), h('i'));
  w.style.background = x.night; ['velvet', 'bulb', 'paper'].forEach((k, i) => { w.children[i + 1].style.background = x[k]; });
  return h('button', { role: 'radio', 'aria-checked': String(settings.look.skin === x.id), onclick: () => lookSet({ skin: x.id, night: '', bulb: '', lettering: '', effect: '' }) }, w, h('span', {}, h('strong', {}, x.name), h('small', {}, x.description)));
};
const skinCards = () => h('div', { class: 'skins', role: 'radiogroup', 'aria-label': 'Skin' },
  [{ id: '', name: 'Foyer', description: 'The usual look', night: '#0c2226', velvet: '#1d4a52', bulb: '#ffc65c', paper: '#eef4ee' }, ...(meta.skins || [])].map(skinCard));
const lookFlip = (label, note, key) => h('label', { class: 'line' }, h('span', { class: 'what' }, label, note && h('small', {}, note)), h('input', { type: 'checkbox', class: 'switch', checked: settings.look[key], onchange: e => lookSet({ [key]: e.target.checked }) }));

/* The same skins in a panel beside the page, one press away on the rail. */
let skinsKey = '';
function drawSkins() {
  const box = $('#skins'), on = state.panel === 'skins', key = JSON.stringify([on, settings.look, meta.skins]);
  if (key === skinsKey) return;
  const had = document.activeElement?.closest?.('#skins') && document.activeElement.getAttribute('role') === 'radio'; skinsKey = key; box.hidden = !on; if (!on) { box.replaceChildren(); return; }
  box.replaceChildren(h('header', {}, h('h2', {}, 'Skins'), h('button', { 'aria-label': 'Close', title: 'Close', onclick: () => send('panel', { id: 'skins' }) }, icon('i-close'))),
    skinCards(), lookFlip('Effects', 'They stop while something plays', 'effects'),
    h('button', { class: 'btn', onclick: () => { send('panel', { id: 'skins' }); openSettings('look'); } }, 'Logo, colours and more'));
  if (had) box.querySelector('[aria-checked=true]')?.focus();
}
function lookLines(s) {
  const l = s.look, d = meta.skin, set = lookSet, first = t => t[0].toUpperCase() + t.slice(1);
  const pick = (label, note, key, options) => h('label', { class: 'line' }, h('span', { class: 'what' }, label, note && h('small', {}, note)),
    h('select', { class: 'field', onchange: e => set({ [key]: e.target.value }) }, [['', 'As the skin has it'], ...options.map(o => [o, first(o)])].map(([v, t]) => h('option', { value: v, selected: v === l[key] }, t))));
  const colour = (label, note, key) => h('div', { class: 'line' }, h('span', { class: 'what' }, label, h('small', {}, note)),
    h('input', { type: 'color', value: d.colours[key], 'aria-label': label, onchange: e => set({ [key]: e.target.value }) }), l[key] && h('button', { class: 'btn', onclick: () => set({ [key]: '' }) }, 'Use the skin’s'));
  return [h('h2', {}, 'Look'), h('p', {}, 'A skin changes this window and the phone remote together.'),
    skinCards(),
    h('label', { class: 'line' }, h('span', { class: 'what' }, 'Words of the logo', h('small', {}, 'Also names the window')), h('input', { class: 'field', maxlength: 24, size: 24, value: l.text, placeholder: l.text ? '' : d.text, onchange: e => set({ text: e.target.value }) })),
    pick('Lettering', null, 'lettering', ['plain', 'iron', 'neon', 'marquee', 'broadcast']),
    colour('Background', 'Made darker if text would be hard to read on it', 'night'), colour('Accent', 'The things to press', 'bulb'),
    lookFlip('Effects', 'They stop while something plays', 'effects'), l.effects && pick('Which effect', null, 'effect', ['mist', 'embers', 'dust', 'rain', 'snow', 'lightning', 'sigils', 'glitch', 'shatter']),
    lookFlip('Change the shortcuts too', 'Foyer’s icon and name on the desktop and in the Start menu follow the skin', 'shortcut')];
}
