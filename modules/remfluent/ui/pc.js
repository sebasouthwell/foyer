'use strict';
// RemFluent's section in Settings. Its switch and panel button come from ExtensionModule.
addModule('remfluent', {
  settings: change => {
    const path = h('input', { class: 'field wide', value: settings.remFluentPath, 'aria-label': say('RemFluent extension folder') });
    return [[60, h('h2', {}, say('RemFluent subtitles')),
      h('p', {}, say('Runs your build of the RemFluent extension inside Foyer on Netflix, Disney+ and Prime Video: dual subtitles, episode queue and automatic switch-on. It uses your RemFluent account and credits. Crunchyroll is not covered by it.')),
      h('label', { class: 'line' }, h('span', { class: 'what' }, say('Use RemFluent'), h('small', {}, say`Status: ${say(status('remfluent').state)}`)),
        h('input', { type: 'checkbox', class: 'switch', checked: settings.remFluent, onchange: e => change({ remFluent: e.target.checked }) })),
      h('div', { class: 'line' }, path, h('button', { class: 'btn', onclick: () => change({ remFluentPath: path.value.trim(), remFluent: true }) }, say('Load this folder'))),
      h('div', { class: 'line' }, h('span', { class: 'what' }, say('RemFluent account'), h('small', {}, say('Sign in on remfluent.com inside Foyer to connect the extension'))),
        h('button', { class: 'btn main', onclick: () => send('web', { url: 'https://remfluent.com/' }) }, say('Sign in')),
        h('button', { class: 'btn', onclick: () => send('panel', { id: 'remfluent' }) }, say('Open panel')))]];
  },
});
