'use strict';
// Teleparty's section in Settings. Its switch and panel button come from ExtensionModule.
addModule('teleparty', {
  settings: change => [[70, h('h2', {}, 'Watching together'),
    h('p', {}, 'Runs the Teleparty you have in Chrome or Edge inside Foyer. Open a film or episode, then press the Teleparty icon in the left rail.'),
    h('label', { class: 'line' }, h('span', { class: 'what' }, 'Use Teleparty', h('small', {}, 'Status: ' + status('teleparty').state)),
      h('input', { type: 'checkbox', class: 'switch', checked: settings.teleparty, onchange: e => change({ teleparty: e.target.checked }) }))]],
});
