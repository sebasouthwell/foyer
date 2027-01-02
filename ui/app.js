'use strict';
const $ = s => document.querySelector(s);
const send = (type, o = {}) => window.chrome.webview.postMessage({ type, ...o });
// All text goes in as text nodes: titles come from the network.
const h = (tag, props = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'class') e.className = v;
    else if (k in e && typeof v !== 'string') e[k] = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...kids.flat().filter(x => x != null && x !== false));
  return e;
};
const icon = id => {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const u = document.createElementNS('http://www.w3.org/2000/svg', 'use');
  u.setAttribute('href', '#' + id); s.append(u); s.setAttribute('aria-hidden', 'true');
  return s;
};

let settings = null, services = [], meta = {}, library = { favourites: [], recent: [] };
let state = { active: 'home', tabs: [], open: [] }, player = null;
let kind = 'all', only = '', lit = null, litEl = null, popular = {}, results = null, searchError = null, searching = false;

const service = id => services.find(s => s.id === id);
const shown = () => services.filter(s => !settings.hidden.includes(s.id));
// In Settings: press the icon to choose another picture for it.
const iconButton = s => h('button', { class: 'pick', title: say('Choose another icon'), 'aria-label': say`Choose another icon for ${s.name}`, onclick: () => send('iconPick', { id: s.id }) }, logo(s));
const logo = s => {
  if (!s.icon) return h('span', { class: 'logo' }, s.name[0]);
  const i = h('img', { class: 'logo', alt: '', draggable: false, src: s.icon });
  if (s.iconBack) i.style.background = s.iconBack;
  i.addEventListener('error', () => i.replaceWith(h('span', { class: 'logo' }, s.name[0])), { once: true });
  return i;
};
const within = id => !meta.only || meta.only.includes(id) || !!service(id)?.module; // fewer than all while something narrows them, such as watching together
const offersOf = i => (i.offers || []).filter(o => within(o.service));
const streams = () => shown().filter(s => !s.module && !s.paste && within(s.id)); // those in the film catalogue
const tell = (id, act, o = {}) => send('module', { ...o, id, act }); // to a module's own C#
const status = id => meta.modules?.[id] || {};
/* Browser extensions, as their modules describe them. */
const extension = id => status(id).extension ? { id, ...status(id) } : null;
const extensions = () => Object.keys(meta.modules || {}).map(extension).filter(Boolean);
const country = countryName;
// The catalogue's genres, which come in English, for the word lists: later('History'), later('Music & Musical'), later('Made in Europe'), later('Animation'), later('Crime'), later('Drama'), later('Kids & Family'), later('Science-Fiction'), later('Sport'), later('Comedy'), later('Fantasy'), later('Horror'), later('Mystery & Thriller'), later('Romance'), later('War & Military'), later('Western'), later('Reality TV'), later('Action & Adventure'), later('Documentary')
const picture = u => u?.startsWith('/') ? 'https://foyer-pictures.example' + u : u; // these only a module can fetch
const saved = item => library.favourites.some(f => f.key === item.key);

const modulePanels = () => [...modules.values()].filter(m => m.panel && meta.modules?.[m.id] && m.panel.on());
const ownPanel = id => ['phone', 'skins', 'extensions'].includes(id) || !!modules.get(id)?.panel; // the panels Foyer draws itself
/* Who is there and what they are doing, while people watch together. */
let pillKey = '';
function drawPill() {
  const [id, p] = [...modules].map(([id, m]) => [id, m.pill?.()]).filter(x => x[1]).sort((a, b) => !!b[1].first - !!a[1].first)[0] || [], key = JSON.stringify([p, state.panel === id]); if (key === pillKey) return; pillKey = key;
  const b = $('#pill'); b.hidden = !p; if (!p) return;
  b.replaceChildren(h('span', { class: 'faces' }, p.people.slice(0, 3).map(n => h('i', {}, [...n][0].toUpperCase()))), h('span', { class: 'says' }, p.text), p.news && h('span', { class: 'live' }) || '');
  b.classList.toggle('wait', !!p.wait); b.title = p.text; b.setAttribute('aria-label', p.news ? say`${p.text}. New messages` : p.text); b.setAttribute('aria-pressed', String(state.panel === id)); b.onclick = () => modules.get(id).pressed();
}
function drawModulePanels() {
  drawPill();
  for (const m of modules.values()) if (m.panel) {
    let box = $('#side-' + m.id); if (!box) $('#skins').after(box = h('aside', { id: 'side-' + m.id, class: 'own-panel', 'aria-label': m.panel.label(), hidden: true }));
    const open = state.panel === m.id; box.hidden = !open; m.panel.draw(box, open);
  }
}

/* ---- rail, bar, tabs ---- */
function drawRail() {
  const at = (id, label, inner, act, live) => h('button', { 'data-place': id,
    'aria-label': label, title: label, 'aria-current': state.active === id && 'page', onclick: act }, inner, live && h('span', { class: 'live' }));
  $('#rail').replaceChildren(...[
    at('home', say('Home (Ctrl+H)'), icon('i-home'), () => { clearSearch(); send('screen', { id: 'home' }); }),
    ...shown().map((s, i) => at(s.id, `${s.name} (Ctrl+${i + 1})`, logo(s),
      // Pressing the service you are already in takes you to its front page.
      () => send(state.active === s.id ? 'serviceHome' : 'service', { id: s.id }), state.open.includes(s.id))),
    at('web', say`Browser (Ctrl+${shown().length + 1})`, icon('i-web'), () => send('web'), state.tabs.length > 0),
    h('span', { class: 'gap' }),
    extensionButtons(),
    ...modulePanels().map(m => h('button', { class: 'side', 'data-side': m.id, 'aria-label': m.panel.label(), title: m.panel.label(), 'aria-pressed': String(state.panel === m.id), onclick: () => send('panel', { id: m.id }) }, icon(m.panel.icon), m.panel.live() && h('span', { class: 'live' }))),
    h('button', { class: 'look', 'aria-label': say('Skins'), title: say('Skins'), 'aria-pressed': String(state.panel === 'skins'), onclick: () => send('panel', { id: 'skins' }) }, icon('i-look')),
    h('button', { class: 'phone', 'aria-label': say('Phone remote'), title: say('Phone remote'), 'aria-pressed': String(state.panel === 'phone'), onclick: () => send('panel', { id: 'phone' }) }, icon('i-phone')),
    at('settings', newer() ? say`Settings, version ${newer().version} is out` : say(extraNews() || extraNewer() ? 'Settings, something you added has a newer version' : 'Settings'), icon('i-gear'), () => send('screen', { id: 'settings' }), !!newer() || extraNews() || !!extraNewer())].flat());
  $('#rail').style.setProperty('--n', $('#rail').querySelectorAll('button').length);
}
function drawBar() {
  const own = ['home', 'search', 'settings'].includes(state.active);
  $('[data-act=back]').disabled = own ? !state.returnTo : !state.canBack;
  $('[data-act=back]').title = own && state.returnTo ? say`Back to ${state.returnTo}` : say('Back');
  $('[data-act=forward]').disabled = own || !state.canForward;
  $('[data-act=reload]').disabled = own;
  $('#save').hidden = own;
  $('#options').hidden = own;
  $('#options').setAttribute('aria-pressed', String(!!settings.options));
  $('#main').style.right = ownPanel(state.panel) ? '340px' : own && extension(state.panel) ? extension(state.panel).width + 'px' : ''; // pages are resized by the window
  document.body.classList.toggle('loading', !!state.loading && !own);
  drawStrip(own);
  const q = $('#q');
  if (document.activeElement !== q) q.value = state.active === 'web' ? state.url || '' : state.active === 'search' ? q.value : '';
  q.placeholder = own || state.active === 'web' ? say('Search films, TV shows or the web') : say`${service(state.active)?.name || ''}: search everything`;
  $('#clear').hidden = !q.value;
  $('#tabs').hidden = state.active !== 'web';
  $('#tabs').replaceChildren(...state.tabs.map(t => h('div', { class: 'tab' + (t.id === state.tab ? ' on' : ''),
      onauxclick: e => e.button === 1 && send('closeTab', { id: t.id }) },
    h('button', { class: 'name', title: t.title, onclick: () => send('tab', { id: t.id }) },
      t.icon ? h('img', { src: t.icon, alt: '' }) : null, h('span', {}, t.title || say('New tab')), t.audio ? icon('i-sound') : null),
    h('button', { class: 'x', 'aria-label': say('Close tab'), onclick: () => send('closeTab', { id: t.id }) }, icon('i-close')))),
    h('button', { 'aria-label': say('New tab'), title: say('New tab (Ctrl+T)'), onclick: () => send('newTab') }, icon('i-plus')));
}
/* where Foyer shows and plays */
let outputs = null;
function outputSelect(what, wide) {
  const pick = e => send('output', { [what]: e.target.value }), label = say(what === 'screen' ? 'Screen' : 'Sound output');
  return h('select', { class: 'field' + (wide ? '' : ' slim'), 'aria-label': label, title: label, onchange: pick },
    what === 'sound' && h('option', { value: '', selected: outputs.automatic }, wide && outputs.usual ? say`Same as Windows, now ${outputs.usual.replace(/ \(.*\)$/, '')}` : say('Same as Windows')),
    outputs[what + 's'].map(o => h('option', { value: o.id, selected: o.current }, wide ? o.name : o.name.replace(/ \(.*\)$/, ''))));
}
let stripKey = '';
function drawStrip(own) {
  const show = settings.options && !own, svc = service(state.active);
  $('#strip').hidden = !show; document.body.classList.toggle('with-strip', show);
  const key = JSON.stringify([show, svc?.id, state.panel, state.panels, settings.skipAds, settings.skipIntros, settings.nextEpisode, extensions().map(x => [x.state, settings[x.switch]]), outputs]);
  if (key === stripKey) return;
  stripKey = key;
  const sw = (text, k, title) => h('label', { title }, h('input', { type: 'checkbox', class: 'switch', checked: settings[k],
    onchange: e => send('settings', { change: { [k]: e.target.checked } }) }), text);
  $('#strip').replaceChildren(...[
    sw(say('Skip ads'), 'skipAds', say('Presses “Skip ad” when the service offers it')), sw(say('Skip intros'), 'skipIntros'), sw(say('Next episode'), 'nextEpisode', say('Presses “Next episode” at the end')),
    svc && extensions().filter(x => x.on.includes(svc.id)).flatMap(x => [sw(x.name, x.switch, x.note && say(x.note)), (state.panels || []).includes(x.id) && h('button', { class: 'btn', onclick: () => send('panel', { id: x.id }) }, state.panel === x.id ? say`Close ${x.name} panel` : x.button)]),
    outputs && h('span', { class: 'outputs' }, outputs.screens.length > 1 && h('label', {}, say('Screen'), outputSelect('screen')), h('label', {}, say('Sound'), outputSelect('sound'))),
  ].flat().filter(Boolean));
}
const clock = s => { s = Math.max(0, Math.floor(s)); const m = Math.floor(s / 60) % 60, hr = Math.floor(s / 3600);
  return (hr ? hr + ':' + String(m).padStart(2, '0') : m) + ':' + String(s % 60).padStart(2, '0'); };
function drawPlayer() {
  // Ignore the silent preview loops services run behind their menus.
  const real = player && (player.duration == null || player.duration > 90 || player.begun || player.playing);
  $('#transport').hidden = !real;
  if (!real) return;
  $('#toggle use').setAttribute('href', player.playing ? '#i-pause' : '#i-play');
  $('#toggle').setAttribute('aria-label', say(player.playing ? 'Pause' : 'Play'));
  $('#rate').textContent = +player.rate.toFixed(2) + '×';
  $('#skip').hidden = !player.canSkip; $('#rate').hidden = !!player.audioOnly && !player.canRate;
  const ep = player.episode; $('#previous').hidden = !ep; $('#next').hidden = !ep; $('#previous').disabled = !ep?.previous; $('#next').disabled = !ep?.next; $('#episode').hidden = !ep;
  const parts = ep && partsOf({ kind: ep.kind }); $('#previous').title = parts ? parts.previous() : say('Previous episode'); $('#next').title = parts ? parts.next() : say('Next episode'); for (const b of [$('#previous'), $('#next')]) b.setAttribute('aria-label', b.title);
  if (parts) $('#episode').textContent = $('#episode').title = ep.title || parts.title(ep);
  else if (ep) { $('#episode').textContent = `S${ep.season} E${ep.number}` + (ep.title ? ` ${ep.title}` : ''); $('#episode').title = ep.title ? say`${ep.show}, season ${ep.season}, episode ${ep.number}: ${ep.title}` : say`${ep.show}, season ${ep.season}, episode ${ep.number}`; }
  $('#time').textContent = player.duration ? say`${clock(player.position)} of ${clock(player.duration)}` : clock(player.position);
}

/* ---- stage ---- */
let chosen = ''; // a title that a link asked for, which stays on stage though it may be in no row
let artTurn = 0, picked = false; // picked: the person chose what is on stage, so results arriving must not move it
function light(item, el) {
  if (!item) return;
  litEl?.classList.remove('lit');
  litEl = el || null; litEl?.classList.add('lit');
  const same = lit?.key === item.key;
  if (!same && hasEpisodes(item)) send('soon', { key: item.key }); // so that its episodes are ready when asked for
  lit = item; skin.follow(item);
  if (!same) {
    let src = picture(item.backdrop || item.poster), soft = !item.backdrop; const turn = ++artTurn;
    const swap = () => {
      if (turn !== artTurn) return;
      const next = $('.art:not(.on)') || $('#artA'), old = $('.art.on');
      next.style.backgroundImage = src ? `url("${src.replace(/["\\\n]/g, encodeURIComponent)}")` : 'none';
      next.classList.toggle('soft', soft);
      next.classList.add('on'); old?.classList.remove('on');
    };
    if (src) {
      const i = new Image(); let ready = false; i.onload = () => { ready = true; swap(); };
      i.onerror = () => { if (!soft && item.poster) { soft = true; i.src = src = picture(item.poster); } }; // no wide picture after all
      i.src = src;
      // Never leave one title's artwork behind another's name while the new picture loads.
      setTimeout(() => { if (turn === artTurn && !ready) $('.art.on')?.classList.remove('on'); }, 150);
    } else swap();
  }
  drawCard();
}
const left = i => { const m = Math.max(1, Math.round((i.duration - i.position) / 60)); return m < 90 ? say`${m} min left` : many(Math.round(m / 60), '{0} hour left', '{0} hours left'); };
/* What was watched before, from the recent list: a title found by searching does not carry it itself. */
function begun(i) {
  if (i.kind !== 'film' && i.kind !== 'tv') return null;
  const r = library.recent.find(r => r.key === i.key);
  if (!r || !offersOf(i).some(o => o.service === r.lastService)) return null;
  const part = r.position > 30 && r.duration && r.position / r.duration < .93;
  return part || i.kind === 'tv' ? { item: { ...r, offers: i.offers, region: i.region }, service: service(r.lastService), left: part ? left(r) : null } : null;
}
/* The description shows whole lines only, and scrolls when there is more of it. */
function fitText() {
  const p = $('#card p'); if (!p) return;
  p.style.height = ''; const line = parseFloat(getComputedStyle(p).lineHeight), whole = Math.max(1, Math.floor((p.clientHeight + 1) / line));
  p.style.height = whole * line + 'px'; const more = p.scrollHeight > p.clientHeight + 2;
  if (more) p.tabIndex = 0; else p.removeAttribute('tabindex');
}
addEventListener('resize', fitText); document.fonts.ready.then(fitText);
function drawCard() {
  const i = lit, before = $('#card').dataset.key === i?.key ? $('#card p')?.scrollTop : 0;
  if (!i) { $('#card').replaceChildren(); return; }
  let was;
  const facts = ownKind(i.kind)?.facts(i) || [say(i.kind === 'film' ? 'Film' : i.kind === 'tv' ? 'TV show' : 'Saved page'), i.year,
    i.kind === 'tv' && i.seasons ? many(i.seasons, '{0} season', '{0} seasons') : null,
    i.runtime ? (i.kind === 'tv' ? say`${i.runtime} min episodes` : say`${i.runtime} min`) : null, i.age ? say`Rated ${i.age}` : null,
    i.score ? `IMDb ${i.score.toFixed(1)}` : null, i.genres?.length ? i.genres.slice(0, 2).map(g => say(g)).join(', ') : null].filter(Boolean);
  $('#card').replaceChildren(
    h('h1', {}, i.title), h('div', { class: 'facts' }, facts.map(f => h('span', {}, String(f)))), i.text ? h('p', {}, i.text) : '',
    h('div', { class: 'go' },
      (was = begun(i)) && h('button', { class: 'btn main', onclick: () => send('open', { item: was.item, service: was.service.id, play: true }) }, icon('i-play'), was.left ? say`Resume on ${was.service.name}` : say`Continue on ${was.service.name}`, was.left && h('small', {}, was.left)),
      offersOf(i).length
        ? offersOf(i).map((o, n) => h('button', { class: 'btn' + (n || was ? '' : ' main'), onclick: () => open(i, o.service) }, logo(service(o.service)), o.via ? say`${service(o.service).name} with ${o.via}` : service(o.service).name))
        : i.kind === 'page' ? h('button', { class: 'btn main', onclick: () => open(i) }, say('Open page')) : h('span', { class: 'away' }, say`Not on your services in ${country(settings.region)}`),
      hasEpisodes(i) && h('button', { class: 'btn', 'aria-pressed': String(epi?.item.key === i.key), onclick: () => epi?.item.key === i.key ? closeEpisodes() : showEpisodes(i) }, icon('i-list'), epi?.item.key === i.key ? partsOf(i)?.hide() ?? say('Hide episodes') : partsOf(i)?.name() ?? say('Episodes')),
      h('button', { class: 'btn' + (saved(i) ? ' on' : ''), onclick: () => send('favourite', { item: i }) }, icon('i-heart'), saved(i) ? say('Saved') : say('Save')), ['film', 'tv'].includes(i.kind) && fromModules('titleButtons', i)));
  $('#card').dataset.key = i.key; fitText(); if (before) $('#card p').scrollTop = before;
}
// With a service filter on, a title opens there; otherwise where it was last watched, then the first service that has it.
const best = item => { const on = id => id && offersOf(item).some(o => o.service === id); return on(only) ? only : on(item.lastService) ? item.lastService : offersOf(item)[0]?.service; };
let padPress = false; // pressed from the phone's pad, which has no second button for Play, so it plays at once
const open = (item, s) => send('open', { item, service: s || best(item), play: padPress || item.kind === 'film' });

/* ---- episodes ---- */
const hasEpisodes = i => i.kind === 'tv' && /^ts\d+$/.test(i.key) || !!partsOf(i);
let epi = null; // the show whose episodes are listed in place of the shelves
function showEpisodes(item) { epi = { item, seasons: null }; send('episodes', { key: item.key }); drawCard(); drawShelves(); $('#shelves').scrollTop = 0; }
function closeEpisodes() { epi = null; picked = true; drawShelves(); }
function episodeList() {
  const { item, seasons, error } = epi, p = partsOf(item), back = h('button', { class: 'btn', onclick: closeEpisodes }, icon('i-back'), say('Back to titles'));
  if (!seasons) return h('section', { class: 'shelf' }, h('header', {}, h('h2', {}, item.title), back), h('p', { class: 'note' }, error || (p ? p.finding() : say('Finding the episodes…'))));
  if (!seasons.length) return h('section', { class: 'shelf' }, h('header', {}, h('h2', {}, item.title), back), h('p', { class: 'note' }, p ? p.none() : say('The catalogue has no episode list for this show. Use the buttons above to open it.')));
  const now = seasons[epi.at] || seasons[0], label = s => s.number ? say`Season ${s.number}` : s.title || (p ? p.name() : say('Specials'));
  const whole = o => service(o.service)?.wholeShow;
  const go = (e, o) => send('open', { item, service: o.service, episode: e.id, play: true });
  const here = e => item.episode ? item.episode === e.id : item.resumeUrl && e.offers.some(o => !whole(o) && item.resumeUrl.startsWith(o.url.split('?')[0]) && !o.url.includes('gti='));
  const first = e => e.offers.find(o => o.service === item.lastService && !whole(o)) || e.offers.find(o => !whole(o)) || e.offers[0];
  return h('section', { class: 'shelf episodes' }, h('header', {}, h('h2', {}, item.title), back,
      seasons.length > 1 && h('select', { class: 'field', 'aria-label': p ? p.group() : say('Season'), onchange: e => { epi.at = +e.target.value; drawShelves(); $('#shelves').scrollTop = 0; } },
        seasons.map((s, n) => h('option', { value: n, selected: s === now }, `${label(s)}, ${p ? p.count(s.episodes.length) : many(s.episodes.length, '{0} episode', '{0} episodes')}`)))),
    h('ol', {}, now.episodes.map(e => { const f = first(e); return h('li', { class: here(e) ? 'here' : '' },
      h('button', { class: 'ep', disabled: !f, onclick: () => go(e, f) }, h('span', { class: 'num' }, String(e.number)),
        h('span', { class: 'about' }, h('strong', {}, e.title || (p ? p.title(e) : say`Episode ${e.number}`)), h('small', {}, [partDone(e), here(e) && (p ? p.here() : say('You were watching this')), !f && say('Not on your services')].filter(Boolean).join(', ')), e.text && h('span', { class: 'text' }, e.text))),
      !p && h('span', { class: 'on' }, e.offers.map(o => h('button', { title: say`Play on ${service(o.service).name}`, 'aria-label': say`Play episode ${e.number} on ${service(o.service).name}`, onclick: () => go(e, o) }, logo(service(o.service)))))); })));
}
/* ---- shelves ---- */
let dwell;
const longWord = t => { const n = Math.max(...t.split(/[\s-]+/).map(w => w.length)); return n > 11 ? ' longest' : n > 8 ? ' long' : ''; }; // so that no word on a cover is cut off
function tile(item, recent) {
  const el = h('div', { class: 'title' }); skin.bind(el, item);
  const first = offersOf(item).length ? service(best(item)) : null;
  const poster = h('button', { class: 'poster', 'aria-label': hasEpisodes(item) ? partsOf(item)?.of(item) ?? say`Episodes of ${item.title}` : first ? say`Open ${item.title} on ${first.name}` : say`Open ${item.title}`,
    // A show opens its episodes; the service buttons go straight to the service.
    onclick: () => { if (!hasEpisodes(item)) return open(item); clearTimeout(dwell); picked = true; light(item, el); showEpisodes(item); }, onfocus: () => { clearTimeout(dwell); picked = true; light(item, el); } }, h('span', { class: 'fallback' }, item.title));
  if (item.poster) {
    const img = h('img', { alt: '', loading: 'lazy', draggable: false, src: picture(item.poster) });
    img.addEventListener('error', () => img.remove(), { once: true });
    img.style.position = 'relative'; poster.append(img);
    if (ownKind(item.kind)?.lettering) poster.append(h('span', { class: 'words' + longWord(item.title) }, h('strong', {}, item.title), item.author && h('small', {}, item.author)));
  }
  if ((recent || ownKind(item.kind)) && item.position && item.duration) {
    const bar = h('span', { class: 'seen' }); bar.style.setProperty('--at', Math.min(1, item.position / item.duration)); poster.append(bar);
  }
  el.append(poster, h('div', { class: 'under' },
    offersOf(item).map(o => service(o.service)).filter(Boolean).map(s =>
      h('button', { 'aria-label': say`Open on ${s.name}`, title: say`Open on ${s.name}`, onclick: () => open(item, s.id) }, logo(s))),
    h('small', {}, item.kind === 'page' ? say('Saved page') : ownKind(item.kind) ? ownKind(item.kind).caption(item) : recent && item.position && item.duration ? (item.episodeName ? item.episodeName + ', ' : '') + (item.position / item.duration > .93 ? say('watched') : left(item)) : [say(item.kind === 'film' ? 'Film' : 'TV show'), item.year].filter(Boolean).join(', '))));
  // Wait for the pointer to settle, so crossing the shelves does not flash every backdrop.
  el.addEventListener('pointerenter', () => { clearTimeout(dwell); dwell = setTimeout(() => { picked = true; light(item, el); }, 110); });
  el.addEventListener('pointerleave', () => clearTimeout(dwell));
  if (recent && !ownKind(item.kind)) el.append(h('button', { class: 'forget', 'aria-label': say`Remove ${item.title} from this list`, title: say('Remove from this list'), onclick: () => send('forget', { key: item.key }) }, icon('i-close')));
  el.item = item;
  return el;
}
const fits = i => (kind === 'all' || i.kind === kind) && (!only || i.offers?.some(o => o.service === only) || i.lastService === only) && (!meta.only || !['film', 'tv'].includes(i.kind) || offersOf(i).length > 0);
const opened = new Set(); // rows shown in full
/* A row too long for the window gets an arrow at each end, going round at the last title, and a button to show it all. */
const measure = new ResizeObserver(all => { for (const { target: r } of all) fitRow(r); });
function fitRow(r) { const s = r.closest('.shelf'); s?.classList.toggle('long', opened.has(s.dataset.name) || r.scrollWidth > r.clientWidth + 8); }
function turnRow(r, way) {
  const end = r.scrollWidth - r.clientWidth, at = r.scrollLeft, step = Math.max(160, r.clientWidth - 232); // keeps one title in view from the last lot
  const to = way > 0 ? (at > end - 8 ? 0 : Math.min(end, at + step)) : at < 8 ? end : Math.max(0, at - step);
  r.scrollTo({ left: to, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
}
function shelf(name, items, extra, recent) {
  const row = h('div', { class: 'row' }, items.map(i => tile(i, recent))), all = h('button', { class: 'link more', onclick: () => { opened.has(name) ? opened.delete(name) : opened.add(name); show(); } });
  const arrow = (way, text, pic) => h('button', { class: 'turn ' + (way < 0 ? 'left' : 'right'), 'aria-label': say`${text} in ${name}`, title: text, onclick: () => turnRow(row, way) }, icon(pic));
  const s = h('section', { class: 'shelf', 'data-name': name }, h('header', {}, h('h2', {}, name), extra, all), h('div', { class: 'track' }, arrow(-1, say('Back'), 'i-back'), row, arrow(1, say('More'), 'i-forward')));
  const show = () => { const on = opened.has(name); s.classList.toggle('open', on); all.textContent = say(on ? 'Show less' : 'Show all'); all.setAttribute('aria-expanded', String(on)); if (row.isConnected) fitRow(row); };
  show(); measure.observe(row); return s;
}

function drawFilters() {
  const seg = (label, opts, value, set) => h('div', { class: 'seg', role: 'group', 'aria-label': label },
    opts.map(([v, text, pic]) => h('button', { 'aria-pressed': String(v === value), title: pic ? text : null, onclick: () => { epi = null; picked = false; set(v); drawFilters(); refresh(); } }, pic ? logo(pic) : text)));
  $('#filters').replaceChildren(
    seg(say('Kind of title'), [['all', say('Everything')], ['film', say('Films')], ['tv', say('TV shows')], ...[...modules.values()].filter(m => m.kind && m.available()).map(m => [m.kind, m.label])], kind, v => { kind = v; if (ownKind(v)) only = ''; }),
    ...(ownKind(kind) ? [] : [seg(say('Service'), [['', say('All services')], ...streams().map(s => [s.id, s.name, s])], only, v => only = v)]));
}
/* Whether any title really has the words looked for. The catalogue nearly always answers with something a little like them. */
const inTitles = (q, items) => { const words = t => String(t || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().match(/[\p{L}\p{N}]+/gu) || [], want = words(q).filter(w => !/^(the|a|an|le|la|les|l)$/.test(w)); return items.some(i => { const has = words(i.title); return want.every(w => has.some(x => x.startsWith(w))); }); };
/* Videos on YouTube, below what the services have: by themselves when those have nothing, otherwise when asked for. */
let videos = null, videosSoon = 0; // { q, items, error, noKey }
function askVideos(q) { videos = { q, busy: true }; send('videos', { q }); drawShelves(); }
function videoShelf(q, none) {
  const tube = service('youtube'); if (!tube || !shown().includes(tube) || ownKind(kind) || !q || !none && !settings.youtubeKey) return null;
  const v = videos?.q === q ? videos : null, site = () => h('button', { class: 'btn', onclick: () => send('web', { url: 'https://www.youtube.com/results?search_query=' + encodeURIComponent(q) }) }, logo(tube), say('Open YouTube’s own search'));
  clearTimeout(videosSoon); if (!v && none && settings.youtubeKey) videosSoon = setTimeout(() => { if (state.active === 'search' && ($('#q').value.trim() || lastQuery) === q) askVideos(q); }, 700);
  const items = v?.items || [];
  return h('section', { class: 'shelf videos' }, h('header', {}, h('h2', {}, say('Videos on YouTube'))),
    !settings.youtubeKey ? [h('p', { class: 'note' }, say('To see videos here, add your own free YouTube key in Settings.')), h('div', { class: 'go' }, h('button', { class: 'btn main', onclick: () => openSettings('services') }, say('Add a key')), site())]
      : items.length ? h('div', { class: 'vids' }, items.map(x => h('button', { class: 'vid', onclick: () => send('web', { url: x.url }) }, h('span', { class: 'still' }, x.image && h('img', { src: x.image, alt: '', loading: 'lazy' }), x.length && h('b', {}, x.length)), h('strong', {}, x.title), h('small', {}, x.by))))
      : [h('p', { class: 'note' }, v?.error || (v && !v.busy ? say`YouTube has nothing called “${q}”.` : v || none ? say('Looking on YouTube…') : '')), h('div', { class: 'go' }, !v && !none && h('button', { class: 'btn', onclick: () => askVideos(q) }, logo(tube), say('Look on YouTube')), v?.error && site())]);
}
function noneFound(q) {
  const at = only && service(only).name, land = country(settings.region);
  if (kind === 'film') return at ? say`No film called “${q}” on ${at} in ${land}.` : say`No film called “${q}” in ${land}.`;
  if (kind === 'tv') return at ? say`No TV show called “${q}” on ${at} in ${land}.` : say`No TV show called “${q}” in ${land}.`;
  return say`No title called “${q}” on ${at} in ${land}.`;
}
function drawShelves() {
  if (!settings || !['home', 'search'].includes(state.active)) return;
  const box = $('#shelves'), focusKey = document.activeElement?.closest?.('.title')?.item?.key, top = box.scrollTop;
  const rows = new Map([...box.querySelectorAll('.shelf')].map(s => [s.querySelector('h2')?.textContent, s.querySelector('.row')?.scrollLeft]));
  let out;
  if (epi) out = [episodeList()];
  else if (state.active === 'search') {
    const q = $('#q').value.trim() || lastQuery;
    const direct = h('div', { class: 'go' },
      (ownKind(kind) ? [] : streams().filter(s => s.search)).map(s => h('button', { class: 'btn', onclick: () => send('serviceSearch', { id: s.id, q }) }, logo(s), say`Search ${s.name}`)),
      h('button', { class: 'btn', onclick: () => send('webSearch', { q }) }, icon('i-web'), say('Search the web')));
    const list = results?.items || [];
    const { groups, rest } = settings.groupSeries ? bySeries(list) : { groups: [], rest: list };
    const count = g => h('span', { class: 'count' }, say`${g.items.length} titles, in release order`);
    out = [...groups.map(g => shelf(g.name, g.items, count(g))), h('section', { class: 'shelf' },
      groups.length && rest.length ? h('header', {}, h('h2', {}, say('Other titles'))) : null,
      rest.length ? h('div', { class: 'grid' }, rest.map(i => tile(i))) : null,
      h('div', { class: 'note' }, searchError || (searching && !list.length ? say('Looking across your services…')
        : ownKind(kind) ? ownKind(kind).searchNote(q, list)
        : list.length ? (only || kind !== 'all' ? say('Not here? The filters above are narrowing this search.') : say('Not here? Look on a service directly.')) : only || kind !== 'all' ? noneFound(q) + ' ' + say('The filters above are narrowing this search.')
        : say`Nothing called “${q}” is on your services in ${country(settings.region)}. Look on a service directly, or on the web.`),
      !searching && !searchError && (only || kind !== 'all') ? h('div', { class: 'go' }, h('button', { class: 'btn main', onclick: () => { only = ''; kind = 'all'; drawFilters(); runSearch(); } }, say('Search everything'))) : null, direct)), videoShelf(q, !searching && !searchError && !only && kind === 'all' && !inTitles(q, list))].filter(Boolean);
  } else if (ownKind(kind)) out = ownKind(kind).page();
  else {
    const fav = library.favourites.filter(fits), rec = library.recent.filter(fits);
    out = inOrder([
      [10, fav.length ? shelf(say('Saved'), fav) : !library.favourites.length ? h('section', { class: 'shelf' }, h('header', {}, h('h2', {}, say('Saved'))),
        h('p', { class: 'note' }, say('Point at any film or show below and press Save, or press Ctrl+D while you are watching something. It will be kept here with links to every service that has it.'))) : null],
      [20, rec.length ? shelf(say('Pick up where you left off'), rec, h('button', { class: 'link', onclick: () => send('clearRecent') }, say('Clear all')), true) : null],
      ...[['film', say('Popular films')], ['tv', say('Popular TV shows')]].filter(([k]) => kind === 'all' || kind === k).map(([k, name], n) => {
        const p = popular[k + only];
        return [60 + n, p?.items ? (p.items.length ? shelf(name, p.items) : null)
          : h('section', { class: 'shelf' }, h('header', {}, h('h2', {}, name)), h('p', { class: 'note' }, p?.error || say('Loading…')))];
      }),
      ...fromModules('home')]);
  }
  measure.disconnect(); for (const s of out) { const r = s.querySelector('.track > .row'); if (r) measure.observe(r); }
  box.replaceChildren(...out);
  box.scrollTop = top;
  for (const s of box.querySelectorAll('.shelf')) { const x = rows.get(s.querySelector('h2')?.textContent); if (x) s.querySelector('.row').scrollLeft = x; }
  const tiles = [...box.querySelectorAll('.title')];
  if (focusKey) tiles.find(t => t.item.key === focusKey)?.querySelector('.poster').focus({ preventScroll: true });
  // On the home screen a module's own title takes the stage only when pointed at, never just for being there.
  const watch = state.active === 'home' && !ownKind(kind) && !epi, may = t => !watch || !ownKind(t.item.kind);
  const keep = (picked || state.active === 'home') && tiles.find(t => t.item.key === lit?.key && (picked || may(t))), first = tiles.find(may);
  if (keep) light(keep.item, keep); else if (picked && lit && lit.key === chosen) drawCard(); else if (first) light(first.item, first); else { if (watch && ownKind(lit?.kind)) lit = null; drawCard(); }
}
let seq = 0; const waiting = new Map();
function find(o, done) { const request = String(++seq); waiting.set(request, done); send('find', { request, ...o }); }
function loadPopular() {
  if (ownKind(kind)) return;
  for (const k of ['film', 'tv']) {
    const key = k + only;
    if (popular[key]?.items || popular[key]?.busy) continue;
    const mark = [settings.region, settings.hidden, meta.offers].join('|'), before = keep.get('popular:' + key, mark);
    popular[key] = { busy: true, items: before }; if (before) learn(before);
    find({ kind: k, service: only, count: 40 }, m => {
      if (m.error && before) { popular[key] = { items: before }; return; }
      popular[key] = m; learn(m.items); if (!m.error) keep.set('popular:' + key, mark, m.items); drawShelves();
    });
  }
}
const pool = new Map();
const learn = items => { for (const i of items || []) if (i.kind !== 'page') pool.set(i.key, i); };
function known(q) {
  const want = plain(q); if (!want) return [];
  const mine = [];
  for (const i of pool.values()) {
    const t = plain(i.title);
    const rank = t === want ? 0 : t.startsWith(want) ? 1 : (' ' + t).includes(' ' + want) ? 2 : 9;
    if (rank < 9 && fits(i) && i.offers.some(o => !settings.hidden.includes(o.service) && within(o.service))) mine.push([rank, i]);
  }
  return mine.sort((a, b) => a[0] - b[0]).slice(0, 40).map(x => x[1]);
}
let lastQuery = '', typing;
function runSearch() {
  epi = null;
  const q = $('#q').value.trim() || lastQuery;
  if (!q) return;
  if (q !== lastQuery) { lastQuery = q; $('#shelves').scrollTop = 0; picked = false; }
  searching = true; searchError = null;
  // Answer from what Foyer already knows while the catalogue is asked.
  results = { items: known(q) };
  const mine = seq + 1;
  find({ q, kind, service: only, count: 40 }, m => {
    if (mine !== lastSearch) return;
    searching = false; searchError = m.error || null; if (!m.error) { results = m; learn(m.items); }
    drawShelves();
  });
  lastSearch = mine;
  drawShelves();
}
let lastSearch = 0;
function refresh() { if (state.active === 'search') runSearch(); else { loadPopular(); drawShelves(); } }
function clearSearch() { epi = null; clearTimeout(typing); $('#q').value = ''; lastQuery = ''; results = null; $('#clear').hidden = true; }

/* ---- the phone's arrow pad ---- */
let aimed = null, padAt = 0;
const AIM = '#card .btn, #filters button, #shelves .poster, #shelves .ep, #shelves .vid, #shelves .btn, #shelves select, #shelves .episodes .on button';
function aim(el) {
  aimed?.classList.remove('aimed'); aimed = el || null; if (!el) return;
  remember(el);
  el.classList.add('aimed'); el.focus({ preventScroll: true });
  // A page only gets focus events while its window is in front, so put the title on stage from here.
  const t = el.closest('.title'); if (t) { clearTimeout(dwell); picked = true; light(t.item, t); }
  settle('smooth');
}
function settle(behavior) {
  if (aimed && !aimed.closest('#browse')) return aimed.scrollIntoView({ block: aimed.closest('#rail') ? 'nearest' : 'center', behavior });
  if (!aimed?.closest('#shelves')) return;
  const top = aimed.closest('.shelf')?.querySelector('.title, li') === aimed.closest('.title, li');
  aimed.scrollIntoView({ block: top ? 'end' : 'center', inline: 'center', behavior });
}
function aimStart() {
  const all = [...document.querySelectorAll(AIM)].filter(e => !e.disabled && e.offsetParent);
  if (state.active === 'settings') return inBox('#settings')[0];
  return epi ? document.querySelector('.episodes .here .ep') || all.find(e => e.matches('.ep:not(:disabled)')) || all.find(e => e.closest('#shelves'))
    : all.find(e => e.matches('.poster') && e.closest('.title').item.key === lit?.key) || all.find(e => e.matches('.poster')) || all[0];
}
function pad(key) {
  padAt = Date.now();
  if (key === 'home') { clearSearch(); epi = null; picked = false; drawShelves(); $('#shelves').scrollTop = 0; aim(null); return; }
  if (key === 'back') { if (epi) { const k = epi.item.key; closeEpisodes(); aim([...document.querySelectorAll('.title')].find(t => t.item.key === k)?.querySelector('.poster')); } else if (state.active === 'search') { aim(null); leaveSearch(); } else { $('#shelves').scrollTop = 0; aim(document.querySelector('#shelves .poster')); } return; }
  if (!aimed?.isConnected || !aimed.offsetParent) { const e = aimStart(); if (key !== 'ok' || !e) return aim(e); aim(e); }
  if (key === 'ok') {
    if (aimed.tagName === 'SELECT') { aimed.selectedIndex = (aimed.selectedIndex + 1) % aimed.options.length; aimed.dispatchEvent(new Event('change', { bubbles: true })); if (!aimed.isConnected) aim(document.querySelector('.episodes select')); return; }
    padPress = true; try { aimed.click(); } finally { padPress = false; } return;
  }
  settle('instant'); // a quick second press can come while the last one is still scrolling
  const a = aimed.getBoundingClientRect(), across = key === 'left' || key === 'right', sign = key === 'right' || key === 'down' ? 1 : -1, card = e => !!e.closest('#card'), from = aimed.closest('.row');
  let to = null, least = Infinity;
  const box = boxOf(aimed);
  for (const e of reachable()) {
    if (e === aimed || boxOf(e) !== box) continue;
    const b = e.getBoundingClientRect();
    // Sideways stays in the same row; up and down go to the nearest row, then to whatever is closest in it.
    if (across) { if (Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) < 8 || from && e.closest('.row') !== from) continue; const d = sign * (b.left - a.left); if (d > 4 && d < least) { least = d; to = e; } continue; }
    const gap = sign > 0 ? b.top - a.bottom : a.top - b.bottom;
    if (gap < -6) continue;
    // Shelves scroll under the buttons above them, so a row that is out of sight there still comes before those buttons.
    const above = sign < 0 && aimed.closest('#shelves') && !e.closest('#shelves') ? 5000 : 0, below = sign > 0 && !aimed.closest('#shelves') && e.closest('#shelves') ? $('#shelves').scrollTop : 0;
    const d = gap * 20 + above * 20 + below + Math.max(0, b.left - a.right, a.left - b.right) * 2 + Math.abs(b.left - a.left) * .5;
    if (d < least) { least = d; to = e; }
  }
  if (!to && byPad && across) to = nextPlace(key);
  if (to) { aim(to); if (to.closest('#card, #filters')) $('#shelves').scrollTop = 0; }
}
async function typed(text, enter) {
  // The screen may still be on its way back from a service.
  for (let i = 0; i < 30 && !['home', 'search'].includes(state.active); i++) await new Promise(r => setTimeout(r, 50));
  padAt = Date.now();
  if (enter) { aim(document.querySelector('#shelves .poster')); return; }
  aim(null); if (!text.trim()) { if (state.active === 'search') leaveSearch(); return; }
  $('#q').value = text; $('#q').dispatchEvent(new Event('input'));
}
// A pointer moved by a controller's stick hides the selection (see pointing in style.css) without losing it.
addEventListener('pointermove', e => { if (Math.abs(e.movementX) + Math.abs(e.movementY) > 6 && !document.body.classList.contains('pointing')) aim(null); });

/* ---- search box ---- */
function asUrl(t) {
  if (/^https?:\/\/\S+$/i.test(t)) return t;
  if (/^(localhost|[\w-]+(\.[\w-]+)*\.[a-z]{2,})(:\d+)?([/?#]\S*)?$/i.test(t)) return 'https://' + t;
  return null;
}
$('#q').addEventListener('input', () => {
  const t = $('#q').value.trim();
  $('#clear').hidden = !t;
  clearTimeout(typing);
  if (t.length < 2 || asUrl(t) || /^https?:/i.test(t)) return;
  typing = setTimeout(() => { if (state.active !== 'search') { state.active = 'search'; send('screen', { id: 'search' }); drawAll(); } runSearch(); }, 120);
});
$('#q').addEventListener('focus', () => $('#q').select());
$('#search').addEventListener('submit', e => {
  e.preventDefault(); clearTimeout(typing);
  const t = $('#q').value.trim(), u = asUrl(t);
  if (!t) return;
  if (u) { $('#q').blur(); send('web', { url: u }); return; }
  if (state.active !== 'search') { state.active = 'search'; send('screen', { id: 'search' }); drawAll(); }
  if (t !== lastQuery || !results) runSearch(); else $('#shelves .poster')?.focus();
});
function leaveSearch() { clearSearch(); $('#q').blur(); send(state.returnTo ? 'return' : 'screen', { id: 'home' }); }
$('#clear').addEventListener('click', () => { clearSearch(); $('#q').focus(); if (state.active === 'search') send('screen', { id: 'home' }); });

/* ---- a service that is used by pasting a link ---- */
function pasteBox(s) {
  $('#paste')?.remove(); const bad = h('p', { class: 'bad', role: 'alert' });
  const q = h('input', { type: 'text', inputmode: 'url', autocomplete: 'off', spellcheck: 'false', placeholder: 'https://…', 'aria-label': say`Link to a ${s.name} video` });
  const watch = quiet => { const t = q.value.trim(); if (new RegExp(s.paste).test(t)) { box.close(); send('web', { url: asUrl(t) || t }); } else if (!quiet) { bad.textContent = say`That is not a link to a ${s.name} video.`; q.select(); } };
  const box = h('dialog', { id: 'paste', 'aria-labelledby': 'pasteTitle', onclose: () => box.remove(), onclick: e => { if (e.target === box) box.close(); } },
    h('form', { onsubmit: e => { e.preventDefault(); watch(); } }, h('h2', { id: 'pasteTitle' }, logo(s), say`Watch a ${s.name} video`), h('p', {}, say('Copy the link of a video and paste it here.')), q, bad,
      h('div', { class: 'go' }, h('button', { class: 'btn main', type: 'submit' }, say('Watch')), h('button', { class: 'btn', type: 'button', onclick: () => box.close() }, say('Cancel')))));
  q.addEventListener('paste', () => setTimeout(() => watch(true))); q.addEventListener('input', () => { bad.textContent = ''; });
  document.body.append(box); box.showModal(); q.focus();
}

/* ---- settings ---- */
function drawSettings(top) {
  if (state.active !== 'settings' || !settings) return;
  const s = settings, change = c => send('settings', { change: c });
  const toggle = (label, note, key) => h('label', { class: 'line' }, h('span', { class: 'what' }, label, note && h('small', {}, note)),
    h('input', { type: 'checkbox', class: 'switch', checked: s[key], onchange: e => change({ [key]: e.target.checked }) }));
  const port = h('input', { class: 'field', value: String(s.apiPort), size: 6, 'aria-label': say('Port'), onchange: e => change({ apiPort: +e.target.value || s.apiPort }) });
  const scroll = $('#settings .set-body')?.scrollTop || 0;
  const body = layOutSettings([[10,
    h('h2', {}, say('Your services')),
    h('p', {}, say('Sign in once on each service’s own page and Foyer stays signed in. Foyer never sees or stores your passwords.')),
    services.filter(x => !x.module).map(x => {
      const out = h('button', { class: 'btn', onclick: () => {
        if (out.dataset.sure) { send('signOut', { id: x.id }); out.textContent = say('Sign out'); delete out.dataset.sure; return; }
        out.dataset.sure = 1; out.textContent = say('Press again to sign out');
        setTimeout(() => { out.textContent = say('Sign out'); delete out.dataset.sure; }, 4000);
      } }, say('Sign out'));
      const on = !s.hidden.includes(x.id), note = [...fromModules('serviceNote', x), x.note && say(x.note)].filter(Boolean).join('. ');
      return h('div', { class: 'line' }, iconButton(x), h('span', { class: 'what' }, x.name, note && h('small', {}, note)),
        x.ownIcon && h('button', { class: 'btn', onclick: () => send('iconReset', { id: x.id }) }, say('Use its own icon')),
        fromModules('serviceButton', x),
        h('button', { class: 'btn main', onclick: () => send('signIn', { id: x.id }) }, say('Sign in')), out,
        h('input', { type: 'checkbox', class: 'switch', checked: on, 'aria-label': say`Show ${x.name}`, title: say`Show ${x.name}`,
          onchange: e => change({ hidden: e.target.checked ? s.hidden.filter(i => i !== x.id) : [...s.hidden, x.id] }) }));
    }),
    shown().some(x => x.id === 'youtube') && h('label', { class: 'line' }, h('span', { class: 'what' }, say('YouTube key'), h('small', {}, say('For finding videos when your services have nothing. Free from console.cloud.google.com: switch on “YouTube Data API v3” and create an API key. It allows about 100 searches a day. Google then sees what you search for.'))),
      h('input', { class: 'field', type: 'password', autocomplete: 'off', value: s.youtubeKey || '', size: 22, onchange: e => change({ youtubeKey: e.target.value.trim() }) })),
    h('label', { class: 'line' }, h('span', { class: 'what' }, say('Catalogue region'), h('small', {}, say('Automatic follows your VPN: Foyer checks which country you appear to be in and shows what is on there'))),
      h('select', { class: 'field', onchange: e => change(e.target.value ? { autoRegion: false, region: e.target.value } : { autoRegion: true }) },
        [['', s.autoRegion ? say`Automatic (${country(s.region)} now)` : say('Automatic')], ...['GB', 'IE', 'FR', 'BE', 'CH', 'DE', 'ES', 'US', 'CA', 'AU'].map(c => [c, country(c)])]
          .map(([v, t]) => h('option', { value: v, selected: v === (s.autoRegion ? '' : s.region) }, t))))],
    [15, h('h2', {}, say('Language')), h('label', { class: 'line' }, h('span', { class: 'what' }, say('Foyer’s language'), h('small', {}, say('Also on phones. Films and shows keep the titles they have in the catalogue.'))),
      h('select', { class: 'field', id: 'language', onchange: e => change({ language: e.target.value }) }, [{ code: '', name: say('Same as Windows') }, ...meta.languages].map(l => h('option', { value: l.code, selected: l.code === s.language }, l.name))))],
    [15, lookLines(s)],
    [20, h('h2', {}, say('Screen and sound')),
    h('p', {}, say('Only Foyer moves; other programs keep their sound. The phone remote can change these too.')),
    outputs && outputs.screens.length > 1 && h('label', { class: 'line' }, h('span', { class: 'what' }, say('Show Foyer on'), h('small', {}, say('A television with speakers brings its own sound with it'))), outputSelect('screen', true)),
    outputs && h('label', { class: 'line' }, h('span', { class: 'what' }, say('Play sound through'), h('small', {}, say('Some protected shows, on Channel 4 for example, may still play through the output chosen in Windows. If you hear nothing, choose the same output in Windows too.'))), outputSelect('sound', true))],
    [40, h('h2', {}, say('Playing')),
    toggle(say('Fill the screen when something starts'), say('For titles started from Foyer or the phone. Press Esc or F11 to leave.'), 'fullOnPlay'),
    toggle(say('Open foyer:// links'), say('On a JustWatch page, put foyer in place of https in the address to open that film or show here.'), 'links')],
    [45, controllerLines(s, toggle)],
    [50, h('h2', {}, say('Skipping')),
    h('p', {}, say('Foyer presses the service’s own button when one appears on screen.')),
    toggle(say('Press “Skip ad”'), say('Only when the service offers it. Ads without a skip button play as normal.'), 'skipAds'),
    toggle(say('Press “Skip intro” and “Skip recap”'), null, 'skipIntros'),
    toggle(say('Press “Next episode” at the end'), say('In the last two and a half minutes, so credits scenes may be cut off'), 'nextEpisode')],
    [60, extraLines()], [60, extensionLines(change)],
    [80, h('h2', {}, say('Search')),
    toggle(say('Group films and shows by series'), say('Looks up the titles in your results on Wikidata'), 'groupSeries')],
    [90, h('h2', {}, say('What you watch')),
    toggle(say('Remember what I play'), say('Notes titles you play on your services, and how far you got. Stays on this PC. Browser tabs are not recorded.'), 'track')],
    [100, h('h2', {}, say('Speed')),
    toggle(say('Keep my services ready'), say('Opens the services you use in the background when Foyer starts, so switching is instant. Uses more memory.'), 'preload')],
    [110, h('h2', {}, say('Phone remote')), h('p', {}, say('A remote-control page for phones, tablets and laptops on your home network. When a device asks for control, a six-digit code appears on this screen for one minute.')),
      phoneSwitch(), phoneAddresses(), phoneDevices()],
    [120, h('h2', {}, say('Local control')),
    h('p', {}, say('Lets scripts, shortcuts or a Stream Deck on this PC control playback. It only answers this computer, and only with the token.')),
    toggle(say('Allow local control'), meta.apiError || (s.api ? say`Listening on ${'http://127.0.0.1:' + s.apiPort}` : say('Off')), 'api'),
    s.api && h('div', { class: 'line' }, h('span', { class: 'what' }, say('Port')), port),
    s.api && h('div', { class: 'line' }, h('span', { class: 'what' }, say('Token'), h('small', {}, say('Anything using the old token stops working when you replace it'))),
      h('button', { class: 'btn', onclick: () => navigator.clipboard.writeText(s.apiToken).then(() => toast(say('Token copied'))) }, say('Copy token')),
      h('button', { class: 'btn', onclick: () => change({ newToken: true }) }, say('Replace token'))),
    s.api && h('pre', {}, say`curl -X POST http://127.0.0.1:${s.apiPort}/v1/toggle -H "X-Foyer-Token: <token>"`)],
    [125, h('h2', {}, say('Add apps and skins')), importLines()],
    [126, aboutLines(toggle)],
    [130, h('h2', {}, say('Getting started')), h('div', { class: 'line' }, h('span', { class: 'what' }, say('Welcome tour'), h('small', {}, say('A quick look at what each part of Foyer does'))), h('button', { class: 'btn', onclick: () => send('screen', { id: 'home' }) || startTour() }, say('Show it again')))],
    ...fromModules('settings', change),
  ]);
  body.scrollTop = top === true ? 0 : scroll;
}

/* ---- everything ---- */
function drawAll() {
  if (!settings) return;
  drawRail(); drawBar(); drawPlayer(); drawPhone(); drawSkins(); drawExtensions(); drawModulePanels();
  $('#browse').hidden = !['home', 'search'].includes(state.active);
  $('#settings').hidden = state.active !== 'settings';
  const own = ['home', 'search', 'settings'].includes(state.active); document.body.classList.toggle('own', own); effects.pause(!own);
}
let toastTimer;
function toast(t) { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => e.classList.remove('on'), 2400); }

window.chrome.webview.addEventListener('message', ({ data: m }) => {
  if (!ready) return; // everything is sent again once the modules' scripts are in
  if (m.type === 'state') {
    const was = state.active; state = m;
    // Leaving Foyer's own screens ends the search.
    if (was !== m.active && !['home', 'search', 'settings'].includes(m.active)) { clearSearch(); $('#q').blur(); }
    drawAll();
    if (was !== m.active) send('outputs');
    if (was !== m.active) { if (m.active === 'settings') settingsOpened(); drawSettings(true); if (['home', 'search'].includes(m.active)) { drawFilters(); if (m.active === 'home') loadPopular(); drawShelves(); } }
  } else if (m.type === 'settings') {
    const sig = s => [s.region, s.hidden, meta.offers, meta.only].join('|'), before = settings && sig(settings);
    if (m.language !== words.code && sessionStorage.language !== m.language) { sessionStorage.language = m.language; sessionStorage.tab = setView.tab; if (tour) sessionStorage.tour = 1; location.reload(); return; } // everything is said again, in the other language
    delete sessionStorage.language;
    settings = m.settings; services = m.services; meta = m;
    skin.change(m.skin, changed => {
    if (changed) skin.follow(lit); tourLook();
    if (settings.hidden.includes(only) || only && !within(only)) only = '';
    if (ownKind(kind)?.available() === false) kind = 'all';
    if (before !== sig(settings)) { popular = {}; pool.clear(); learn(fromModules('items')); }
    drawAll(); drawBell(); drawFilters(); drawSettings(); if (state.active === 'home') loadPopular(); drawShelves();
    if (before && before !== sig(settings) && state.active === 'search') runSearch();
    });
  } else if (m.type === 'library') { library = m; learn(m.favourites); learn(m.recent); drawShelves(); drawCard(); }
  else if (m.type === 'module') modules.get(m.id)?.receive?.(m.data);
  else if (m.type === 'choose') { clearSearch(); picked = true; learn([m.item]); light(m.item); if (hasEpisodes(m.item)) { showEpisodes(m.item); epi.want = m.season; epi.wantEpisode = m.episode; } else { chosen = m.item.key; drawShelves(); $('#shelves').scrollTop = 0; } }
  else if (m.type === 'videos') { if (videos?.q === m.q) { videos = { q: m.q, ...m.found }; drawShelves(); } }
  else if (m.type === 'paste') pasteBox(service(m.id));
  else if (m.type === 'import') imported(m);
  else if (m.type === 'plug') plug(m);
  else if (m.type === 'pointing') { document.body.classList.toggle('pointing', m.on); if ($('#hints')) hints(true); }
  else if (m.type === 'pad') { if (m.here) controllerKey(m.key); else if (!tourKey(m.key)) pad(m.key); }
  else if (m.type === 'extension') extensionNews(m);
  else if (m.type === 'about') { about = m; drawRail(); drawBell(); drawSettings(); }
  else if (m.type === 'controllers') { controllers = m.list; if (!controllers.length) { hints(false); if (keys.open) keys.hide(); } drawSettings(); }
  else if (m.type === 'typed') typed(m.text, m.enter);
  else if (m.type === 'outputs') { outputs = m.outputs; stripKey = ''; drawAll(); drawSettings(); }
  else if (m.type === 'episodes') { if (epi?.item.key === m.key) { epi.seasons = m.seasons || null; epi.error = m.error; epi.at = 0; if (m.at) epi.item.episode = m.at; const mine = epi.item, at = (mine.episode || mine.resumeUrl) && (m.seasons || []).findIndex(s => s.episodes.some(e => mine.episode ? mine.episode === e.id : e.offers.some(o => !o.url.includes('gti=') && !service(o.service)?.wholeShow && epi.item.resumeUrl.startsWith(o.url.split('?')[0])))); if (at > 0) epi.at = at; const want = (m.seasons || []).findIndex(s => s.number === epi.want); if (epi.want != null && want >= 0) epi.at = want; drawShelves(); if (epi.wantEpisode != null) { const n = (m.seasons?.[epi.at]?.episodes || []).findIndex(e => e.number === epi.wantEpisode), e = document.querySelectorAll('.episodes .ep')[n]; epi.wantEpisode = null; e?.scrollIntoView({ block: 'center' }); e?.focus(); } if (Date.now() - padAt < 8000) aim(aimStart()); } }
  else if (m.type === 'player') { player = m.player; drawPlayer(); }
  else if (m.type === 'series') {
    learn(m.items);
    if (+m.request === lastSearch && results) { results = m; if (state.active === 'search') drawShelves(); }
  }
  else if (m.type === 'found') { waiting.get(m.request)?.(m); waiting.delete(m.request); }
  else if (m.type === 'news') openSettings(m.tab);
  else if (m.type === 'toast') toast(m.text);
  else if (m.type === 'focusSearch') $('#q').focus();
});

$('#bar').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.player) return send('player', { command: b.dataset.player, value: b.dataset.value ? +b.dataset.value : null });
  if (b.id === 'rate') { const r = [1, 0.9, 0.75, 0.6, 1.25, 1.5]; return send('player', { command: 'rate', value: r[(r.indexOf(player?.rate) + 1) % r.length] }); }
  const own = ['home', 'search', 'settings'].includes(state.active);
  if (b.dataset.act === 'back' && own) { clearSearch(); return send('return'); }
  if (b.dataset.act === 'options') return send('options');
  if (b.dataset.act === 'save') return send('savePage');
  if (b.dataset.act) send(b.dataset.act);
});
document.addEventListener('wheel', e => {
  const r = e.target.closest?.('.row');
  if (r && e.shiftKey && !e.deltaX) { r.scrollLeft += e.deltaY; e.preventDefault(); }
}, { passive: false });
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && epi) return closeEpisodes();
  if (e.key === 'Escape') { if (state.active === 'search' || (document.activeElement === $('#q') && !['home', 'settings'].includes(state.active))) leaveSearch(); else document.activeElement?.blur(); return; }
  if (!e.key.startsWith('Arrow') || $('#browse').hidden) return;
  const inBox = document.activeElement === $('#q');
  if (inBox && e.key !== 'ArrowDown') return;
  if (/^(SELECT|INPUT)$/.test(document.activeElement?.tagName) && !inBox) return;
  const all = [...document.querySelectorAll('#shelves .poster')], cur = document.activeElement?.closest?.('.title')?.querySelector('.poster');
  let to;
  if (!cur) to = all[0];
  else {
    // Nearest poster in the pressed direction, so rows and the results grid work alike.
    const a = cur.getBoundingClientRect(), hz = /Left|Right/.test(e.key), dir = /Right|Down/.test(e.key) ? 1 : -1;
    let best = 1e9;
    for (const p of all) {
      const b = p.getBoundingClientRect(), dx = b.left - a.left, dy = b.top - a.top;
      if (p === cur || (hz ? Math.abs(dy) > 20 || dx * dir <= 0 : dy * dir <= 20)) continue;
      const d = hz ? Math.abs(dx) : Math.abs(dy) * 10 + Math.abs(dx);
      if (d < best) { best = d; to = p; }
    }
  }
  if (to) { e.preventDefault(); to.focus({ preventScroll: true }); to.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' }); }
});
let ready = false;
loadModules('pc.js').then(() => { ready = true; send('ready'); firstVisit(); });
