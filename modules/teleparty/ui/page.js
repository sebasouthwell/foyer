// The party's chat, for the phone. It is a page of Teleparty's own inside the film's page, or, in its older form, part of
// the film's page itself. This runs in both, and answers from the one that has the box to type in.
// What it says on the phone is in English here, and the phone looks up its words: later('Teleparty chat'), later('Nobody has said anything yet.'), later('Message the party'), later('Send'),
// later('React with heart'), later('React with laugh'), later('React with surprise'), later('React with cry'), later('React with angry'), later('React with fire'), later('Sent a GIF')
({
  phone(page) {
    const own = /(^|\.)teleparty\.com$/.test(location.hostname) && /\/sidebar/.test(location.pathname);
    const box = document.querySelector(own ? '[contenteditable][id*="sidebar-input"]' : '#chat-wrapper #chat-input'); if (!box) return null;
    const words = e => (e?.textContent || '').replace(/\s+/g, ' ').trim(), first = e => { while (e?.firstElementChild && !e.firstChild.data?.trim()) e = e.firstElementChild; return words(e); };
    let who = '';
    const lines = [...document.querySelectorAll(own ? '[class*="sidebar-message__"]' : '#chat-history > *')].slice(-60).map(m => {
      const body = m.querySelector(own ? '[class*="sidebar-message-body__"]' : '.msg-txt p'), inside = own ? m.querySelector('[class*="sidebar-message-content__"]') : m.querySelector('.msg-txt, .msg-gif'); if (!inside) return null; // requests for reviews and the like
      const name = own ? (inside.firstElementChild !== body ? first(inside.firstElementChild) : '') : words(m.querySelector('h3')); if (name) who = name;
      return { who, text: body ? words(body) : 'Sent a GIF', quiet: !!body && (own ? /sidebar-system-message__/.test(m.className) : !!m.querySelector('.message-system')) };
    }).filter(l => l && l.text);
    const faces = { heart: '❤️', laugh: '😂', surprise: '😮', cry: '😢', angry: '😠', fire: '🔥' };
    const button = f => document.getElementById(`tp-${f}-button`);
    return {
      title: 'Teleparty chat', empty: 'Nobody has said anything yet.', lines,
      buttons: Object.keys(faces).filter(button).map(f => ({ id: f, label: faces[f], name: `React with ${f}` })),
      type: { label: 'Message the party', button: 'Send', max: 500 },
      press: f => button(f).click(),
      send(text) {
        if (box.getAttribute('contenteditable') === 'false') return false; // still sending the one before
        box.textContent = text; box.dispatchEvent(new InputEvent('input', { bubbles: true }));
        box.dispatchEvent(new KeyboardEvent('keypress', { key: 'Enter', code: 'Enter', keyCode: 13, charCode: 13, which: 13, bubbles: true, cancelable: true }));
      },
    };
  },
})
