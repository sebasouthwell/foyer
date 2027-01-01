'use strict';
/* Settings > About Foyer: the version, and a newer one from GitHub when there is one. */
let about = null;
const newer = () => about?.found && !about.own ? about.found : null;
const extraNews = () => (meta.importNews || []).length > 0; // something added from GitHub has a newer version
const extraNewer = () => (meta.extras || []).find(x => x.newer); // an optional extra that came with an older Foyer
/* The bell beside the window's buttons: only there when something has a newer version. Pressing it says what,
   and pressing that leads to where it is updated. */
function since(date) {
  const day = d => new Date(d.getFullYear(), d.getMonth(), d.getDate()), d = new Date(date), ago = Math.round((day(new Date()) - day(d)) / 864e5);
  return ago <= 0 ? say('today') : ago === 1 ? say('yesterday') : ago < 7 ? say`${ago} days ago` : say`on ${d.toLocaleDateString(locale, { day: 'numeric', month: 'long' })}`;
}
function drawBell() {
  const b = $('#bell'), f = newer(), own = extraNewer(), extra = extraNews(), says = f ? say`Foyer ${f.version} is out` : own ? say`${say(own.name)} ${own.version} is ready` : say('Something you added has a newer version');
  b.hidden = !f && !own && !extra; if (b.hidden) return;
  b.title = says; b.setAttribute('aria-label', says); 
  b.onclick = e => {
    const tab = f || own ? 'about' : 'added';
    if (e.detail === 0) return openSettings(tab); // from the keyboard or a controller, which could not reach the message
    const at = b.getBoundingClientRect(), title = f ? say`Foyer ${f.version} was released ${f.released ? since(f.released) : say('recently')}` : says;
    send('news', { title, text: say(f ? 'See what is new and update' : own ? 'You have an older one. See it and update' : 'See which, and update it'), tab, right: at.right, top: at.bottom + 4 });
  };
}
function aboutLines(toggle) {
  if (!about) return [];
  const f = about.found, busy = about.state !== '', can = f?.ready && about.installed && !about.own;
  const says = about.state === 'looking' ? say('Looking for a newer version…') : about.state === 'downloading' ? say`Downloading version ${f.version}, ${about.percent}%` : about.state === 'installing' ? say('Closing to finish. Foyer opens again by itself.')
    : about.error || (f ? say`Version ${f.version} is out` : about.looked ? say`Up to date. Last looked ${new Date(about.looked).toLocaleString(locale, { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}` : say('Not looked for a newer version yet'));
  return [h('h2', {}, say('About Foyer')),
    h('div', { class: 'line' }, h('span', { class: 'what' }, say`Version ${about.version}`, h('small', { role: 'status' }, says)),
      f && h('button', { class: 'btn', onclick: () => send('updatePage') }, can ? say('See it on GitHub') : say('Get it from GitHub')),
      can ? h('button', { class: 'btn main', id: 'update', disabled: busy, onclick: () => send('update') }, say`Update to ${f.version}`) : h('button', { class: 'btn', disabled: busy, onclick: () => send('updateLook') }, say('Look now'))),
    about.state === 'downloading' && h('progress', { max: 100, value: about.percent, 'aria-label': say('Download') }),
    f && !about.own && (meta.imports || []).length > 0 && h('p', {}, say('What you added stays as it is when Foyer is updated.')),
    f && about.own && h('p', {}, say('This copy has parts of your own in it, which the public version does not have. Update it by building it again.')),
    f && !about.own && !about.installed && h('p', {}, say('This copy was built by hand, so it cannot update itself. The installer on GitHub makes one that can.')),
    f?.notes && h('details', { open: can }, h('summary', {}, say`What is new in ${f.version}`), h('div', { class: 'notes' }, notes(f.notes))),
    ...extraVersions(),
    toggle(say('Look for updates once a day'), say('Asks GitHub for the latest version of Foyer and of what you added from there. Nothing is installed until you say so.'), 'updates'),
    about.support && h('div', { class: 'line' }, h('span', { class: 'what' }, say('Enjoying Foyer?'), h('small', {}, say('It is free. A coffee helps keep it going. Opens in your usual browser.'))), h('button', { class: 'btn', id: 'coffee', onclick: () => send('support') }, icon('i-cup'), say('Buy me a coffee'))),
    h('p', { class: 'fine' }, say('Foyer is an independent, unofficial project. It is not affiliated with, endorsed by or connected to any of the services, extensions or companies it names. Names and trademarks belong to their owners, and each service’s own terms apply.'))];
}
/* What was added to this Foyer, with its own version: the optional extras that are here, and whether anything from elsewhere has a newer one. */
const extraVersions = () => [...(meta.extras || []).filter(x => x.have).map(x => h('div', { class: 'line', 'data-extra': x.id }, h('span', { class: 'what' }, say(x.name), h('small', { role: 'status' }, x.newer ? say`Version ${x.version} is out. You have ${x.have}.` : x.on ? say`Version ${x.have} is here` : say('Close Foyer and open it again to finish.'))), x.newer && extraButton(x))),
  extraNews() && h('div', { class: 'line' }, h('span', { class: 'what' }, say('Something you added has a newer version')), h('button', { class: 'btn', onclick: () => openSettings('added') }, say('See which')))];
// Release notes are written in Markdown. Only lists, headings and paragraphs matter here, and all of it stays plain text.
function notes(text) {
  const plain = t => t.replace(/\*\*(.+?)\*\*/g, '$1').replace(/`(.+?)`/g, '$1').replace(/\[(.+?)\]\(.+?\)/g, '$1');
  return text.split(/\r?\n/).filter(l => l.trim()).map(l => /^\s*[-*] /.test(l) ? h('li', {}, plain(l.replace(/^\s*[-*] /, ''))) : /^#+ /.test(l) ? h('h3', {}, plain(l.replace(/^#+ /, ''))) : h('p', {}, plain(l)));
}
// Anywhere else in Foyer puts the bell's message away.
document.addEventListener('pointerdown', e => { if (!e.target.closest?.('#bell')) send('newsAway'); }, true);
