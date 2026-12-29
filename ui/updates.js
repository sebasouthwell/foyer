'use strict';
/* Settings > About Foyer: the version, and a newer one from GitHub when there is one. */
let about = null;
const newer = () => about?.found && !about.own ? about.found : null;
const extraNews = () => (meta.importNews || []).length > 0; // something added from GitHub has a newer version
/* The bell beside the window's buttons: only there when something has a newer version. It leads to where that is updated. */
function drawBell() {
  const b = $('#bell'), f = newer(), extra = extraNews(), says = f ? `Foyer ${f.version} is out. See what is new` : 'Something you added has a newer version';
  b.hidden = !f && !extra; if (b.hidden) return;
  b.title = says; b.setAttribute('aria-label', says); b.onclick = () => openSettings(f ? 'about' : 'added');
}
function aboutLines(toggle) {
  if (!about) return [];
  const f = about.found, busy = about.state !== '', can = f?.ready && about.installed && !about.own;
  const says = about.state === 'looking' ? 'Looking for a newer version…' : about.state === 'downloading' ? `Downloading version ${f.version}, ${about.percent}%` : about.state === 'installing' ? 'Closing to finish. Foyer opens again by itself.'
    : about.error || (f ? `Version ${f.version} is out` : about.looked ? `Up to date. Last looked ${new Date(about.looked).toLocaleString([], { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}` : 'Not looked for a newer version yet');
  return [h('h2', {}, 'About Foyer'),
    h('div', { class: 'line' }, h('span', { class: 'what' }, `Version ${about.version}`, h('small', { role: 'status' }, says)),
      f && h('button', { class: 'btn', onclick: () => send('updatePage') }, can ? 'See it on GitHub' : 'Get it from GitHub'),
      can ? h('button', { class: 'btn main', id: 'update', disabled: busy, onclick: () => send('update') }, `Update to ${f.version}`) : h('button', { class: 'btn', disabled: busy, onclick: () => send('updateLook') }, 'Look now')),
    about.state === 'downloading' && h('progress', { max: 100, value: about.percent, 'aria-label': 'Download' }),
    f && !about.own && (meta.imports || []).length > 0 && h('p', {}, 'What you added stays as it is when Foyer is updated.'),
    f && about.own && h('p', {}, 'This copy has parts of your own in it, which the public version does not have. Update it by building it again.'),
    f && !about.own && !about.installed && h('p', {}, 'This copy was built by hand, so it cannot update itself. The installer on GitHub makes one that can.'),
    f?.notes && h('details', { open: can }, h('summary', {}, `What is new in ${f.version}`), h('div', { class: 'notes' }, notes(f.notes))),
    toggle('Look for updates once a day', 'Asks GitHub for the latest version of Foyer and of what you added from there. Nothing is installed until you say so.', 'updates'),
    h('p', { class: 'fine' }, 'Foyer is an independent, unofficial project. It is not affiliated with, endorsed by or connected to any of the services, extensions or companies it names. Names and trademarks belong to their owners, and each service’s own terms apply.')];
}
// Release notes are written in Markdown. Only lists, headings and paragraphs matter here, and all of it stays plain text.
function notes(text) {
  const plain = t => t.replace(/\*\*(.+?)\*\*/g, '$1').replace(/`(.+?)`/g, '$1').replace(/\[(.+?)\]\(.+?\)/g, '$1');
  return text.split(/\r?\n/).filter(l => l.trim()).map(l => /^\s*[-*] /.test(l) ? h('li', {}, plain(l.replace(/^\s*[-*] /, ''))) : /^#+ /.test(l) ? h('h3', {}, plain(l.replace(/^#+ /, ''))) : h('p', {}, plain(l)));
}
