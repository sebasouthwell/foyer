'use strict';
// The rows that come from the services themselves, and their switch in Settings.
(() => {
  let lists = {}, busy = false;
  const skip = () => { const mine = library.recent.map(r => r.key); return [...mine, ...gather(lists, 'going', only, mine).map(i => i.key)]; };
  const row = (name, items) => { items = items.filter(fits); return items.length ? shelf(name, items) : null; };
  addModule('service-lists', {
    receive(d) {
      lists = Object.fromEntries(services.filter(x => d.lists[x.id]).map(x => [x.id, d.lists[x.id]])); busy = d.reading;
      for (const l of Object.values(lists)) for (const k of ['watched', 'forYou', 'going', 'hot']) learn(l[k]);
      drawShelves(); drawSettings();
    },
    state: () => ({ lists, busy }), // for looking at from the console and tests
    items: () => Object.values(lists).flatMap(l => ['watched', 'forYou', 'going', 'hot'].flatMap(k => l[k] || [])),
    home: () => [[30, row('Keep watching from your services', gather(lists, 'going', only, library.recent.map(r => r.key)))],
      [40, row(hotName(lists, only, settings.region), gather(lists, 'hot', only))],
      [50, row('Recommended for you', gather(lists, 'forYou', only, skip()))],
      [70, row('Watched before', gather(lists, 'watched', only, skip()))]],
    settings: change => [[91,
      h('label', { class: 'line' }, h('span', { class: 'what' }, 'Bring in lists from my services', h('small', {}, 'What you were watching, what you have watched, recommendations and the chart. Kept on this PC and topped up in the background a few times a day.')),
        h('input', { type: 'checkbox', class: 'switch', checked: settings.lists, onchange: e => change({ lists: e.target.checked }) })),
      settings.lists && h('div', { class: 'line' }, h('span', { class: 'what' }, 'Update them now', h('small', {}, busy ? 'Updating…' : Object.keys(lists).length ? `Kept from ${Object.keys(lists).map(id => service(id)?.name).filter(Boolean).join(', ')}` : 'Nothing read yet. Sign in to your services first.')),
        h('button', { class: 'btn', disabled: busy, onclick: () => { busy = true; tell('service-lists', 'read'); drawSettings(); } }, 'Update now'))]],
  });
})();
