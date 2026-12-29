'use strict';
// What Prime Video's line in Settings says about add-on subscriptions.
addModule('prime-addons', {
  serviceNote: s => { const names = status('prime-addons').names || []; return s.id === 'prime' && (names.length ? `Includes your add-on${names.length > 1 ? 's' : ''}: ${names.join(', ')}` : 'No add-on subscriptions found yet'); },
  serviceButton: s => s.id === 'prime' && h('button', { class: 'btn', onclick: () => tell('prime-addons', 'check') }, 'Check add-ons'),
});
