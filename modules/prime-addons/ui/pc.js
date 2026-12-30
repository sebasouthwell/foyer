'use strict';
// What Prime Video's line in Settings says about add-on subscriptions.
addModule('prime-addons', {
  serviceNote: s => { const names = status('prime-addons').names || []; return s.id === 'prime' && (names.length ? (names.length > 1 ? say`Includes your add-ons: ${names.join(', ')}` : say`Includes your add-on: ${names[0]}`) : say('No add-on subscriptions found yet')); },
  serviceButton: s => s.id === 'prime' && h('button', { class: 'btn', onclick: () => tell('prime-addons', 'check') }, say('Check add-ons')),
});
