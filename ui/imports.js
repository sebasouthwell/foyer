'use strict';
/* Settings > Add apps and skins: look at a repository or a file, see what is in it, then add it. */
let trying = { url: '', busy: false, error: '', found: null };
const importTry = o => { Object.assign(trying, o); drawSettings(); };
const importLook = url => { importTry({ url, busy: true, error: '', found: null }); send('importLook', { url }); };
const imported = m => importTry({ busy: false, error: m.error || '', found: m.found || null });
const andList = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a.at(-1);

function importLines() {
  const list = meta.imports || [], f = trying.found, had = f && list.find(i => i.id === f.id);
  const field = h('input', { class: 'field wide', id: 'importUrl', placeholder: 'https://github.com/name/repository', value: trying.url, spellcheck: 'false', 'aria-label': 'Address of a GitHub repository',
    oninput: e => { trying.url = e.target.value; }, onkeydown: e => { if (e.key === 'Enter' && field.value.trim()) importLook(field.value.trim()); } });
  return [
    h('p', {}, 'Services, features and skins that other people have made for Foyer, from GitHub or a file on this PC. You see what is in one before it is added.'),
    h('div', { class: 'line' }, field, h('button', { class: 'btn', disabled: trying.busy, onclick: () => field.value.trim() && importLook(field.value.trim()) }, trying.busy ? 'Looking…' : 'Look'),
      h('button', { class: 'btn', disabled: trying.busy, title: 'A .zip, or the foyer.json of a folder', onclick: () => { importTry({ url: '', busy: true, error: '', found: null }); send('importFile'); } }, 'Choose a file')),
    trying.error && h('p', { role: 'alert' }, trying.error),
    f && h('div', { class: 'import' }, h('h3', {}, f.from || f.url),
      f.apps.map(a => h('div', { class: 'app' }, h('strong', {}, a.name), h('small', {}, [a.program ? 'program' : a.kind === 'skin' ? 'skin' : 'service', 'version ' + a.version, a.author && 'by ' + a.author].filter(Boolean).join(', ')),
        h('p', {}, a.description), h('ul', {}, a.hosts.length > 0 && h('li', {}, 'opens ' + andList(a.hosts)), a.uses.map(u => h('li', {}, u))))),
      h('p', {}, f.apps.some(a => a.program) ? 'The list above is what its author declares. A program can do anything you can do on this PC, and reach the services you are signed in to, so add it only if you trust them.'
        : f.apps.some(a => a.uses.length) ? 'Its scripts run in pages you may be signed in to. Foyer has not checked them for safety, so add it only if you trust the author.' : f.apps.every(a => a.kind === 'skin') ? 'A skin is only colours, letters and pictures. It cannot run anything.' : 'It has only addresses in it, no scripts or programs.'),
      had && h('p', {}, had.commit === f.commit ? 'You already have this version.' : `This replaces what you have (${andList(had.apps.map(a => a.name + ' ' + a.version))}).`),
      h('div', { class: 'go' }, h('button', { class: 'btn main', onclick: () => { send('importAdd', { id: f.id, commit: f.commit }); importTry({ url: '', found: null }); } }, had ? 'Replace it' : 'Add it'),
        h('button', { class: 'btn', onclick: () => importTry({ found: null }) }, 'Cancel'))),
    list.map(i => { const news = (meta.importNews || []).filter(n => n.import === i.id), wrong = i.apps.map(a => meta.importTrouble?.[a.id]).filter(Boolean), ready = news.some(n => !n.needs); return h('div', { class: 'line' },
      h('span', { class: 'what' }, andList(i.apps.map(a => a.name + ' ' + a.version)), h('small', {}, `${i.from || i.url.replace('https://github.com/', '')}. Added ${new Date(i.added).toLocaleDateString('en-GB')}`),
        news.map(n => h('small', { class: 'news' }, `${n.app} ${n.version} is out${n.needs ? `. It needs Foyer ${n.needs}, so update Foyer first` : ''}`)), wrong.map(w => h('small', { class: 'news' }, `Not in use. ${w}`))),
      i.url && h('button', { class: ready ? 'btn main' : 'btn', onclick: () => importLook(i.url) }, ready ? 'See the new version' : 'Look for a new version'), h('button', { class: 'btn', onclick: () => send('importRemove', { id: i.id }) }, 'Remove')); }),
    meta.importsRestart && h('p', { role: 'status' }, 'Close Foyer and open it again to finish.'),
  ];
}
