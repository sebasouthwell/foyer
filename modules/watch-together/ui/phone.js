'use strict';
// Watch together on the phone: a card under what plays, and a sheet with the chat, the code and who is there. The party itself is on the PC.
(() => {
  let p = null, mark = '', card = null, cardKey = '', busy = false, seenLine = 0, open = null, first = true; const shownGifs = new Set();
  const act = async (act, o = {}) => { try { take(await call('/v1/party', { act, ...o })); return true; } catch (e) { if (e.message !== 'unpaired') toast(e.message); return false; } };
  const took = l => l.quiet ? l.text : `${l.who}: ${l.gif ? say('Sent a GIF') : l.text}`;
  function take(r) {
    p = r.party; if (!p) return; const last = p.lines.at(-1);
    if (!last) seenLine = 0; else if (open?.isConnected && !$('#sheet').hidden) seenLine = last.n; else if (!first && last.n > seenLine && !last.mine && last.n !== take.told) { take.told = last.n; toast(took(last)); }
    first = false; draw(); drawCards(!!real());
  }
  async function look() { if (busy) return; busy = true; try { const m = status.marks?.['watch-together']; take(await call('/v1/party')); mark = m; } catch { /* the next look tries again */ } busy = false; }
  const inside = () => p.phase === 'host' || p.phase === 'guest';
  function makeCard() {
    if (!p || p.phase !== 'off' || !p.tab) return null; // once it is on, the line at the top is enough
    const last = p.lines.at(-1), fresh = last && last.n > seenLine && !last.mine || p.phase === 'confirm' || !!p.agree;
    const text = p.phase === 'off' ? say('Start or join a party with friends') : p.phase === 'confirm' ? say('Say which services you have') : inside() ? (last ? took(last) : many(p.people.length, '{0} person here', '{0} people here')) : say('Connecting…');
    const key = JSON.stringify([text, fresh]); if (key === cardKey && card) return card; cardKey = key;
    return card = el('button', { type: 'button', class: 'party' + (fresh ? ' new' : ''), onclick: sheet }, svg('people'), el('span', { class: 'what' }, el('strong', {}, say('Watch together')), el('small', {}, text)), svg('chev'));
  }
  const field = (attrs, label, go, main = true) => el('form', { onsubmit: async e => { e.preventDefault(); const i = e.target.querySelector('input'), v = i.value.trim(); if (!v) return; i.value = ''; if (await go(v) === false && !i.value) i.value = v; } }, el('input', { type: 'text', autocomplete: 'off', ...attrs }), el('button', main ? { class: 'main' } : {}, label));
  const flip = (name, note, on, set, off) => { const i = el('input', { type: 'checkbox', role: 'switch', onchange: e => set(e.target.checked) }); i.checked = on; i.disabled = !!off; return el('label', { class: 'lock' }, el('span', {}, name, note && el('small', {}, note)), i); };
  const button = (name, go, main) => el('button', { type: 'button', ...(main ? { class: 'main' } : {}), onclick: go }, name);
  const moodText = x => x.host ? say('Host') : x.state === 'wait' ? say('Loading or in adverts') : x.state === 'away' ? say('Not at the film') : say('In step');
  /* A video from this phone: looked through here first, then sent to the PC in pieces, which plays it. */
  let sending = null; const SIZE = n => n >= 1073741824 ? (n / 1073741824).toFixed(1) + ' GB' : Math.max(1, Math.round(n / 1048576)) + ' MB';
  const clip = () => p?.phase !== 'guest' && (sending ? button(say`Sending ${sending.name}`, () => sendSheet()) : el('label', { class: 'clip' }, svg('plus'), say('Show a video from this phone'), el('input', { type: 'file', accept: 'video/*,.mkv', onchange: e => { const f = e.target.files[0]; e.target.value = ''; if (f) lookAt(f); } })));
  function lookAt(f) {
    const url = URL.createObjectURL(f), v = el('video', { controls: '', playsinline: '', preload: 'metadata' }), note = el('p', { role: 'status' }), gone = () => { v.pause(); v.removeAttribute('src'); v.load(); URL.revokeObjectURL(url); };
    v.src = url + '#t=0.01'; v.onerror = () => { if (v.getAttribute('src')) { v.hidden = true; note.textContent = say('This phone cannot show it. The PC may still play it.'); } };
    const go = then => () => { gone(); upload(f, then); }, host = p?.phase === 'host';
    sheetOf(f.name, v, note, el('p', {}, SIZE(f.size) + '. ' + say('It is copied to your PC and deleted there when it is no longer needed.')), host ? button(say('Play for everyone'), go('play'), true) : button(say('Play on the PC'), go('play'), true), host && button(say('Add to Up next'), go('list')), button(say('Cancel'), () => { gone(); close(); }));
    new MutationObserver((_, o) => { if (!v.isConnected || $('#sheet').hidden) { o.disconnect(); gone(); } }).observe($('#sheet'), { childList: true, attributes: true, attributeFilter: ['hidden'] });
  }
  async function upload(f, then) {
    if (sending) return; const s = sending = { name: f.name, part: 0, size: f.size, stop: new AbortController() }; sendSheet();
    try {
      const { id, piece } = await call('/v1/video', { act: 'start', name: f.name, size: f.size }); s.id = id; let at = 0, bad = 0;
      while (at < f.size) {
        try {
          const r = await fetch(`/v1/video?id=${id}&at=${at}`, { method: 'PUT', headers: { 'content-type': 'application/octet-stream' }, body: f.slice(at, at + piece), signal: s.stop.signal }), d = await r.json().catch(() => ({}));
          if (r.status === 404 || r.status === 401) throw Object.assign(new Error(d.error || say('That did not work.')), { final: true }); if (!r.ok) throw new Error(); if (d.at > at) bad = 0; at = d.at; s.part = at / f.size; s.draw?.();
        } catch (e) { if (e.final || s.stop.signal.aborted || ++bad > 20) throw e; s.slow = true; s.draw?.(); await new Promise(r => setTimeout(r, Math.min(4000, 400 * bad))); continue; } // the phone may have slept or changed networks
        s.slow = false;
      }
      await call('/v1/video', { act: 'done', id, then }); toast(then === 'list' ? say('Added to Up next') : say`Starting ${f.name} on the PC`); if (s.box?.isConnected && !$('#sheet').hidden) close();
    } catch (e) { if (s.id) call('/v1/video', { act: 'cancel', id: s.id }).catch(() => { }); if (s.box?.isConnected && !$('#sheet').hidden) close(); toast(s.stop.signal.aborted ? say('Stopped sending') : e.message && e.final ? e.message : s.id ? say('The video could not be sent. Stay near the router and keep this page open.') : e.message); }
    sending = null; keys = []; draw();
  }
  function sendSheet() {
    const s = sending, bar = el('progress', { max: '1', 'aria-label': say('Sent') }), text = el('p', { role: 'status' });
    s.draw = () => { bar.value = s.part; text.textContent = s.slow ? say('The connection dropped. Trying again.') : say`${Math.floor(s.part * 100)}% of ${SIZE(s.size)}`; }; s.draw();
    s.box = el('div', { class: 'sending' }, bar, text, el('p', {}, say('Keep this page open until it is done.')), button(say('Stop sending'), () => s.stop.abort())); sheetOf(s.name, s.box);
  }
  let keys = [], parts = [], view = 'chat';
  function sheet() {
    keys = []; parts = ['info', 'lines', 'foot', '', 'next', 'info people'].map(c => el('div', { class: c })); parts[1].setAttribute('role', 'log');
    open = el('div', { class: 'panel together' }, el('h2', {}, say('Watch together')), parts[0], parts[3], parts[4], parts[5], parts[1], parts[2]); $('#sheet').replaceChildren(el('button', { class: 'x', 'data-close': '', 'aria-label': say('Close') }, svg('close')), open);
    seenLine = p.lines.at(-1)?.n || 0; draw(); openSheet($('#sheet')); parts[1].scrollTop = parts[1].scrollHeight; look();
  }
  function part(n, key, make) { key = JSON.stringify(key); if (keys[n] === key) return; keys[n] = key; const k = [make()].flat(3).filter(Boolean); parts[n].hidden = !k.length; parts[n].replaceChildren(...k); }
  function draw() {
    if (!open?.isConnected || !p) return;
    const chat = inside() && view === 'chat'; part(0, { ...p, lines: 0, next: 0, pill: 0 }, info);
    part(3, [inside(), view, p.next.length, p.people.length], () => !inside() ? null : el('div', { class: 'tabs', role: 'tablist' }, ...[['chat', say('Chat'), ''], ['next', say('Up next'), p.next.length || ''], ['people', say('People'), p.people.length]].map(([k, name, n]) => el('button', { type: 'button', role: 'tab', 'aria-selected': String(view === k), onclick: () => { view = k; draw(); } }, name, el('small', {}, String(n))))));
    part(4, [inside() && view === 'next', p.next, p.role], () => !inside() || view !== 'next' ? null : [p.role === 'host' && clip(), p.next.length ? [...p.next.map(x => el('div', { class: 'pick' }, x.poster ? el('img', { src: x.poster, alt: '' }) : el('span', { class: 'blank' }), el('span', {}, x.title, el('small', {}, [x.year, say`from ${x.by}`].filter(Boolean).join(', '))),
      el('button', { type: 'button', 'aria-pressed': String(x.mine), 'aria-label': say`Vote for ${x.title}`, onclick: () => act('vote', { key: x.key }) }, '👍 ' + x.votes), p.role === 'host' ? el('button', { type: 'button', class: 'main', 'aria-label': say`Play ${x.title}`, onclick: () => start(x) }, svg('play')) : x.own && el('button', { type: 'button', 'aria-label': say`Remove ${x.title}`, onclick: () => act('drop', { key: x.key }) }, svg('close')))),
      el('p', { class: 'small' }, p.role === 'host' ? say('You start one for everyone.') : say`${p.host} starts one for everyone.`)] : el('p', {}, say('Nothing suggested yet. Choose a film or show and press Suggest; everyone can vote here.'))]);
    part(5, [inside() && view === 'people', { ...p, lines: 0, next: 0, pill: 0 }], () => !inside() || view !== 'people' ? null : folk()); const log = parts[1], low = log.scrollHeight - log.scrollTop - log.clientHeight < 80;
    part(1, [chat, p.lines, [...shownGifs]], () => !chat ? null : p.lines.length ? p.lines.map((l, i) => { const same = p.lines[i - 1]?.who === l.who && !p.lines[i - 1]?.quiet;
      return el('p', { class: l.quiet ? 'quiet' : l.cheer ? 'cheer' : '' }, !l.quiet && !same && el('b', {}, l.who), l.gif ? (l.mine || p.gifs || shownGifs.has(l.n) ? el('img', { src: l.gif, alt: 'GIF' }) : button(say('Show the GIF'), () => { shownGifs.add(l.n); draw(); })) : l.text); }) : el('p', { class: 'quiet' }, say('Say hello. Messages stay between your PCs and are gone when the party ends.')));
    if (low) log.scrollTop = log.scrollHeight;
    part(2, [chat, p.gifs], () => !chat ? null : [el('div', { class: 'cheers' }, ...p.cheers.map(e => el('button', { type: 'button', 'aria-label': say`Send ${e}`, onclick: () => { navigator.vibrate?.(8); act('cheer', { cheer: e }); } }, e)), p.gifs && el('button', { type: 'button', class: 'gif', onclick: gifs }, 'GIF')),
      field({ maxlength: '500', placeholder: say('Message'), 'aria-label': say('Message'), enterkeyhint: 'send' }, say('Send'), v => act('say', { text: v }))]);
  }
  // A series is chosen by its episode, on this phone.
  function start(x) { if (x.key[1] !== 's') { act('begin', { key: x.key }); toast(say`Starting ${x.title} on the PC`); } else { sheetOf(x.title, el('div', { id: 'eps' }, el('p', {}, say('Finding the episodes…')))); episodes({ key: x.key, kind: 'tv', title: x.title }); } }
  async function gifs() {
    const old = open.querySelector('.gifs'); if (old) return old.remove(); const grid = el('div', { class: 'grid' }), box = el('div', { class: 'gifs' });
    const find = async q => { grid.replaceChildren(el('p', {}, say('Looking…'))); try { const g = await call('/v1/gifs?q=' + encodeURIComponent(q)); grid.replaceChildren(...(g.error ? [el('p', {}, g.error)] : g.items.map(x => el('button', { type: 'button', 'aria-label': x.title || 'GIF', onclick: () => { box.remove(); act('gif', { gif: x.url }); } }, el('img', { src: x.small, alt: '' }))))); } catch (e) { grid.replaceChildren(el('p', {}, e.message)); } };
    box.append(field({ placeholder: say('Search GIPHY'), 'aria-label': say('Search GIPHY'), enterkeyhint: 'search' }, say('Search'), async v => { find(v); return true; }, false), grid, el('small', {}, 'Powered by GIPHY')); parts[2].prepend(box); find('');
  }
  const mineToo = () => [el('h3', {}, say('Your own videos')), clip()];
  function info() {
    if (!p.noted) return [el('p', {}, say('Watch the same film with friends who also have Foyer. Everyone uses their own account.')), el('p', {}, el('b', {}, say('Watch together')), ' ', say('Your PCs connect to each other, so the people you invite can see your internet address. Public relays run by volunteers help you find each other. They see your address too, but not your chat or what you watch. A party with Foyer codes uses no relay. Either way a server of Cloudflare’s tells your PC its own address.')),
      el('p', {}, el('b', {}, 'Teleparty'), ' ', say('A separate company runs this. It logs your internet address and uses Google Analytics. It says it doesn’t store your chat. Its own privacy policy applies.')), button(say('OK, go on'), () => act('noted'), true), mineToo()];
    if (!p.name) return [el('p', {}, say('What should your friends see you as?')), field({ maxlength: '24', placeholder: say('Your name'), 'aria-label': say('Your name') }, say('Save'), v => act('name', { name: v })), mineToo()];
    if (p.phase === 'off') return [p.note && el('p', { class: 'told', role: 'status' }, p.note), el('p', {}, say('Start a party and send a friend the code. What you open then opens for them too, on their own account.')), startBox(), el('h3', {}, say('Join a friend')),
      el('p', { class: 'small' }, say('Paste or type the code they sent you, short or long.')), field({ maxlength: '4000', placeholder: 'ABCD-EFGH-JKMN', 'aria-label': say('Party code'), autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false' }, say('Join'), v => act('join', { code: v }), false), mineToo()];
    const leave = () => button(say(p.role === 'host' ? 'End the party' : 'Leave'), () => act('leave'));
    if (p.phase === 'confirm') return [el('p', {}, say`${p.host} shares these services. Which do you have too?`), ...p.list.map(s => flip(s.name, !s.can && say('Not in your Foyer'), s.on, on => act('tick', { id: s.id, on }), !s.can)), el('p', { class: 'small' }, say('The host only learns your answers to this list. Your other services are not mentioned.')), button(say('Confirm'), () => act('confirm'), true), leave()];
    if (p.phase === 'password') return [p.note && el('p', { class: 'told', role: 'status' }, p.note), el('p', {}, say('This party has a password. Ask the host for it.')), field({ type: 'password', maxlength: '100', placeholder: say('Password'), 'aria-label': say('Password') }, say('Join'), v => act('password', { password: v })), leave()];
    if (p.reply) return [el('p', {}, say('Send this code back to your friend. The party opens once they paste it.')), ...long(p.reply, say('Answer')), leave()];
    if (!inside()) return [el('p', { role: 'status' }, p.phase === 'looking' ? say('Looking for the party…') : p.phase === 'lost' ? say('The connection dropped. Trying again. What you are watching carries on.') : say('Connecting…')), leave()];
    return [p.role === 'host' && p.people.length < 2 && view === 'chat' && inviteBox(), el('p', { class: 'now' }, ...(p.coming != null ? [p.role === 'host' ? (p.coming ? say`Opening ${p.coming} for everyone…` : say('Finding out what you opened…')) : p.coming ? say`${p.host} is opening ${p.coming}…` : say`${p.host} is opening something else…`] : p.now ? [el('b', {}, p.now.title), el('small', {}, [p.now.called, p.now.service].filter(Boolean).join(', '))] : [p.role === 'host' ? say('Open a film or an episode and it opens for everyone.') : say`Waiting for ${p.host} to open something.`]), p.waits.length > 0 && el('small', {}, say`Waiting for ${p.waits.join(', ')}`), p.wrong && el('small', {}, p.wrong)),
      p.agree && [el('p', {}, say`${p.host} wants everyone to open a video on ${p.agree.site}. That site will see your internet address.`), button(say('Open it'), () => act('agree'), true)],
      p.share && [el('p', {}, p.share.own ? say`You have ${p.share.title} open. Friends see it only if you share it.` : say`You have a video open on ${p.share.site}. Friends get its address only if you share it.`), button(say('Share with the party'), () => act('share'), true)],
      p.role === 'guest' && p.now && !p.wrong && !p.agree && p.mood === 'away' && button(say('Go to it'), () => act('again'), true)];
  }
  const invite = () => el('p', { class: 'invite' }, el('small', {}, say('Your friends enter this in Foyer')), el('strong', {}, p.code));
  // This page comes over plain http at home, where browsers offer no clipboard, so the text is selected and copied the old way.
  const long = (text, label) => { const t = el('textarea', { readonly: '', rows: '6', 'aria-label': label, onfocus: e => e.target.select() }); t.value = text; return [t, button(say('Copy'), () => { t.focus(); t.setSelectionRange(0, text.length); let done = false; try { done = document.execCommand('copy'); } catch { } toast(done ? say('Copied the code') : say('Copying did not work. Select the text instead.')); }, true)]; };
  const draft = { password: '' };
  function startBox() {
    draft.direct ??= !!p.direct; const way = (direct, name, note) => { const i = el('input', { type: 'radio', name: 'way', onchange: () => { draft.direct = direct; } }); i.checked = draft.direct === direct; return el('label', { class: 'way' }, i, el('span', {}, name, el('small', {}, note))); };
    const secret = el('input', { type: 'text', maxlength: '100', autocomplete: 'off', autocapitalize: 'off', placeholder: say('Password, if you want one'), 'aria-label': say('Password, if you want one'), oninput: e => { draft.password = e.target.value; } }); secret.value = draft.password;
    return el('div', { class: 'start' }, way(false, say('Short code'), say('12 letters and numbers, the same for everyone. Public relays help you find each other.')), way(true, say('Foyer code'), say('No relay at all. Each friend gets a longer code of their own and sends one back.')), secret, button(say('Start a party'), () => { const o = { ...draft }; draft.password = ''; act('start', o); }, true));
  }
  function inviteBox() {
    const i = p.invite, secret = p.locked && el('p', { class: 'small' }, say('Friends also need the password.')); if (!p.direct) return [invite(), secret];
    const note = i?.note && el('p', { class: 'told', role: 'status' }, i.note);
    if (i?.busy || i?.joining) return [el('p', { role: 'status' }, i.busy ? say('Getting ready…') : say('Connecting…'))];
    if (!i?.text) return [note, button(p.people.length > 1 ? say('Make a code for another friend') : say('Make a Foyer code'), () => act('invite'), true)];
    return [el('p', {}, say('Send this code to one friend.')), ...long(i.text, say('Foyer code')), secret, el('p', {}, say('Paste the code they send back.')), field({ maxlength: '4000', placeholder: say('Their answer'), 'aria-label': say('Their answer'), autocapitalize: 'off', autocorrect: 'off' }, say('Connect'), v => act('accept', { text: v }), false), note];
  }
  function folk() {
    const leave = () => button(say(p.role === 'host' ? 'End the party' : 'Leave'), () => act('leave'));
    return [p.role === 'host' && inviteBox(), el('ul', {}, ...p.people.map(x => { const m = p.missing.find(y => y.name === x.name); return el('li', {}, el('i', { class: x.host ? 'ok' : x.state || 'away' }), el('span', {}, x.name, el('small', {}, moodText(x) + (m ? '. ' + say`Doesn’t have ${m.services.join(', ')}` : '')))); })),
      p.people.length > 1 && p.bothNames.length > 0 && flip(say('Show only what everyone has'), p.bothNames.join(', '), p.narrow, on => act('narrow', { on })), leave()];
  }
  addModule('watch-together', { pill: () => p?.pill && { ...p.pill, news: (p.lines.at(-1)?.n || 0) > seenLine && !p.lines.at(-1).mine }, pressed: () => { view = 'chat'; sheet(); },
    titleButtons: i => p && inside() ? [button(say('Suggest'), () => act('suggest', { item: { key: i.key, title: i.title, year: i.year, poster: i.poster } }).then(ok => ok && toast(say`Suggested ${i.title}`)))] : [],
    told() { if ((status?.marks?.['watch-together'] || '') !== mark) look(); }, card: () => makeCard() });
})();
