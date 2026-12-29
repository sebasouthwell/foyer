'use strict';
/* Browser extensions: their buttons on the rail, the panel that lists them when there are many, and Settings > Extras. */
const adding = { busy: false, error: '', list: null, found: null, find: '' };
const addingTry = o => { Object.assign(adding, o); drawSettings(); };
const extensionFace = x => x.icon ? h('img', { class: 'mark', src: x.icon, alt: '', draggable: false }) : h('span', { class: 'mark' }, x.short || x.name.slice(0, 2));
const withPanels = () => (state.panels || []).map(extension).filter(Boolean);

/** One button each while there is room; after that, one button for all of them. */
function extensionButtons() {
  const all = withPanels(), buttons = shown().length + 6 + all.length, tight = innerHeight <= 860 ? 50 : 60;
  if (all.length > 3 || all.length > 1 && buttons * tight > innerHeight) {
    const open = all.find(x => x.id === state.panel), label = open ? `Extensions, ${open.name} is open` : 'Extensions';
    return [h('button', { class: 'panel many', 'aria-label': label, title: label, 'aria-pressed': String(!!open || state.panel === 'extensions'), onclick: () => send('panel', { id: 'extensions' }) }, icon('i-extension'))];
  }
  return all.map(x => h('button', { class: 'panel', 'aria-label': `${x.name} panel`, title: `${x.name} panel`, 'aria-pressed': String(state.panel === x.id), onclick: () => send('panel', { id: x.id }) }, extensionFace(x)));
}
addEventListener('resize', () => { clearTimeout(extensionButtons.soon); extensionButtons.soon = setTimeout(drawRail, 150); });

let extensionsKey = '';
function drawExtensions() {
  const box = $('#extensions'), on = state.panel === 'extensions', all = extensions(), key = JSON.stringify([on, state.panels, all.map(x => [x.id, x.state, settings[x.switch]])]);
  if (key === extensionsKey) return;
  extensionsKey = key; box.hidden = !on; if (!on) { box.replaceChildren(); return; }
  const open = withPanels(), rest = all.filter(x => !open.some(o => o.id === x.id) && settings[x.switch]);
  box.replaceChildren(h('header', {}, h('h2', {}, 'Extensions'), h('button', { 'aria-label': 'Close', title: 'Close', onclick: () => send('panel', { id: 'extensions' }) }, icon('i-close'))),
    ...[open.length ? h('div', { class: 'ext-list' }, open.map(x => h('button', { onclick: () => send('panel', { id: x.id }) }, extensionFace(x), h('span', {}, x.name)))) : h('p', {}, 'No extension with a menu is on.'),
      rest.length > 0 && h('p', { class: 'small' }, `Also on, without a menu: ${rest.map(x => x.state === 'On' ? x.name : `${x.name} (${x.state})`).join(', ')}.`),
      h('button', { class: 'btn', onclick: () => { send('panel', { id: 'extensions' }); openSettings('extras'); } }, 'Add or remove')].filter(Boolean));
}

/** What came back from looking: a list from the browsers, one extension, or why not. */
const extensionNews = m => addingTry({ busy: false, error: m.error || '', list: m.list || (m.found || m.error ? adding.list : null), found: m.found || null }) || (m.found || m.error) && $('#settings .import, #settings [role=alert]')?.scrollIntoView({ block: 'nearest' });

function extensionLines(change) {
  const mine = extensions().filter(x => x.added), f = adding.found, find = adding.find.toLowerCase();
  const look = o => { addingTry({ busy: true, error: '', found: null }); send('extensionLook', o); };
  const seek = h('input', { class: 'field', type: 'search', placeholder: 'Find one', 'aria-label': 'Find an extension in the list', value: adding.find, oninput: e => { adding.find = e.target.value; sift(); } });
  const rows = (adding.list || []).map(x => ({ x, row: h('div', { class: 'line' }, extensionFace(x), h('span', { class: 'what' }, x.name, h('small', {}, [`${x.from}, version ${x.version}`, x.have && (x.have === x.version ? 'already added' : `you have ${x.have} here`)].filter(Boolean).join(', '))),
    h('button', { class: 'btn', disabled: adding.busy, 'aria-label': `Look at ${x.name}`, onclick: () => look({ id: x.id }) }, 'Look')) }));
  const sift = () => rows.forEach(r => { r.row.hidden = !r.x.name.toLowerCase().includes(adding.find.toLowerCase()); });
  sift();
  return [h('h2', {}, 'Browser extensions'),
    h('p', {}, 'Use Chrome and Edge extensions inside Foyer. Their menus open beside the page, from the buttons on the left. Some need parts of a full browser and will not work here.'),
    mine.map(x => h('div', { class: 'line' }, extensionFace(x), h('span', { class: 'what' }, x.name, h('small', {}, `Version ${x.version}. ${x.state === 'On' ? x.menu ? 'On' : 'On, it has no menu' : x.state}`)),
      x.state === 'On' && x.menu && h('button', { class: 'btn', onclick: () => send('panel', { id: x.id }) }, state.panel === x.id ? 'Close menu' : 'Open menu'),
      x.state === 'On' && x.options && h('button', { class: 'btn', onclick: () => send('panel', { id: x.id, options: true }) }, 'Its options'),
      h('button', { class: 'btn', title: 'Also deletes what it saved in Foyer', onclick: e => { const b = e.currentTarget; if (b.dataset.sure) return send('extensionRemove', { key: x.key }); b.dataset.sure = 1; b.textContent = 'Press again to remove'; setTimeout(() => { b.textContent = 'Remove'; delete b.dataset.sure; }, 4000); } }, 'Remove'),
      h('input', { type: 'checkbox', class: 'switch', checked: settings[x.switch], 'aria-label': `Use ${x.name}`, title: `Use ${x.name}`, onchange: e => change({ [x.switch]: e.target.checked }) }))),
    f && h('div', { class: 'import' }, h('h3', {}, extensionFace(f), f.name), h('p', {}, `Version ${f.version}, from ${f.from}. ${f.menu ? 'It has a menu.' : 'It has no menu.'}`),
      f.can.length ? [h('p', {}, 'It can:'), h('ul', {}, f.can.map(c => h('li', {}, c)))] : h('p', {}, 'It asks for no access to pages.'),
      h('p', {}, 'Foyer has not checked it. Add it only if you trust who made it. Foyer keeps its own copy, which does not update by itself: add it again for a newer version.'),
      f.have && h('p', {}, `This replaces version ${f.have}.`),
      h('div', { class: 'go' }, h('button', { class: 'btn main', onclick: () => { send('extensionAdd', { id: f.id }); addingTry({ found: null, list: null, find: '' }); } }, f.have ? 'Replace it' : 'Add it'), h('button', { class: 'btn', onclick: () => addingTry({ found: null }) }, 'Cancel'))),
    adding.error && h('p', { role: 'alert' }, adding.error),
    h('div', { class: 'line' }, h('span', { class: 'what' }, 'Add an extension', h('small', {}, 'One you already have in Chrome, Edge or Brave, or a .crx, a .zip or an unpacked folder')),
      h('button', { class: 'btn', disabled: adding.busy, onclick: () => adding.list ? addingTry({ list: null, found: null, find: '' }) : (addingTry({ busy: true, error: '' }), send('extensionList')) }, adding.busy ? 'Looking…' : adding.list ? 'Hide the list' : 'From my browsers'),
      h('button', { class: 'btn', disabled: adding.busy, title: 'A .crx, a .zip, or the manifest.json of a folder', onclick: () => look({}) }, 'Choose a file')),
    adding.list && (adding.list.length ? [adding.list.length > 8 && h('div', { class: 'line' }, seek), rows.map(r => r.row)] : h('p', { role: 'status' }, 'No extensions were found in Chrome, Edge or Brave on this PC.'))];
}
