'use strict';
/* The first visit: one circle of light opens with a welcome, a skin is chosen, then the light moves to each part of Foyer in turn. A module can add a
   stop with tour(): [[position, selector, title, text], ...]. */
const STOPS = () => [
  [0, null, 'Choose your look', 'Try a few: everything changes as you press, and so does the phone remote. You can change it whenever you like.'], // no place of its own: the skins, in the middle
  [10, '#search', 'Search everything at once', 'Type a film or a show and Foyer looks across all your services. Ctrl+K brings you here from anywhere.'],
  [20, '#rail button:not(.panel):not(.phone):not(.look):not([title=Settings])', 'Your services live here', 'Each one opens inside Foyer. Sign in once and you stay signed in. A small light marks the ones already open.'],
  [30, '#filters .seg', 'Narrow it down', 'Show only films, only TV, or what a single service has.'],
  [40, '#shelves .shelf:has(.poster)', 'Rows that keep up with you', 'What you saved, what you are part-way through, and what is popular now. Point at a title to see more, or press it to open it.'],
  [50, '#rail .panel', 'Extras beside the film', 'Extensions open in a panel at the side, without leaving what is playing.'],
  [60, '#rail .phone', 'Your phone is the remote', 'Press this and scan the code with your phone to search, play and pause from the sofa.'],
  [70, '#rail [title=Settings]', 'Make it yours', 'Sign in to your services, and choose what Foyer skips, remembers and shows.'],
  ...fromModules('tour'),
].sort((a, b) => a[0] - b[0]);
let tour = null; // { stops, at, timer }

async function firstVisit() {
  for (let i = 0; i < 60 && !settings; i++) await new Promise(r => setTimeout(r, 100));
  if (!settings || settings.welcomed) return;
  // Some artwork behind it is nicer, but not worth a long wait.
  for (let i = 0; i < 25 && !document.querySelector('#shelves .poster'); i++) await new Promise(r => setTimeout(r, 100));
  if (state.active === 'home') startTour();
}
function startTour() {
  if (tour) return;
  const seen = s => [...document.querySelectorAll(s)].some(e => e.getClientRects().length);
  tour = { stops: null, at: -1, seen };
  document.body.append(h('div', { id: 'tour', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'tourTitle' }, h('div', { class: 'spot hello' }), h('div', { class: 'say hello' })));
  for (const s of ['#main', '#rail', '#phone', '#skins', '#search', '#nav']) $(s).inert = true;
  document.activeElement?.blur(); document.addEventListener('keydown', tourPress, true);
  // Rows and pictures still arriving move things about, so the light keeps to its place.
  tour.timer = setInterval(() => ['home'].includes(state.active) ? tourPlace() : tour.at >= 0 && endTour(), 200);
  tourStep(-1);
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
  const hello = tour.at < 0, stop = !hello && tour.stops[tour.at], last = !hello && tour.at === tour.stops.length - 1, say = $('#tour .say'), look = stop && !stop[1];
  const next = h('button', { class: 'btn main', onclick: () => tourStep(tour.at + 1) }, hello ? 'Show me around' : last ? 'Start watching' : 'Next');
  say.classList.toggle('hello', hello); $('#tour .spot').classList.toggle('hello', hello);
  say.classList.toggle('looks', !!look); $('#tour .spot').classList.toggle('looks', !!look);
  say.replaceChildren(...[
    h('h2', { id: 'tourTitle' }, hello ? 'Welcome to Foyer' : stop[2]),
    h('p', {}, hello ? 'Everything you watch, in one place. Shall we turn the lights on and look around?' : stop[3]),
    look && skinCards(),
    h('div', { class: 'go' }, next, last && h('button', { class: 'btn', onclick: () => endTour(() => openSettings('services')) }, 'Sign in to my services'),
      !hello && !last && h('button', { class: 'btn', onclick: () => tourStep(tour.at - 1) }, 'Back'), !last && h('button', { class: 'link', onclick: () => endTour() }, 'Skip')),
    !hello && h('small', {}, `${tour.at + 1} of ${tour.stops.length}`)].filter(Boolean));
  say.classList.remove('in'); tourPlace(); void say.offsetWidth; say.classList.add('in'); next.focus({ preventScroll: true });
}
/* A skin was put on: the cards say which. */
function tourLook() {
  const old = tour && $('#tour .say.looks .skins'); if (!old) return;
  const had = old.contains(document.activeElement); old.replaceWith(skinCards()); if (had) $('#tour .skins [aria-checked=true]')?.focus();
}
/* Along the skins and then the buttons under them, with arrows. */
function tourAlong(by) {
  const all = [...document.querySelectorAll('#tour .say button')], at = all.indexOf(document.activeElement);
  all[at < 0 ? 0 : Math.min(Math.max(at + by, 0), all.length - 1)].focus();
}
/* Puts the light on its target and the words where there is room: beside the rail, otherwise below or above. */
function tourPlace() {
  const spot = $('#tour .spot'), say = $('#tour .say'), W = innerWidth, H = innerHeight;
  const put = (e, x, y, w, t) => Object.assign(e.style, { left: x + 'px', top: y + 'px', ...(w && { width: w + 'px', height: t + 'px' }) });
  if (tour.at < 0) { const d = Math.min(540, H - 40, W - 40); put(spot, (W - d) / 2, (H - d) / 2, d, d); spot.style.borderRadius = d / 2 + 'px'; Object.assign(say.style, { left: '50%', top: '50%' }); return; }
  if (!tour.stops[tour.at][1]) { put(spot, W / 2, H / 2, 1, 1); Object.assign(say.style, { left: '50%', top: '50%' }); return; }
  const all = [...document.querySelectorAll(tour.stops[tour.at][1])].map(e => e.getBoundingClientRect()).filter(r => r.width), shelf = /shelf/.test(tour.stops[tour.at][1]);
  const some = shelf ? all.slice(0, 1) : all; if (!some.length) return;
  let l = Math.min(...some.map(r => r.left)), t = Math.min(...some.map(r => r.top)), r = Math.max(...some.map(r => r.right)), b = Math.max(...some.map(r => r.bottom));
  if (shelf) { l += 24; r = Math.min(r - 24, W - 24); b = Math.min(b, H - 12); }
  let w = r - l, height = b - t; const round = Math.max(w, height) / Math.min(w, height) < 1.5, pad = round ? 12 : 8;
  if (round) { const d = Math.hypot(w, height) * .86; l -= (d - w) / 2; t -= (d - height) / 2; w = height = d; }
  l -= pad; t -= pad; w += pad * 2; height += pad * 2;
  put(spot, l, t, w, height); spot.style.borderRadius = (shelf || height > 70 && w > 200 ? 28 : Math.min(w, height) / 2) + 'px';
  const box = say.getBoundingClientRect(), side = l + w < 140, below = t + height + 24 + box.height < H;
  const x = side ? l + w + 28 : Math.min(Math.max(24, l), W - box.width - 24), y = side ? t + height / 2 - box.height / 2 : below ? t + height + 24 : t - box.height - 24;
  put(say, x, Math.min(Math.max(shelf || side ? 24 : 76, y), H - box.height - 24));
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
  else if (key === 'right' || key === 'down') tourStep(tour.at + 1); else if (key === 'left' || key === 'up') tour.at >= 0 && tourStep(tour.at - 1); else endTour();
  return true;
}
