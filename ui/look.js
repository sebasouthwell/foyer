'use strict';
/* Settings > Look: pick a skin, then change what you like about it. */
const lookSet = o => send('settings', { change: { look: { ...settings.look, ...o } } });
const skinCard = x => {
  const w = h('span', { class: 'swatch' }, h('i'), h('i'), h('i'), h('i'));
  w.style.background = x.night; ['velvet', 'bulb', 'paper'].forEach((k, i) => { w.children[i + 1].style.background = x[k]; });
  return h('button', { role: 'radio', 'aria-checked': String(settings.look.skin === x.id), onclick: () => lookSet({ skin: x.id, night: '', bulb: '', lettering: '', effect: '' }) }, w, h('span', {}, h('strong', {}, x.name), h('small', {}, say(x.description))));
};
const skinCards = () => h('div', { class: 'skins', role: 'radiogroup', 'aria-label': say('Skin') },
  [{ id: '', name: 'Foyer', description: later('The usual look'), night: '#0c2226', velvet: '#1d4a52', bulb: '#ffc65c', paper: '#eef4ee' }, ...(meta.skins || [])].map(skinCard));
const lookFlip = (label, note, key) => h('label', { class: 'line' }, h('span', { class: 'what' }, label, note && h('small', {}, note)), h('input', { type: 'checkbox', class: 'switch', checked: settings.look[key], onchange: e => lookSet({ [key]: e.target.checked }) }));

/* The same skins in a panel beside the page, one press away on the rail. */
let skinsKey = '';
function drawSkins() {
  const box = $('#skins'), on = state.panel === 'skins', key = JSON.stringify([on, settings.look, meta.skins]);
  if (key === skinsKey) return;
  const had = document.activeElement?.closest?.('#skins') && document.activeElement.getAttribute('role') === 'radio'; skinsKey = key; box.hidden = !on; if (!on) { box.replaceChildren(); return; }
  box.replaceChildren(h('header', {}, h('h2', {}, say('Skins')), h('button', { 'aria-label': say('Close'), title: say('Close'), onclick: () => send('panel', { id: 'skins' }) }, icon('i-close'))),
    skinCards(), lookFlip(say('Effects'), say('They stop while something plays'), 'effects'),
    h('button', { class: 'btn', onclick: () => { send('panel', { id: 'skins' }); openSettings('look'); } }, say('Logo, colours and more')));
  if (had) box.querySelector('[aria-checked=true]')?.focus();
}
// The kinds of lettering and effect, for the word lists.
[later('Plain'), later('Iron'), later('Neon'), later('Marquee'), later('Broadcast'), later('Mist'), later('Embers'), later('Dust'), later('Rain'), later('Snow'), later('Lightning'), later('Sigils'), later('Glitch'), later('Shatter')];
function lookLines(s) {
  const l = s.look, d = meta.skin, set = lookSet, first = t => t[0].toUpperCase() + t.slice(1);
  const pick = (label, note, key, options) => h('label', { class: 'line' }, h('span', { class: 'what' }, label, note && h('small', {}, note)),
    h('select', { class: 'field', onchange: e => set({ [key]: e.target.value }) }, [['', say('As the skin has it')], ...options.map(o => [o, say(first(o))])].map(([v, t]) => h('option', { value: v, selected: v === l[key] }, t))));
  const colour = (label, note, key) => h('div', { class: 'line' }, h('span', { class: 'what' }, label, h('small', {}, note)),
    h('input', { type: 'color', value: d.colours[key], 'aria-label': label, onchange: e => set({ [key]: e.target.value }) }), l[key] && h('button', { class: 'btn', onclick: () => set({ [key]: '' }) }, say('Use the skin’s')));
  return [h('h2', {}, say('Look')), h('p', {}, say('A skin changes this window and the phone remote together.')),
    skinCards(),
    h('label', { class: 'line' }, h('span', { class: 'what' }, say('Words of the logo'), h('small', {}, say('Also names the window'))), h('input', { class: 'field', maxlength: 24, size: 24, value: l.text, placeholder: l.text ? '' : d.text, onchange: e => set({ text: e.target.value }) })),
    pick(say('Lettering'), null, 'lettering', ['plain', 'iron', 'neon', 'marquee', 'broadcast']),
    colour(say('Background'), say('Made darker if text would be hard to read on it'), 'night'), colour(say('Accent'), say('The things to press'), 'bulb'),
    lookFlip(say('Effects'), say('They stop while something plays'), 'effects'), l.effects && pick(say('Which effect'), null, 'effect', ['mist', 'embers', 'dust', 'rain', 'snow', 'lightning', 'sigils', 'glitch', 'shatter']),
    lookFlip(say('Change the shortcuts too'), say('Foyer’s icon and name on the desktop and in the Start menu follow the skin'), 'shortcut')];
}
