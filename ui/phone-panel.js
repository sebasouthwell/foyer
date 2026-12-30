'use strict';
/* The phone remote's panel, beside the page like an extension's, and the same lines for Settings. */
const phoneSwitch = () => h('label', { class: 'line' }, h('span', { class: 'what' }, say('Allow remotes on my network'), h('small', {}, meta.remoteError || say(settings.remote ? 'If Windows asks about the firewall, allow private networks only' : 'Off'))),
  h('input', { type: 'checkbox', class: 'switch', checked: settings.remote, onchange: e => send('settings', { change: { remote: e.target.checked } }) }));
const phoneAddresses = () => !settings.remote ? [] : meta.remoteAddresses?.length ? meta.remoteAddresses.map(a => h('div', { class: 'line' }, h('img', { class: 'qr', src: a.qr, alt: '' }),
    h('span', { class: 'what' }, a.url, h('small', {}, a.url.includes('.local:') ? say('Best for a phone on the same Wi-Fi, as this address never changes. To keep it as an app on an iPhone, open it in Safari, then choose Share and Add to Home Screen.') : say('Use this one if the address above does not open')))))
  : [h('p', {}, say('This PC does not seem to be on a home network. A VPN can also hide it.'))];
const phoneDevices = () => settings.devices.map(d => h('div', { class: 'line' }, h('span', { class: 'what' }, d.name, h('small', {}, say`Paired ${new Date(d.added).toLocaleDateString(locale)}`)),
  h('button', { class: 'btn', onclick: () => send('removeDevice', { id: d.id }) }, say('Remove'))));

let phoneKey = '';
function drawPhone() {
  const box = $('#phone'), on = state.panel === 'phone', key = JSON.stringify([on, settings.remote, settings.devices, meta.remoteError, meta.remoteAddresses]);
  if (key === phoneKey) return;
  phoneKey = key; box.hidden = !on; if (!on) { box.replaceChildren(); return; }
  const [best, ...others] = meta.remoteAddresses || [];
  box.replaceChildren(...[
    h('header', {}, h('h2', {}, say('Phone remote')), h('button', { 'aria-label': say('Close'), title: say('Close'), onclick: () => send('panel', { id: 'phone' }) }, icon('i-close'))),
    !settings.remote ? [h('p', {}, say('Use your phone to search, play, pause and change the volume from the sofa.')),
      h('button', { class: 'btn main', onclick: () => send('settings', { change: { remote: true } }) }, say('Turn on the phone remote')),
      h('p', { class: 'small' }, say('Only devices on your home network can reach it, and each one has to type a code from this screen first. If Windows asks about the firewall, allow private networks only.'))]
    : meta.remoteError ? h('p', { role: 'alert' }, meta.remoteError)
    : !best ? h('p', {}, say('This PC does not seem to be on a home network. A VPN can also hide it.'))
    : [h('img', { class: 'qr', src: best.qr, alt: say`QR code for ${best.url}` }),
      h('p', {}, say('Point your phone’s camera at this. The phone has to be on the same Wi-Fi.')), h('p', { class: 'address' }, best.url.replace('http://', '')),
      others.length > 0 && h('details', {}, h('summary', {}, say('It does not open')), h('p', {}, say('Try this address instead:')), others.map(a => h('p', { class: 'address' }, a.url.replace('http://', ''))))],
    settings.remote && settings.devices.length > 0 && [h('h3', {}, say('Paired devices')), phoneDevices()],
  ].flat(2).filter(Boolean));
}
