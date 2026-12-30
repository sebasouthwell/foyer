'use strict';
// The rows that come from the services themselves, and their switch in Settings.
(() => {
  let lists = {}, busy = false;
  const skip = () => { const mine = library.recent.map(r => r.key); return [...mine, ...gather(lists, 'going', only, mine).map(i => i.key)]; };
  const row = (name, items) => { items = items.filter(fits); return items.length ? shelf(name, items) : null; };
  const flip = (change, note) => h('label', { class: 'line' }, h('span', { class: 'what' }, say('Bring in lists from my services'), h('small', {}, note)),
    h('input', { type: 'checkbox', class: 'switch', checked: settings.lists, onchange: e => change({ lists: e.target.checked }) }));
  addModule('service-lists', {
    receive(d) {
      lists = Object.fromEntries(services.filter(x => d.lists[x.id]).map(x => [x.id, d.lists[x.id]])); busy = d.reading;
      for (const l of Object.values(lists)) for (const k of ['watched', 'forYou', 'going', 'hot']) learn(l[k]);
      drawShelves(); drawSettings();
    },
    state: () => ({ lists, busy }), // for looking at from the console and tests
    items: () => Object.values(lists).flatMap(l => ['watched', 'forYou', 'going', 'hot'].flatMap(k => l[k] || [])),
    home: () => [[30, row(say('Keep watching from your services'), gather(lists, 'going', only, library.recent.map(r => r.key)))],
      [40, row(hotName(lists, only, settings.region), gather(lists, 'hot', only))],
      [50, row(say('Recommended for you'), gather(lists, 'forYou', only, skip()))],
      [70, row(say('Watched before'), gather(lists, 'watched', only, skip()))]],
    // Off until someone asks for it, because it reads pages of their accounts.
    start: change => flip(change, say('Off unless you want it. Foyer then opens your signed-in services’ own pages in the background a few times a day and reads what you were watching, have watched and are recommended. It stays on this PC.')),
    // Up to version 1.0.5 it was on without asking.
    ask: change => settings.lists && !settings.listsAsked ? [{ title: say('May Foyer keep reading lists from your services?'),
      text: say('It opens your signed-in services’ own pages in the background a few times a day and reads what you were watching, have watched and are recommended. It stays on this PC. Earlier versions did this without asking, so it now waits for your answer. Settings has a switch for it.'),
      yes: [say('Keep reading them'), () => change({ lists: true })], no: [say('Stop and delete them'), () => change({ lists: false })] }] : [],
    settings: change => [[91,
      flip(change, say('What you were watching, what you have watched, recommendations and the chart, read from your signed-in services in the background a few times a day. Kept on this PC, and deleted when you switch this off.')),
      settings.lists && settings.listsAsked && h('div', { class: 'line' }, h('span', { class: 'what' }, say('Update them now'), h('small', {}, busy ? say('Updating…') : Object.keys(lists).length ? say`Kept from ${Object.keys(lists).map(id => service(id)?.name).filter(Boolean).join(', ')}` : say('Nothing read yet. Sign in to your services first.'))),
        h('button', { class: 'btn', disabled: busy, onclick: () => { busy = true; tell('service-lists', 'read'); drawSettings(); } }, say('Update now')))]],
  });
})();
