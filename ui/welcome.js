'use strict';
/* The first visit: one circle of light opens with a welcome, where the language is chosen, then a skin and the services, then the light moves to each part of Foyer in turn. A module can add a
   stop with tour(): [[position, selector, title, text], ...]. One without a selector has no place of
   its own: it stands in the middle, with things to choose that a fifth part draws. */
const STOPS = () => [
  [0, null, say('Choose your look'), say('Try a few: everything changes as you press, and so does the phone remote. You can change it whenever you like.'), () => skinCards()],
  [5, null, say('What do you watch on?'), say('Keep the services you use. The others stay out of the way, and Settings brings them back.'), serviceCards],
  ...(modules.has('watch-together') ? [[7, null, say('Watching with friends?'), say('Start a watch party, and what you play opens for them too, each on their own account. You can chat while you watch. It is in the side menu whenever you want it.'), partyCard]] : []),
  [10, '#search', say('Search everything at once'), say('Type a film or a show and Foyer looks across all your services. Ctrl+K brings you here from anywhere.')],
  [20, '#rail button:not(.panel):not(.phone):not(.look):not([data-place=settings])', say('Your services live here'), say('Each one opens inside Foyer. Sign in once and you stay signed in. A small light marks the ones already open.')],
  [30, '#filters .seg', say('Narrow it down'), say('Show only films, only TV, or what a single service has.')],
  [40, '#shelves .shelf:has(.poster)', say('Rows that keep up with you'), say('What you saved, what you are part-way through, and what is popular now. Point at a title to see more, or press it to open it.')],
  [50, '#rail .panel', say('Extras beside the film'), say('Extensions open in a panel at the side, without leaving what is playing.')],
  [60, '#rail .phone', say('Your phone is the remote'), say('Press this and scan the code with your phone to search, play and pause from the sofa.')],
  [70, '#rail [data-place=settings]', say('Make it yours'), say('Sign in to your services, and choose what Foyer skips, remembers and shows.')],
  ...fromModules('tour'),
].sort((a, b) => a[0] - b[0]);
/* The services as cards, and under them what modules offer at the start with start(change). */
const serviceCards = () => {
  const change = c => send('settings', { change: c }), all = services.filter(s => !s.module);
  return h('div', { class: 'pick-services' }, h('div', { class: 'cards', role: 'group', 'aria-label': say('Services') }, all.map(s => { const on = !settings.hidden.includes(s.id);
    return h('button', { 'aria-pressed': String(on), onclick: () => change({ hidden: on ? [...settings.hidden, s.id] : settings.hidden.filter(i => i !== s.id) }) }, logo(s), h('span', {}, s.name)); })), fromModules('start', change));
};
/* The optional 3D cinema, offered where parties are explained. Nothing is downloaded unless it is pressed. */
const partyCard = () => {
  const x = (meta.extras || []).find(x => x.id === 'virtual-cinema'); if (!x) return h('div');
  return h('div', { class: 'party-card' }, h('span', { class: 'what' }, h('strong', {}, say('Watch together in 3D')), h('small', {}, say('There is a 3D cinema you can add: walk around as a character, sit down next to your friends and watch on the big screen.'))),
    x.have ? h('span', { class: 'have', role: 'status' }, say('Added. Press the seat in the side menu to go in.')) : extraButton(x));
};
let tour = null; // { stops, at, timer }

async function firstVisit() {
  for (let i = 0; i < 60 && !settings; i++) await new Promise(r => setTimeout(r, 100));
  const again = sessionStorage.tour; delete sessionStorage.tour; // the language was changed in a tour that was asked for
  if (!settings) return;
  if (settings.welcomed && !again) { const q = fromModules('ask', c => send('settings', { change: c }))[0]; if (q && state.active === 'home') startTour(q); return; }
  // Some artwork behind it is nicer, but not worth a long wait.
  for (let i = 0; i < 25 && !document.querySelector('#shelves .poster'); i++) await new Promise(r => setTimeout(r, 100));
  if (state.active === 'home') startTour();
}
/* With a question, only that is asked, in the same place. */
function startTour(question) {
  if (tour) return;
  const seen = s => [...document.querySelectorAll(s)].some(e => e.getClientRects().length);
  tour = { stops: question ? [[0, null, question.title, question.text, () => []]] : null, at: -1, seen, question };
  document.body.append(h('div', { id: 'tour', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'tourTitle' }, h('div', { class: 'spot hello' }), h('div', { class: 'say hello' })));
  for (const s of ['#main', '#rail', '#phone', '#skins', '#search', '#nav']) $(s).inert = true;
  document.activeElement?.blur(); document.addEventListener('keydown', tourPress, true);
  // Rows and pictures still arriving move things about, so the light keeps to its place.
  tour.timer = setInterval(() => ['home'].includes(state.active) ? tourPlace() : tour.at >= 0 && endTour(), 200);
  tourStep(question ? 0 : -1);
}
function endTour(then) {
  if (!tour) return;
  clearInterval(tour.timer); tour = null; $('#tour').remove(); document.removeEventListener('keydown', tourPress, true);
  for (const s of ['#main', '#rail', '#phone', '#skins', '#search', '#nav']) $(s).inert = false;
  if (!settings.welcomed) send('settings', { change: { welcomed: true } });
  then?.();
}
function tourStep(to) {
  if (to >= 0 && !tour.stops) tour.stops = STOPS().filter(s => !s[1] || tour.seen(s[1])); // asked late: by now everything is there
  if (tour.stops && to >= tour.stops.length) return endTour();
  tour.at = Math.max(-1, to);
  const hello = tour.at < 0, stop = !hello && tour.stops[tour.at], last = !hello && tour.at === tour.stops.length - 1, box = $('#tour .say'), look = stop && !stop[1];
  const next = h('button', { class: 'btn main', onclick: () => tourStep(tour.at + 1) }, say(hello ? 'Show me around' : last ? 'Start watching' : 'Next'));
  box.classList.toggle('hello', hello); $('#tour .spot').classList.toggle('hello', hello);
  box.classList.toggle('looks', !!look); $('#tour .spot').classList.toggle('looks', !!look);
  box.replaceChildren(...[
    h('h2', { id: 'tourTitle' }, hello ? say('Welcome to Foyer') : stop[2]),
    h('p', {}, hello ? say('Everything you watch, in one place. Shall we turn the lights on and look around?') : stop[3]),
    hello && meta.languages.length > 1 && h('div', { class: 'tongues', role: 'group', 'aria-label': say('Language') }, meta.languages.map(l => h('button', { lang: l.code, 'aria-pressed': String(l.code === words.code), onclick: () => send('settings', { change: { language: l.code } }) }, l.name))),
    look && h('div', { class: 'choose' }, stop[4]()),
    tour.question ? h('div', { class: 'go' }, ...['yes', 'no'].map(a => h('button', { class: a === 'yes' ? 'btn main' : 'btn', onclick: () => { const [, done] = tour.question[a]; endTour(done); } }, tour.question[a][0]))) :
    h('div', { class: 'go' }, next, last && h('button', { class: 'btn', onclick: () => endTour(() => openSettings('services')) }, say('Sign in to my services')),
      !hello && !last && h('button', { class: 'btn', onclick: () => tourStep(tour.at - 1) }, say('Back')), !last && h('button', { class: 'link', onclick: () => endTour() }, say('Skip'))),
    !hello && !tour.question && h('small', {}, say`${tour.at + 1} of ${tour.stops.length}`)].filter(Boolean));
  box.classList.remove('in'); tourPlace(); void box.offsetWidth; box.classList.add('in'); (tour.question ? box.querySelector('.go .btn') : next).focus({ preventScroll: true });
}
/* A module came while the tour is on: its stop joins those still to come. */
function tourMore() {
  if (!tour?.stops || tour.question) return; if (tour.at < 0) { tour.stops = null; return; }
  const here = tour.stops[tour.at][2], all = STOPS().filter(s => !s[1] || tour.seen(s[1])), at = all.findIndex(s => s[2] === here); if (at < 0) return;
  tour.stops = all; tour.at = at; $('#tour .say > small').textContent = say`${at + 1} of ${all.length}`;
}
/* Something was chosen: the cards say so, and the one that was pressed keeps the focus. */
function tourLook() {
  const old = tour && $('#tour .say.looks .choose'); if (!old) return;
  const all = () => [...old.querySelectorAll('button, input')], at = all().indexOf(document.activeElement); old.replaceChildren(tour.stops[tour.at][4]()); if (at >= 0) all()[at]?.focus();
}
/* Along the choices and then the buttons under them, with arrows. */
function tourAlong(by) {
  const all = [...document.querySelectorAll('#tour .say button, #tour .say input')], at = all.indexOf(document.activeElement);
  all[at < 0 ? 0 : Math.min(Math.max(at + by, 0), all.length - 1)].focus();
}
/* Puts the light on its target and the words where there is room: beside the rail, otherwise below or above. */
function tourPlace() {
  const spot = $('#tour .spot'), box = $('#tour .say'), W = innerWidth, H = innerHeight;
  const put = (e, x, y, w, t) => Object.assign(e.style, { left: x + 'px', top: y + 'px', ...(w && { width: w + 'px', height: t + 'px' }) });
  if (tour.at < 0) { const d = Math.min(540, H - 40, W - 40); put(spot, (W - d) / 2, (H - d) / 2, d, d); spot.style.borderRadius = d / 2 + 'px'; Object.assign(box.style, { left: '50%', top: '50%' }); return; }
  if (!tour.stops[tour.at][1]) { put(spot, W / 2, H / 2, 1, 1); Object.assign(box.style, { left: '50%', top: '50%' }); return; }
  const all = [...document.querySelectorAll(tour.stops[tour.at][1])].map(e => e.getBoundingClientRect()).filter(r => r.width), shelf = /shelf/.test(tour.stops[tour.at][1]);
  const some = shelf ? all.slice(0, 1) : all; if (!some.length) return;
  let l = Math.min(...some.map(r => r.left)), t = Math.min(...some.map(r => r.top)), r = Math.max(...some.map(r => r.right)), b = Math.max(...some.map(r => r.bottom));
  if (shelf) { l += 24; r = Math.min(r - 24, W - 24); b = Math.min(b, H - 12); }
  let w = r - l, height = b - t; const round = Math.max(w, height) / Math.min(w, height) < 1.5, pad = round ? 12 : 8;
  if (round) { const d = Math.hypot(w, height) * .86; l -= (d - w) / 2; t -= (d - height) / 2; w = height = d; }
  l -= pad; t -= pad; w += pad * 2; height += pad * 2;
  put(spot, l, t, w, height); spot.style.borderRadius = (shelf || height > 70 && w > 200 ? 28 : Math.min(w, height) / 2) + 'px';
  const face = box.getBoundingClientRect(), side = l + w < 140, below = t + height + 24 + face.height < H;
  const x = side ? l + w + 28 : Math.min(Math.max(24, l), W - face.width - 24), y = side ? t + height / 2 - face.height / 2 : below ? t + height + 24 : t - face.height - 24;
  put(box, x, Math.min(Math.max(shelf || side ? 24 : 76, y), H - face.height - 24));
}
function tourPress(e) {
  const along = tour.stops && !tour.stops[tour.at]?.[1] && tour.at >= 0 && { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
  if (along) { e.preventDefault(); e.stopPropagation(); return tourAlong(along); }
  const go = { Escape: () => endTour(), ArrowRight: () => tourStep(tour.at + 1), ArrowDown: () => tourStep(tour.at + 1), ArrowLeft: () => tour.at >= 0 && tourStep(tour.at - 1), ArrowUp: () => tour.at >= 0 && tourStep(tour.at - 1) }[e.key];
  if (go) { e.preventDefault(); go(); } if (go || e.key !== 'Tab') e.stopPropagation();
}
/* The phone's arrow pad works it too. */
function tourKey(key) {
  if (!tour) return false;
  if (key === 'ok') document.activeElement?.closest?.('#tour') ? document.activeElement.click() : tourStep(tour.at + 1);
  else if (tour.at >= 0 && !tour.stops[tour.at][1] && /right|down|left|up/.test(key)) tourAlong(/right|down/.test(key) ? 1 : -1);
  else if (tour.at < 0 && /right|down|left|up/.test(key) && ($('#tour .tongues') && /up|left/.test(key) || document.activeElement?.closest('.tongues'))) {
    // Up from the button are the languages, side by side; down leads back.
    const all = [...document.querySelectorAll('#tour .tongues button')], at = all.indexOf(document.activeElement);
    if (at < 0) all.find(b => b.getAttribute('aria-pressed') === 'true').focus(); else if (key === 'down') $('#tour .go .main').focus(); else if (key !== 'up') all[at + (key === 'right' ? 1 : -1)]?.focus();
  }
  else if (key === 'right' || key === 'down') tourStep(tour.at + 1); else if (key === 'left' || key === 'up') tour.at >= 0 && tourStep(tour.at - 1); else endTour();
  return true;
}
