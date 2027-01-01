// Runs inside every page Foyer opens (and its frames). Reads and drives the main video, and presses the
// skip buttons a service itself puts on screen. __FOYER_CFG__ is replaced by the host.
(() => {
  if (window.__foyer) return;
  const cfg = __FOYER_CFG__;

  // Disney+ builds its player from web components, so look inside open shadow roots too.
  // Going through a whole page takes time the video needs, so which ones there are is looked up again only after a while.
  let known_ = [document], rootsAt = -1e9;
  const inside = function* (root) { yield root; for (const el of root.querySelectorAll('*')) if (el.shadowRoot) yield* inside(el.shadowRoot); };
  const roots = fresh => { const now = performance.now(); if (fresh || now - rootsAt > 1500 || known_.some(r => r.host && !r.host.isConnected)) { known_ = [...inside(document)]; rootsAt = now; } return known_; };
  let main = null;
  const video = () => {
    // The one that fills most of the window and plays is not looked for again.
    if (main?.isConnected && !main.paused && main.readyState > 1) { const b = main.getBoundingClientRect(); if (b.width * b.height > innerWidth * innerHeight * .5) return main; }
    return main = biggest() || (roots().length < 2 ? biggest(true) : null);
  };
  const biggest = fresh => {
    let best = null, area = 0;
    for (const r of roots(fresh)) for (const v of r.querySelectorAll('video')) {
      const b = v.getBoundingClientRect();
      const a = (b.width * b.height + 1) * (v.readyState > 0 ? 4 : 1) * (v.paused ? 1 : 2);
      if (a > area) { area = a; best = v; }
    }
    return best;
  };

  // Sites whose player needs handling of its own. Each is an object from services/<name>/player.js or a module's ui/page.js:
  //   engine()  the site's own player, with play, pause, seek(ms), getCurrentTime and getDuration in ms, used in place of
  //             the video element for those; null or an error when this is not its page
  //   stand()   for a page that plays something other than a <video>: { playing, status(), run(name, x), play(), pause() }
  const SITES = __FOYER_SITES__;
  const RULES = __FOYER_RULES__; // selectors from every service's foyer.json, joined
  // What a service says of its own page, where one does: also false, unlike own().
  const says = what => { for (const s of SITES) try { const r = s[what]?.(); if (r != null) return r; } catch { } return null; };
  const own = what => { for (const s of SITES) try { const r = s[what]?.(); if (r) return r; } catch { } return null; };
  //   advert()  whether an advert plays, for a site that can tell for certain
  //   realPress()  true where the site only takes its Skip button from a person: then Foyer presses it as a key, see skipKey
  //   noSkip()  true while the page has no Skip button for certain, which saves looking for one
  //   noPlayButton()  true where no button on the page starts what it is about
  //   subtitles(page), audio(page)  the subtitles and spoken languages: { list(), set(n) }, both async: [{ name, on }], and choosing
  //             one by its place. page has all(selector), which looks
  //             inside web components too, until(test, ms) and wake(), which brings the player's controls up
  //   phone(page)  for a module or extension that uses "phone": a panel for the phone remote, or null when it has nothing to show here:
  //             { title, empty, lines: [{ who, text, quiet }], buttons: [{ id, label, name, on }], press(id), type: { label, button, max }, send(text) }
  const onTitle = () => /\/(watch|play|video|iplayer\/episode|on-demand)\//.test(location.pathname) || !!document.querySelector(either(RULES.watching)); // the page of one title
  const engine = () => own('engine'), stand = () => own('stand');
  const either = (...more) => more.filter(Boolean).join(',') || 'foyer-none';

  const KNOWN = {
    ad: either('.adSkipButton', RULES.skipAd),
    intro: either(RULES.skipIntro), next: either(RULES.nextAtEnd),
  };
  const TEXT = {
    ad: /^skip (this )?(ad|ads|advert|adverts|advertisement|trailer)$/i,
    intro: /^skip( the)? (intro|introduction|opening|recap|credits|ending|outro|preview)$/i,
    next: /^(next episode|play next episode|watch next episode)$/i,
  };
  const label = el => (el.innerText || el.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim();
  // anywhere: also what has to be scrolled to.
  const visible = (el, anywhere) => {
    const b = el.getBoundingClientRect();
    if (b.width < 8 || b.height < 8 || !anywhere && (b.bottom < 0 || b.top > innerHeight)) return false;
    for (let e = el; e; e = e.parentElement || e.getRootNode().host) {
      const s = getComputedStyle(e);
      if (s.visibility === 'hidden' || s.display === 'none' || +s.opacity < 0.1) return false;
    }
    return !el.disabled;
  };
  // What the player says about a break, such as "Programme starts in 0:45" or "Ad 2 of 4", for showing on the phone.
  const SAYS = /\b(starts?|begins?|resumes?|continues?|returns?|back|ends?) in\b|^(ad|advert|advertisement)\b.{0,12}\d/i;
  const countdown = v => over(v, SAYS, /\d/);
  // What an advert is called, on its own or before a little more, such as "Ad · 0:20".
  const NAMED = /^\W*(ad|ads|advert|adverts|advertisement|publicité|annonce|werbung|anzeige|anuncio|publicidad|pubblicità|anúncio|publicidade|reclame|advertentie)(?![\p{L}]).{0,20}$/iu;
  function over(v, words, also) {
    const box = v.getBoundingClientRect();
    for (const r of roots()) {
      const w = document.createTreeWalker(r, NodeFilter.SHOW_TEXT);
      for (let n; (n = w.nextNode());) {
        if (n.data.length > 90 || !words.test(n.data.trim())) continue;
        // The number is often in an element of its own beside the words.
        for (let e = n.parentElement, up = 0; e && up < 3; e = e.parentElement, up++) {
          const t = (e.innerText || '').replace(/\s+/g, ' ').trim();
          if (t.length > 80 || /^(script|style)$/i.test(e.tagName)) break;
          if (also && !also.test(t)) continue;
          const b = e.getBoundingClientRect(), x = b.x + b.width / 2, y = b.y + b.height / 2;
          if (x >= box.left && x <= box.right && y >= box.top - 40 && y <= box.bottom + 40 && visible(e)) return t;
          break;
        }
      }
    }
    return null;
  }
  /* A short video is an advert only when something says so: words over it, a button to skip it, a longer programme that
     played on this page, or another short one before it. By itself it may as well be a clip. */
  let here = {};
  function advert(v, longer) {
    const sure = says('advert'); if (sure != null) return sure;
    if (here.page !== location.pathname) here = { page: location.pathname };
    if (longer || v.duration > 90) { here.long = true; return false; }
    if (v.muted || !(v.duration > 0) || !onTitle()) return false;
    here.first ??= { src: v.currentSrc, length: v.duration };
    if (here.first.src !== v.currentSrc || Math.abs(here.first.length - v.duration) > 1.5) here.more = true;
    const clips = /\b(clips?|trailers?|teasers?)\b/i.test(location.pathname + ' ' + document.title);
    return !!(here.long || here.more && !clips || findSkip(['ad']) || over(v, NAMED));
  }
  // A known button can also say something else (Prime reuses one class), so its text decides when it matches.
  function findSkip(kinds) {
    if (says('noSkip') && !kinds.includes('next')) return null;
    for (const r of roots()) {
      for (const el of r.querySelectorAll('button,[role="button"],a')) {
        // Only reading what is shown makes the browser lay out the page, so most buttons are passed over by their plain text.
        if (!/skip|next|episode/i.test(el.textContent + ' ' + (el.getAttribute('aria-label') || ''))) continue;
        const t = label(el);
        if (t.length > 40) continue;
        for (const k of kinds) if (TEXT[k].test(t) && visible(el)) return { el, kind: k };
      }
      for (const k of kinds) for (const el of r.querySelectorAll(KNOWN[k])) {
        const t = label(el), other = Object.keys(TEXT).find(x => TEXT[x].test(t));
        // A selector may name the button and the box around it. Pressing the box would not reach the button.
        if ((!other || other === k) && visible(el) && ![...el.querySelectorAll(KNOWN[k])].some(e => visible(e))) return { el, kind: k };
      }
    }
    return null;
  }
  /* After a long pause a service may close the stream, and leave a still picture with a button that opens it again. There is
     often no video then, but it is still a paused programme: where it was is remembered, and Play presses the button. */
  let known = null;
  const reopen = () => { const b = RULES.reopen && document.querySelector(RULES.reopen); return b && visible(b) ? b : null; };
  // The end-of-episode button and the permanent "Next episode" control share a name; only auto-press near the end.
  const nearEnd = v => v && isFinite(v.duration) && v.duration > 0 && v.duration - v.currentTime < 150;

  let pressed = new WeakMap(), skipped = 0;
  setInterval(() => {
    const v = video();
    if (!v || !v.src && !v.srcObject && !v.currentSrc) return;
    const kinds = [];
    if (cfg.skipAds && !says('realPress')) kinds.push('ad');
    if (cfg.skipIntros) kinds.push('intro');
    if (cfg.nextEpisode && nearEnd(v)) kinds.push('next');
    if (!kinds.length) return;
    const hit = findSkip(kinds);
    if (hit && Date.now() - (pressed.get(hit.el) || 0) > 5000) {
      pressed.set(hit.el, Date.now());
      hit.el.click();
      skipped++;
    }
  }, 700);

  // Held: another screen is showing, so nothing here may play. Whatever starts late is stopped too.
  let held = false, standHeld = false;
  const stopped = new Set();
  const stopAll = () => {
    const r = stand();
    if (r?.playing) { standHeld = true; r.pause(); }
    for (const root of roots()) for (const m of root.querySelectorAll('video,audio')) if (!m.paused) { stopped.add(m); m.pause(); }
  };
  document.addEventListener('play', () => { if (held) stopAll(); }, true);
  setInterval(() => { if (held) stopAll(); }, 700); // events do not leave web components
  // "Who's watching?" and a request for a profile's PIN: the two questions a service asks that the phone may answer.
  const WHO = /^(who.{0,3}s watching|(choose|select|pick) (a|your|the)? ?profile|which profile)/i;
  const NOT_WHO = /^(add|new|create|edit|manage|done|cancel|close|back|log ?out|sign ?out|help|learn|forgot|settings)\b|(add|edit|manage|create|new) profiles?/i;
  const PIN = /\bpin\b/i, NOT_PIN = /(create|set up|set|choose|change|reset|new) (a |an |your |my )?(new )?(profile )?pin\b/i;
  const outer = e => e.parentElement || e.getRootNode().host;
  const words = el => (el.innerText || '').replace(/\s+/g, ' ').trim();
  function question() {
    const all = [...roots()];
    const boxes = all.flatMap(r => [...r.querySelectorAll('input')]).filter(i => /^(password|tel|text|number)$/.test(i.type) && !/^(cc-|one-time|username|email)/.test(i.autocomplete) && !i.disabled && i.getBoundingClientRect().width > 0
      && (i.maxLength > 0 && i.maxLength <= 8 || /numeric/.test(i.inputMode) || /^(tel|number)$/.test(i.type) || PIN.test([i.name, i.id, i.getAttribute('aria-label')].join(' ').replace(/[-_]/g, ' '))));
    if (boxes.length) {
      // The inputs themselves are often invisible behind drawn ones, so what surrounds them has to be on show instead.
      let box = outer(boxes[0]);
      for (let up = 0; box && up < 8 && !PIN.test(words(box)); up++) box = outer(box);
      const said = box ? words(box) : '', own = box && boxes.filter(i => { for (let e = i; e; e = outer(e)) if (e === box) return true; return false; });
      if (box && said.length < 900 && PIN.test(said) && !NOT_PIN.test(said) && visible(box) && own.length <= 8) {
        const lines = (box.innerText || '').split('\n').map(s => s.trim()).filter(Boolean);
        const wrong = lines.find(s => s.length < 140 && /incorrect|wrong|not right|invalid|try again|doesn.t match/i.test(s));
        const title = lines.find(s => s.length < 140 && PIN.test(s) && s !== wrong && !/^forgot/i.test(s)) || 'Enter the PIN';
        return { kind: 'pin', title, wrong: wrong || null, digits: own.length > 1 ? own.length : own[0].maxLength > 2 && own[0].maxLength <= 8 ? own[0].maxLength : 0, boxes: own, box, id: 'pin ' + title };
      }
    }
    const head = all.flatMap(r => [...r.querySelectorAll('h1,h2,h3,h4,[role="heading"],legend,p,span,div')]).find(e => e.childElementCount < 3 && WHO.test(words(e)) && words(e).length < 60 && visible(e));
    if (!head) return null;
    for (let e = outer(head), up = 0; e && up < 8; e = outer(e), up++) {
      const found = [];
      for (const x of e.querySelectorAll('a,button,[role="button"],[role="link"],[role="option"],[role="radio"],[role="menuitem"],[tabindex="0"]')) {
        if (found.some(f => f.el.contains(x)) || !visible(x)) continue;
        const pic = x.querySelector('img,svg,picture') || [x, ...x.querySelectorAll('*')].find(n => getComputedStyle(n).backgroundImage !== 'none');
        const shown = (x.innerText || '').split('\n').map(s => s.trim()).filter(Boolean)[0], alt = x.getAttribute('aria-label') || x.querySelector('img[alt]')?.alt || '';
        const name = (shown || alt.replace(/^(select|choose|switch to|open)\s+/i, '').replace(/(.s)? profile\b.*$/i, '')).trim();
        if (pic && name && name.length <= 40 && !NOT_WHO.test(name) && !NOT_WHO.test(alt)) found.push({ el: x, name });
      }
      if (found.length) { const names = found.slice(0, 12).map(f => f.name); return { kind: 'profile', title: words(head), choices: names, found, id: 'profile ' + names.join('|') }; }
    }
    return null;
  }
  const same = id => { const q = question(); return q && q.id === id ? q : null; };
  /* Subtitles. A service's own way comes first, then the browser's tracks, then a button that turns them on and off. */
  const pageTools = {
    all: sel => [...roots()].flatMap(r => [...r.querySelectorAll(sel)]),
    async until(test, ms) { for (const end = Date.now() + ms; ;) { const r = test(); if (r) return r; if (Date.now() > end) return null; await new Promise(f => setTimeout(f, 60)); } },
    async wake() {
      const v = video(); if (!v) return; const b = v.getBoundingClientRect();
      // The deepest thing over the picture, since players listen in different places, and some inside web components.
      let e = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2) || v; while (e.shadowRoot?.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2) && e.shadowRoot.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2) !== e) e = e.shadowRoot.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2);
      for (const x of [.4, .5, .6]) { const o = { bubbles: true, cancelable: true, composed: true, clientX: b.x + b.width * x, clientY: b.y + b.height * .8, movementX: 5, movementY: 5 }; e.dispatchEvent(new PointerEvent('pointermove', o)); e.dispatchEvent(new MouseEvent('mousemove', o)); await new Promise(f => setTimeout(f, 50)); }
    },
  };
  function waysTo(kind) {
    const ways = [];
    for (const s of SITES) try { const w = s[kind]?.(pageTools); if (w) ways.push(w); } catch { }
    if (kind !== 'subtitles') return ways;
    const tracks = () => [...(video()?.textTracks || [])].filter(t => /^(subtitles|captions)$/.test(t.kind));
    if (tracks().length) ways.push({
      list: async () => [{ name: 'Off', on: tracks().every(t => t.mode !== 'showing') }, ...tracks().map((t, i) => ({ name: t.label || t.language || `Subtitles ${i + 1}`, on: t.mode === 'showing' }))],
      set: async n => { tracks().forEach((t, i) => { t.mode = i === n - 1 ? 'showing' : 'disabled'; }); },
    });
    const says = b => (b.getAttribute('aria-label') || b.title || b.innerText || '').replace(/\s+/g, ' ').trim();
    const button = () => pageTools.all('button,[role="button"],[role="switch"]').find(b => /^((turn|switch) (on|off) )?(subtitles|captions|closed captions|cc)( (on|off))?$/i.test(says(b)));
    const isOn = b => { const a = b.getAttribute('aria-pressed') ?? b.getAttribute('aria-checked'); if (a != null) return a === 'true'; const t = says(b); return /^(turn|switch) off/i.test(t) || / on$/i.test(t) ? true : /^(turn|switch) on/i.test(t) || / off$/i.test(t) ? false : null; };
    const found = async () => button() || (await pageTools.wake(), await pageTools.until(button, 1200));
    ways.push({
      list: async () => { const b = await found(); if (!b) return null; const on = isOn(b); return on == null ? [{ name: 'Turn on or off', on: false }] : [{ name: 'Off', on: !on }, { name: 'On', on }]; },
      set: async n => { const b = await found(), on = b && isOn(b); if (b && (on == null || on !== (n === 1))) b.click(); },
    });
    return ways;
  }
  // Takes a moment, and pages are only ever asked things they can answer at once, so the answer is fetched afterwards.
  let choices = { busy: false, list: null }; const way = {};
  async function readChoices(kind, n, name) {
    if (choices.busy) return; choices = { busy: true, list: null }; let list = null;
    try {
      if (n != null && way[kind]) { const w = way[kind], now = await w.list(); if (now?.[n]?.name === name) { await w.set(n); await new Promise(r => setTimeout(r, 250)); } list = await w.list(); }
      else for (const w of waysTo(kind)) { list = await w.list().catch(() => null); if (list?.length) { way[kind] = w; break; } }
    } catch { }
    choices = { busy: false, list: list?.length ? list.slice(0, 150) : null };
  }
  /* Panels for the phone. What a module says is cut down to plain text here, so that a page can put nothing else on the phone. */
  const cut = (t, n) => String(t ?? '').slice(0, n);
  function panels() {
    return SITES.filter(s => s.from && s.phone).map(s => { try { const p = s.phone(pageTools); return p && { id: s.from, is: p }; } catch { return null; } }).filter(Boolean);
  }
  let asked = { at: 0, is: null };
  // That Enter is for the button alone: neither the player nor anything a module has put over the page should act on it.
  let skipTill = 0, ownAt = 0;
  for (const t of ['keydown', 'keypress', 'keyup']) addEventListener(t, e => { if (e.key === 'Enter' && Date.now() < skipTill) e.stopImmediatePropagation(); }, true);
  const api = {
    /** Starts reading what there is to choose from, subtitles or audio, or choosing one. False where nothing plays. */
    choices(kind, n, name) { if (stand() || !video()) return false; readChoices(kind, n, name); return true; },
    choicesNow() { return choices; },
    /** The panels modules have for the phone; brief is only enough to show that there is one, and what was said last. */
    panels(brief) {
      return panels().map(({ id, is }) => {
        const all = (is.lines || []).slice(-60).map(l => ({ who: cut(l.who, 60), text: cut(l.text, 600), quiet: !!l.quiet }));
        return brief ? { id, title: cut(is.title, 40), last: all.at(-1) || null, count: all.length } : { id, title: cut(is.title, 40), empty: cut(is.empty, 120), lines: all,
          buttons: (is.buttons || []).slice(0, 8).map(b => ({ id: cut(b.id, 40), label: cut(b.label, 24), name: cut(b.name, 60), on: b.on == null ? null : !!b.on })),
          type: is.type ? { label: cut(is.type.label, 60), button: cut(is.type.button || 'Send', 20), max: Math.min(2000, is.type.max || 500) } : null };
      });
    },
    /** A press on one of a panel's buttons, or text typed for it. */
    panelDo(id, button, text) {
      const p = panels().find(p => p.id === id)?.is; if (!p) return false;
      if (text != null) return !!p.type && p.send(cut(text, Math.min(2000, p.type.max || 500))) !== false;
      return (p.buttons || []).some(b => b.id === button) && p.press(button) !== false;
    },
    /** What the page wants to know before it goes on, if it is one of those two questions. */
    asks() {
      if (Date.now() - asked.at > 500) { const q = question(); asked = { at: Date.now(), is: q && { id: q.id, kind: q.kind, title: q.title, choices: q.choices, digits: q.digits, wrong: q.wrong } }; }
      return asked.is;
    },
    // Each answers only the question it was meant for, in case the page has moved on.
    choose(id, n) { const q = same(id), c = q?.found?.[n]; if (!c) return false; c.el.click(); asked.at = 0; return true; },
    pinBox(id, n) {
      const q = same(id); if (q?.kind !== 'pin') return 0;
      if (n === 0) for (const b of q.boxes) if (b.value) { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(b, ''); b.dispatchEvent(new Event('input', { bubbles: true })); }
      if (n === 0 || q.boxes.length > 1) q.boxes[Math.min(n, q.boxes.length - 1)].focus();
      asked.at = 0; return q.boxes.length;
    },
    pinGo(id) {
      const q = same(id); if (q?.kind !== 'pin' || q.wrong) return false;
      const b = [...q.box.querySelectorAll('button,[role="button"],input[type="submit"]')].find(e => /^(continue|submit|enter|ok|okay|confirm|done|next|save|unlock|watch)( pin)?$/i.test(label(e) || e.value || '') && visible(e));
      if (b) b.click(); return !!b;
    },
    configure(c) { Object.assign(cfg, c); },
    status() {
      const r = stand();
      if (r) return { volume: 1, muted: false, rate: 1, canRate: false, canSkip: false, skipped: 0, audioOnly: true, ...r.status() };
      const v = video();
      if (reopen()) return { volume: 1, muted: false, rate: 1, skipped, note: null, advert: false, position: null, duration: null, ...(known?.page === location.pathname ? known.is : {}), playing: false, canSkip: false };
      if (!v) return null;
      // A service's own player may be one that has just ended, and then it throws or knows nothing.
      const n = engine(), told = f => { try { const x = n[f]() / 1000; return x > 0 ? x : null; } catch { return null; } };
      const is = {
        playing: !v.paused && !v.ended, position: n && told('getCurrentTime') || v.currentTime,
        duration: n && told('getDuration') || (isFinite(v.duration) ? v.duration : null),
        volume: v.volume, muted: v.muted, rate: v.playbackRate, canSkip: !!findSkip(['ad', 'intro']), skipped, note: null, realPress: says('realPress') === true,
        advert: advert(v, n && told('getDuration') > 90),
      };
      if (says('advert') !== false) is.note = countdown(v); // otherwise it could only be something said in the subtitles
      if (is.duration > 90) known = { page: location.pathname, is };
      return is;
    },
    // Used when the view is put behind another screen.
    hold() { held = true; stopAll(); },
    release() {
      held = false;
      if (standHeld) { standHeld = false; stand()?.play(); }
      if (stopped.size) reopen()?.click();
      for (const m of stopped) if (m.isConnected && m.paused) m.play().catch(() => {});
      stopped.clear();
    },
    /** Where Skip has to be pressed for real: puts the keyboard on the button, and answers true once Enter will press it. own: nobody asked, it is the setting that wants it. */
    skipKey(own) {
      if (!says('realPress') || stand()) return false;
      const was = document.activeElement;
      // By itself it never takes the keyboard from somebody who writes, and it gives the button time to work.
      if (own && (!cfg.skipAds || held || Date.now() - ownAt < 2500 || was?.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(was?.tagName))) return false;
      const b = findSkip(['ad'])?.el; if (!b) return false;
      b.focus({ preventScroll: true }); if (document.activeElement !== b) return false;
      if (own) { ownAt = Date.now(); skipped++; setTimeout(() => { if (document.activeElement === b || document.activeElement === document.body) { b.blur(); if (was?.isConnected && was !== document.body) was.focus({ preventScroll: true }); } }, 500); }
      skipTill = Date.now() + 800; return true;
    },
    command(name, x) {
      const r = stand();
      if (r) return r.run(name, x);
      if (name === 'skip') { const h = findSkip(['ad', 'intro']); if (h) h.el.click(); return !!h; }
      if (name === 'next') { const h = findSkip(['next']); if (h) { h.el.click(); return true; }
        const b = document.querySelector(either(RULES.next));
        if (b) b.click(); return !!b; }
      const closed = reopen();
      if (closed) { if (name === 'play' || name === 'toggle') closed.click(); return name === 'play' || name === 'toggle' || name === 'pause'; }
      const v = video(), n = engine();
      if (!v) return false;
      if (name === 'toggle') name = v.paused ? 'play' : 'pause';
      if (name === 'play') n ? n.play() : v.play().catch(() => {});
      else if (name === 'pause') n ? n.pause() : v.pause();
      else if (name === 'seekBy' || name === 'seekTo') {
        const now = n ? n.getCurrentTime() / 1000 : v.currentTime;
        const t = Math.max(0, name === 'seekBy' ? now + x : x);
        n ? n.seek(t * 1000) : v.currentTime = t;
      }
      else if (name === 'volume') { v.volume = Math.min(1, Math.max(0, x)); if (x > 0) v.muted = false; }
      else if (name === 'mute') v.muted = x == null ? !v.muted : !!x;
      else if (name === 'rate') v.playbackRate = Math.min(2, Math.max(0.5, x));
      else return false;
      return true;
    },
    // Starts what this title page is for. Answers 'playing' once it is, 'pressed' after pressing the page's own Play button.
    // Never presses anything that rents, buys, subscribes or plays a trailer.
    // follow: go where the button leads instead of pressing it, for when presses have done nothing.
    start(follow) {
      if (held || window !== top) return null;
      const r = stand();
      if (r) { if (!r.playing) r.play(); return 'playing'; }
      // Some, such as iPlayer, have a player ready behind the Play button, but it stays empty until that is pressed.
      const closed = reopen(); if (closed) { closed.click(); return 'pressed'; }
      const first = document.querySelector(either(RULES.playFirst));
      if (first && visible(first)) { first.click(); return 'pressed'; }
      const v = video(), watching = onTitle();
      if (v && watching && !v.paused && !v.muted && v.currentTime > 0) return 'playing'; // an advert before it counts
      if (v && watching && (v.duration > 90 || v.duration === Infinity)) {
        if (!v.paused) return 'playing';
        const n = engine(); n ? n.play() : v.play().catch(() => {});
        return 'waiting';
      }
      const NO = /trailer|licen[cs]e|rent|buy|£|\$|€|trial|subscri|join|sign|log ?in|add to|with ads? plan|\b(ad|advert)s?[-\s\u2010-\u2015]?free\b|(without|no) ad(vert)?s\b|upgrade/i;
      // Nor a button that leads to such a page, whatever it says.
      const SELLS = /(premium|subscri(be|ption)s?|upgrade|checkout|plans|offers)\/?$/i, sells = el => { const h = el.closest('a')?.href; try { return !!h && SELLS.test(new URL(h).pathname); } catch { return false; } };
      const YES = /^(play|resume|continue|continue watching|watch now|watch again|start watching|begin watching|watch|watch with prime)\b/i;
      // The same in other languages. These have to be all that the button says, apart from an episode and "now": "Ver" plays, "Ver detalles" does not.
      const EP = '(?:[a-z.]{1,10} ?\\d+[\\s:,.-]*){1,2}', NOW = '(?:maintenant|jetzt|ahora|ora|adesso|agora|nu)';
      const ELSEWHERE = new RegExp(`^(?:${EP})?(?:${NOW} )?(?:` + [
        'lire|lecture|regarder|reprendre(?: la lecture)?|continuer(?: la lecture| a regarder)?|commencer(?: a regarder)?', // French
        'abspielen|wiedergeben|ansehen|anschauen|fortsetzen|weiterschauen|weiter ansehen', // German
        'reproducir|ver|reanudar|continuar(?: viendo)?|seguir viendo|empezar a ver', // Spanish
        'riproduci|guarda|riprendi|continua(?: a guardare)?|inizia a guardare', // Italian
        'reproduzir|assistir|retomar|continuar (?:assistindo|a ver)|comecar a (?:assistir|ver)', // Portuguese
        'afspelen|bekijken|kijken|hervatten|verder kijken|verderkijken', // Dutch
      ].join('|') + `)(?: ${NOW})?(?:[\\s:,.-]+${EP})?$`);
      const NOT_THERE = /bande[- ]annonce|abonn|louer|location|acheter|essai|sans pub|connexion|kaufen|leihen|mieten|probe|werbefrei|anmelden|comprar|alquil|suscri|prueba|sin anuncios|iniciar sesion|acquist|noleggi|abbon|prova|senza pubblicita|accedi|alug|assin(e|ar|atura)|sem anuncios|entrar|huren|kopen|zonder reclame|inloggen/;
      const bare = s => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/\s+/g, ' ').trim();
      if (says('noPlayButton')) return null;
      const OWN = either(RULES.play);
      for (const strict of [true, false]) for (const root of roots()) for (const el of root.querySelectorAll(strict ? OWN : 'a,button,[role="button"]')) {
        const t = label(el) || (el.getAttribute('aria-label') || '');
        const all = t + ' ' + (el.getAttribute('aria-label') || '');
        if (t.length > 60 || NO.test(all) || NOT_THERE.test(bare(all)) || !(YES.test(t) || ELSEWHERE.test(bare(t)) || strict && !t) || sells(el) || !visible(el)) continue;
        if (follow && el.href && new URL(el.href).origin === location.origin) location.href = el.href; else el.click();
        return 'pressed';
      }
      return null;
    },
    // On a show's page: plays the episode with this name, choosing its season first if need be. Presses nothing else.
    startEpisode(season, title) {
      if (held || window !== top) return null;
      if (/\/(play|video)\//.test(location.pathname)) return 'playing';
      const plain = s => (s || '').toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, ' ').trim(), want = ' ' + plain(title) + ' ';
      const all = [...roots()], hits = [];
      const says = el => ' ' + plain((el.getAttribute('aria-label') || '') + ' ' + (el.innerText || '')) + ' ';
      const other = t => { const m = t.match(/ (?:season|s) ?(\d+) /); return m && +m[1] !== season; };
      for (const r of all) for (const el of r.querySelectorAll('a[href*="/play/"],a[href*="/video/"],[data-testid*="episode"] a,[data-testid*="episode"] button,[data-testid^="set-item"]')) {
        const t = says(el);
        // Where the text says "Episode 2 Hands ...", the title has to follow the number: the words can also turn up in another episode's description.
        const numbered = / episode \d+ /.test(t);
        if ((numbered ? new RegExp(' episode \\d+' + want).test(t) : t.includes(want)) && !other(t) && visible(el, true) && !/ (trailer|extras?|download) /.test(t)) hits.push([t.length, el]);
      }
      if (hits.length) { hits.sort((a, b) => a[0] - b[0])[0][1].click(); return 'pressed'; }
      const named = new RegExp('^season ' + season + '( |$)'), any = /^season \d+( |$)/;
      const picks = all.flatMap(r => [...r.querySelectorAll('button,[role="tab"],[role="option"],[role="menuitem"],li')]).filter(el => any.test(plain(label(el))) && plain(label(el)).length < 40 && visible(el, true));
      const right = picks.find(el => named.test(plain(label(el))) && el.getAttribute('aria-selected') !== 'true');
      if (Date.now() - (api.pickedAt || 0) > 2500) { const el = right || picks[0]; if (el) { api.pickedAt = Date.now(); el.scrollIntoView({ block: 'center' }); el.click(); } }
      return 'looking';
    },
    // Fills the screen with the player itself where the page shows it small. False if it fills the page already, or cannot.
    async full() {
      const v = video(); if (!v || window !== top || api.covered) return false; // covered: a module has put something over the page, and the picture is part of that
      if (document.fullscreenElement) return true;
      const size = e => e.getBoundingClientRect(), b = size(v);
      if (b.width >= innerWidth * .95 && b.height >= innerHeight * .9 || b.width < 200) return false;
      // The largest element around the video that is still only the player, so that its controls come along.
      const up = e => e.parentElement || e.getRootNode().host;
      let box = v;
      for (let e = up(v); e && e !== document.body && e !== document.documentElement; e = up(e)) {
        const c = size(e); if (c.width * c.height > b.width * b.height * 1.12) break;
        if (c.width >= b.width - 4 && c.height >= b.height - 4) box = e;
      }
      try { await box.requestFullscreen(); } catch { return false; }
      return true;
    },
    // Once the window has its new size: whether the picture really has all of it. Some players keep the size they had on the
    // page, or measure the window while it is still growing.
    async fill() {
      if (api.covered) return true;
      const wait = ms => new Promise(r => setTimeout(r, ms)), up = e => e.parentElement || e.getRootNode().host;
      for (let i = 0, was = ''; i < 20; i++) { const now = innerWidth + 'x' + innerHeight; if (now === was) break; was = now; await wait(120); }
      const v = video(); if (!v || window !== top) return false;
      // Bars at both sides, or above and below, are the shape of the film. Room at one side only is a mistake.
      const filled = () => {
        const b = v.getBoundingClientRect(), even = (a, z, all) => Math.abs(a - (all - z)) < all * .03;
        return (b.width >= innerWidth * .95 || b.height >= innerHeight * .95) && even(b.left, b.right, innerWidth) && even(b.top, b.bottom, innerHeight);
      };
      if (filled()) return true;
      dispatchEvent(new Event('resize')); await wait(120);
      if (filled()) return true;
      if (!document.fullscreenElement) { await api.full(); await wait(500); if (filled()) return true; }
      const box = document.fullscreenElement, old = [];
      if (!box || box === v) return filled();
      for (let e = v; e && e !== box; e = up(e)) if (e.style) {
        old.push([e, e.getAttribute('style')]);
        for (const [k, x] of [['width', '100%'], ['height', '100%'], ['max-width', 'none'], ['max-height', 'none'], ['padding', '0']]) e.style.setProperty(k, x, 'important');
      }
      document.addEventListener('fullscreenchange', () => { for (const [e, s] of old) s == null ? e.removeAttribute('style') : e.setAttribute('style', s); }, { once: true });
      return filled();
    },
    // What this page is about, for "save".
    page() {
      const meta = n => document.querySelector(`meta[property="${n}"],meta[name="${n}"]`)?.content || null;
      const player = document.querySelector('[data-uia="video-title"] h4,[data-uia="video-title"],.atvwebplayersdk-title-text,.show-title-link,.title-field')?.innerText;
      const art = document.querySelector('[data-automation-id="title"],.previewModal--player-titleTreatment-logo,h1');
      // Every place that may say which episode it is, with the words of separate elements kept apart.
      const spread = el => { const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), t = []; for (let n; (n = w.nextNode());) if (n.data.trim()) t.push(n.data.trim()); return t.join(' '); };
      const tags = [...roots()].flatMap(r => [...r.querySelectorAll(either(RULES.episode))].map(spread)), said = navigator.mediaSession?.metadata;
      return { episode: [...tags, said && [said.title, said.album, said.artist].filter(Boolean).join(', '), meta('og:title'), document.title, document.querySelector('h1')?.innerText].filter(Boolean),
        player: player || null, media: navigator.mediaSession?.metadata?.title || null, og: meta('og:title'), heading: (art && (art.innerText || art.alt || art.title)) || null,
        doc: document.title, image: meta('og:image'), url: location.href };
    },
  };
  /* A short text over the page for a few seconds, above a video that fills the screen too. */
  let shown = null, sky = null;
  /* An emoji rises over the whole picture, a few at a time, with the name of who sent it. */
  const rise = (who, emoji) => {
    if (!sky?.isConnected) { sky = document.createElement('div'); sky.popover = 'manual'; sky.dataset.foyer = 'emoji'; document.documentElement.append(sky); Object.assign(sky.style, { position: 'fixed', inset: 0, width: '100vw', height: '100vh', maxWidth: 'none', maxHeight: 'none', margin: 0, padding: 0, border: 0, background: 'none', overflow: 'hidden', pointerEvents: 'none' }); }
    try { sky.hidePopover(); } catch { } try { sky.showPopover(); } catch { }
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches, x = 12 + Math.random() * 70; if (sky.children.length > 40) return;
    for (let i = 0; i < (still ? 1 : 5); i++) {
      const e = document.createElement('div'), size = i ? 34 + Math.random() * 30 : 76, side = (Math.random() - .5) * 12; e.textContent = emoji;
      Object.assign(e.style, { position: 'absolute', left: `${Math.min(94, Math.max(2, x + (i ? (Math.random() - .5) * 18 : 0)))}%`, bottom: still ? '20%' : '-12vh', font: `${size}px/1.1 "Segoe UI Emoji",sans-serif`, textAlign: 'center', willChange: 'transform' });
      if (!i && who) { const n = document.createElement('div'); n.textContent = who; Object.assign(n.style, { font: '600 17px/1.3 "Segoe UI",system-ui,sans-serif', color: '#fff', textShadow: '0 1px 4px #000,0 0 12px #000' }); e.append(n); }
      sky.append(e);
      const a = e.animate(still ? [{ opacity: 0 }, { opacity: 1, offset: .1 }, { opacity: 1, offset: .8 }, { opacity: 0 }] : [{ transform: 'none', opacity: 0 }, { opacity: 1, offset: .12 }, { transform: `translate(${side / 2}vw,-50vh) rotate(${side}deg)`, opacity: 1, offset: .65 }, { transform: `translate(${side}vw,-82vh) rotate(${-side}deg)`, opacity: 0 }], { duration: still ? 2600 : 3200 + Math.random() * 1400, delay: i * 130, easing: 'cubic-bezier(.2,.6,.4,1)', fill: 'both' });
      a.onfinish = () => { e.remove(); if (!sky.children.length) try { sky.hidePopover(); } catch { } };
    }
  };
  api.over = (who, text) => {
    if (/^\p{Extended_Pictographic}[\u{fe0f}\u{1f3fb}-\u{1f3ff}]*$/u.test(text)) return rise(who, text);
    if (!shown?.isConnected) {
      shown = document.createElement('div'); shown.popover = 'manual'; document.documentElement.append(shown);
      Object.assign(shown.style, { position: 'fixed', inset: 'auto auto 14% 3%', margin: 0, padding: 0, border: 0, background: 'none', maxWidth: '34vw', overflow: 'visible', pointerEvents: 'none', display: 'flex', flexDirection: 'column', gap: '8px', alignItems: 'flex-start' });
    }
    const line = document.createElement('div'), name = document.createElement('b');
    name.textContent = who ? who + ' ' : ''; line.append(name, text.slice(0, 300)); name.style.color = '#ffc65c';
    Object.assign(line.style, { font: `20px/1.3 "Segoe UI",system-ui,sans-serif`, color: '#fff', background: 'rgb(8 20 23 / .82)', padding: '8px 14px', borderRadius: '12px', overflowWrap: 'anywhere', transition: 'opacity .4s' });
    shown.append(line); while (shown.children.length > 4) shown.firstChild.remove();
    try { shown.hidePopover(); } catch { } try { shown.showPopover(); } catch { } // again, so that it is above whatever went full screen since
    setTimeout(() => { line.style.opacity = 0; setTimeout(() => { line.remove(); if (!shown.children.length) try { shown.hidePopover(); } catch { } }, 450); }, 6500);
  };
  Object.defineProperty(window, '__foyer', { value: api });
})();
