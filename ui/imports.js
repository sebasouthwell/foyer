'use strict';
/* Settings > Add apps and skins: look at a repository or a file, see what is in it, then add it. */
let trying = { url: '', busy: false, error: '', found: null };
const importTry = o => { Object.assign(trying, o); drawSettings(); };
const importLook = url => { importTry({ url, busy: true, error: '', found: null }); send('importLook', { url }); };
const imported = m => importTry({ busy: false, error: m.error || '', found: m.found || null });

function importLines() {
  const list = meta.imports || [], f = trying.found, had = f && list.find(i => i.id === f.id);
  const field = h('input', { class: 'field wide', id: 'importUrl', placeholder: 'https://github.com/name/repository', value: trying.url, spellcheck: 'false', 'aria-label': say('Address of a GitHub repository'),
    oninput: e => { trying.url = e.target.value; }, onkeydown: e => { if (e.key === 'Enter' && field.value.trim()) importLook(field.value.trim()); } });
  return [
    h('p', {}, say('Services, features and skins that other people have made for Foyer, from GitHub or a file on this PC. You see what is in one before it is added.')),
    h('div', { class: 'line' }, field, h('button', { class: 'btn', disabled: trying.busy, onclick: () => field.value.trim() && importLook(field.value.trim()) }, trying.busy ? say('Looking…') : say('Look')),
      h('button', { class: 'btn', disabled: trying.busy, title: say('A .zip, or the foyer.json of a folder'), onclick: () => { importTry({ url: '', busy: true, error: '', found: null }); send('importFile'); } }, say('Choose a file'))),
    trying.error && h('p', { role: 'alert' }, trying.error),
    f && h('div', { class: 'import' }, h('h3', {}, f.from || f.url),
      f.apps.map(a => h('div', { class: 'app' }, h('strong', {}, a.name), h('small', {}, [say(a.program ? 'program' : a.kind === 'skin' ? 'skin' : 'service'), say`version ${a.version}`, a.author && say`by ${a.author}`].filter(Boolean).join(', ')),
        h('p', {}, say(a.description)), h('ul', {}, a.hosts.length > 0 && h('li', {}, say`opens ${andList(a.hosts)}`), a.uses.map(u => h('li', {}, say(u)))))),
      h('p', {}, f.apps.some(a => a.program) ? say('The list above is what its author declares. A program can do anything you can do on this PC, and reach the services you are signed in to, so add it only if you trust them.')
        : f.apps.some(a => a.uses.length) ? say('Its scripts run in pages you may be signed in to. Foyer has not checked them for safety, so add it only if you trust the author.') : f.apps.every(a => a.kind === 'skin') ? say('A skin is only colours, letters and pictures. It cannot run anything.') : say('It has only addresses in it, no scripts or programs.')),
      had && h('p', {}, had.commit === f.commit ? say('You already have this version.') : say`This replaces what you have (${andList(had.apps.map(a => a.name + ' ' + a.version))}).`),
      h('div', { class: 'go' }, h('button', { class: 'btn main', onclick: () => { send('importAdd', { id: f.id, commit: f.commit }); importTry({ url: '', found: null }); } }, had ? say('Replace it') : say('Add it')),
        h('button', { class: 'btn', onclick: () => importTry({ found: null }) }, say('Cancel')))),
    list.map(i => { const news = (meta.importNews || []).filter(n => n.import === i.id), wrong = i.apps.map(a => meta.importTrouble?.[a.id]).filter(Boolean), ready = news.some(n => !n.needs); return h('div', { class: 'line' },
      h('span', { class: 'what' }, andList(i.apps.map(a => a.name + ' ' + a.version)), h('small', {}, say`${i.from || i.url.replace('https://github.com/', '')}. Added ${new Date(i.added).toLocaleDateString(locale)}`),
        news.map(n => h('small', { class: 'news' }, n.needs ? say`${n.app} ${n.version} is out. It needs Foyer ${n.needs}, so update Foyer first` : say`${n.app} ${n.version} is out`)), wrong.map(w => h('small', { class: 'news' }, say`Not in use. ${w}`))),
      i.url && h('button', { class: ready ? 'btn main' : 'btn', onclick: () => importLook(i.url) }, ready ? say('See the new version') : say('Look for a new version')), h('button', { class: 'btn', onclick: () => send('importRemove', { id: i.id }) }, say('Remove'))); }),
    meta.importsRestart && h('p', { role: 'status' }, say('Close Foyer and open it again to finish.')),
  ];
}
