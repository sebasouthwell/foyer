'use strict';
/* Browser extensions: their buttons on the rail, the panel that lists them when there are many, and Settings > Extras. */
const adding = { busy: false, error: '', list: null, found: null, find: '' };
const addingTry = o => { Object.assign(adding, o); drawSettings(); };
const extensionFace = x => x.icon ? h('img', { class: 'mark', src: x.icon, alt: '', draggable: false }) : h('span', { class: 'mark' }, x.short || x.name.slice(0, 2));
const withPanels = () => (state.panels || []).map(extension).filter(Boolean);

/** One button each while there is room; after that, one button for all of them. */
function extensionButtons() {
  const all = withPanels(), buttons = shown().length + 6 + modulePanels().length + all.length, tight = innerHeight <= 860 ? 50 : 60;
  if (all.length > 3 || all.length > 1 && buttons * tight > innerHeight) {
    const open = all.find(x => x.id === state.panel), label = open ? say`Extensions, ${open.name} is open` : say('Extensions');
    return [h('button', { class: 'panel many', 'aria-label': label, title: label, 'aria-pressed': String(!!open || state.panel === 'extensions'), onclick: () => send('panel', { id: 'extensions' }) }, icon('i-extension'))];
  }
  return all.map(x => h('button', { class: 'panel', 'aria-label': say`${x.name} panel`, title: say`${x.name} panel`, 'aria-pressed': String(state.panel === x.id), onclick: () => send('panel', { id: x.id }) }, extensionFace(x)));
}
addEventListener('resize', () => { clearTimeout(extensionButtons.soon); extensionButtons.soon = setTimeout(drawRail, 150); });

let extensionsKey = '';
function drawExtensions() {
  const box = $('#extensions'), on = state.panel === 'extensions', all = extensions(), key = JSON.stringify([on, state.panels, all.map(x => [x.id, x.state, settings[x.switch]])]);
  if (key === extensionsKey) return;
  extensionsKey = key; box.hidden = !on; if (!on) { box.replaceChildren(); return; }
  const open = withPanels(), rest = all.filter(x => !open.some(o => o.id === x.id) && settings[x.switch]);
  box.replaceChildren(h('header', {}, h('h2', {}, say('Extensions')), h('button', { 'aria-label': say('Close'), title: say('Close'), onclick: () => send('panel', { id: 'extensions' }) }, icon('i-close'))),
    ...[open.length ? h('div', { class: 'ext-list' }, open.map(x => h('button', { onclick: () => send('panel', { id: x.id }) }, extensionFace(x), h('span', {}, x.name)))) : h('p', {}, say('No extension with a menu is on.')),
      rest.length > 0 && h('p', { class: 'small' }, say`Also on, without a menu: ${rest.map(x => x.state === 'On' ? x.name : `${x.name} (${say(x.state)})`).join(', ')}.`),
      h('button', { class: 'btn', onclick: () => { send('panel', { id: 'extensions' }); openSettings('extras'); } }, say('Add or remove'))].filter(Boolean));
}

/** What came back from looking: a list from the browsers, one extension, or why not. */
const extensionNews = m => addingTry({ busy: false, error: m.error || '', list: m.list || (m.found || m.error ? adding.list : null), found: m.found || null }) || (m.found || m.error) && $('#settings .import, #settings [role=alert]')?.scrollIntoView({ block: 'nearest' });

/* Parts of Foyer that are downloaded only when someone wants them. A module may put the offer for one on its own screen too: null once it is here. */
const sized = n => n < 1e6 ? say`${Math.max(1, Math.round(n / 1024))} KB` : say`${(n / 1048576).toLocaleString(locale, { maximumFractionDigits: 1 })} MB`;
const extraButton = x => h('button', { class: 'btn main', disabled: x.getting, onclick: () => send('extraGet', { id: x.id }) }, x.getting ? say('Downloading…') : x.newer ? say`Update to ${x.version}` : say`Get it (${sized(x.size)})`);
const extraOffer = id => { const x = (meta.extras || []).find(x => x.id === id); return x && !x.have ? extraButton(x) : null; };
function extraLines() {
  const all = meta.extras || []; if (!all.length) return [];
  return [h('h2', {}, say('Optional extras')), h('p', {}, say('Made for Foyer, and downloaded from its page on GitHub only when you ask for them.')), ...all.map(x => h('div', { class: 'line' }, h('span', { class: 'what' }, say(x.name), h('small', {}, x.description), x.have && h('small', {}, x.on ? say`Version ${x.have} is here` : say('Close Foyer and open it again to finish.'))),
    (!x.have || x.newer) && extraButton(x), x.have && h('button', { class: 'btn', onclick: () => send('importRemove', { id: '_foyer.' + x.id }) }, say('Remove'))))];
}
function extensionLines(change) {
  const mine = extensions().filter(x => x.added), f = adding.found, find = adding.find.toLowerCase();
  const look = o => { addingTry({ busy: true, error: '', found: null }); send('extensionLook', o); };
  const seek = h('input', { class: 'field', type: 'search', placeholder: say('Find one'), 'aria-label': say('Find an extension in the list'), value: adding.find, oninput: e => { adding.find = e.target.value; sift(); } });
  const rows = (adding.list || []).map(x => ({ x, row: h('div', { class: 'line' }, extensionFace(x), h('span', { class: 'what' }, x.name, h('small', {}, [say`${x.from}, version ${x.version}`, x.have && (x.have === x.version ? say('already added') : say`you have ${x.have} here`)].filter(Boolean).join(', '))),
    h('button', { class: 'btn', disabled: adding.busy, 'aria-label': say`Look at ${x.name}`, onclick: () => look({ id: x.id }) }, say('Look'))) }));
  const sift = () => rows.forEach(r => { r.row.hidden = !r.x.name.toLowerCase().includes(adding.find.toLowerCase()); });
  sift();
  return [h('h2', {}, say('Browser extensions')),
    h('p', {}, say('Use Chrome and Edge extensions inside Foyer. Their menus open beside the page, from the buttons on the left. Some need parts of a full browser and will not work here.')),
    mine.map(x => h('div', { class: 'line' }, extensionFace(x), h('span', { class: 'what' }, x.name, h('small', {}, `${say`Version ${x.version}`}. ${x.state === 'On' ? say(x.menu ? 'On' : 'On, it has no menu') : say(x.state)}`)),
      x.state === 'On' && x.menu && h('button', { class: 'btn', onclick: () => send('panel', { id: x.id }) }, state.panel === x.id ? say('Close menu') : say('Open menu')),
      x.state === 'On' && x.options && h('button', { class: 'btn', onclick: () => send('panel', { id: x.id, options: true }) }, say('Its options')),
      h('button', { class: 'btn', title: say('Also deletes what it saved in Foyer'), onclick: e => { const b = e.currentTarget; if (b.dataset.sure) return send('extensionRemove', { key: x.key }); b.dataset.sure = 1; b.textContent = say('Press again to remove'); setTimeout(() => { b.textContent = say('Remove'); delete b.dataset.sure; }, 4000); } }, say('Remove')),
      h('input', { type: 'checkbox', class: 'switch', checked: settings[x.switch], 'aria-label': say`Use ${x.name}`, title: say`Use ${x.name}`, onchange: e => change({ [x.switch]: e.target.checked }) }))),
    f && h('div', { class: 'import' }, h('h3', {}, extensionFace(f), f.name), h('p', {}, `${say`Version ${f.version}, from ${f.from}.`} ${say(f.menu ? 'It has a menu.' : 'It has no menu.')}`),
      f.can.length ? [h('p', {}, say('It can:')), h('ul', {}, f.can.map(c => h('li', {}, c)))] : h('p', {}, say('It asks for no access to pages.')),
      h('p', {}, say('Foyer has not checked it. Add it only if you trust who made it. Foyer keeps its own copy, which does not update by itself: add it again for a newer version.')),
      f.have && h('p', {}, say`This replaces version ${f.have}.`),
      h('div', { class: 'go' }, h('button', { class: 'btn main', onclick: () => { send('extensionAdd', { id: f.id }); addingTry({ found: null, list: null, find: '' }); } }, f.have ? say('Replace it') : say('Add it')), h('button', { class: 'btn', onclick: () => addingTry({ found: null }) }, say('Cancel')))),
    adding.error && h('p', { role: 'alert' }, adding.error),
    h('div', { class: 'line' }, h('span', { class: 'what' }, say('Add an extension'), h('small', {}, say('One you already have in Chrome, Edge or Brave, or a .crx, a .zip or an unpacked folder'))),
      h('button', { class: 'btn', disabled: adding.busy, onclick: () => adding.list ? addingTry({ list: null, found: null, find: '' }) : (addingTry({ busy: true, error: '' }), send('extensionList')) }, adding.busy ? say('Looking…') : adding.list ? say('Hide the list') : say('From my browsers')),
      h('button', { class: 'btn', disabled: adding.busy, title: say('A .crx, a .zip, or the manifest.json of a folder'), onclick: () => look({}) }, say('Choose a file'))),
    adding.list && (adding.list.length ? [adding.list.length > 8 && h('div', { class: 'line' }, seek), rows.map(r => r.row)] : h('p', { role: 'status' }, say('No extensions were found in Chrome, Edge or Brave on this PC.')))];
}
