// Runs inside every page Foyer opens (and its frames). Reads and drives the main video, and presses the
// skip buttons a service itself puts on screen. __FOYER_CFG__ is replaced by the host.
(() => {
  if (window.__foyer) return;
  const cfg = __FOYER_CFG__;

  // Disney+ builds its player from web components, so look inside open shadow roots too.
  function* roots(root = document) {
    yield root;
    for (const el of root.querySelectorAll('*')) if (el.shadowRoot) yield* roots(el.shadowRoot);
  }
  const video = () => {
    let best = null, area = 0;
    for (const r of roots()) for (const v of r.querySelectorAll('video')) {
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
  const own = what => { for (const s of SITES) try { const r = s[what]?.(); if (r) return r; } catch { } return null; };
  const engine = () => own('engine'), stand = () => own('stand');
  const either = (...more) => more.filter(Boolean).join(',') || 'foyer-none';

  const KNOWN = {
    ad: either('.ytp-skip-ad-button,.ytp-ad-skip-button-modern,.ytp-ad-skip-button,.adSkipButton', RULES.skipAd),
    intro: either(RULES.skipIntro), next: either(RULES.nextAtEnd),
  };
  const TEXT = {
    ad: /^skip (this )?(ad|ads|advert|adverts|advertisement|trailer)$/i,
    intro: /^skip( the)? (intro|introduction|opening|recap|credits|ending|outro|preview)$/i,
    next: /^(next episode|play next episode|watch next episode)$/i,
  };
  const label = el => (el.innerText || el.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim();
  const visible = el => {
    const b = el.getBoundingClientRect();
    if (b.width < 8 || b.height < 8 || b.bottom < 0 || b.top > innerHeight) return false;
    for (let e = el; e; e = e.parentElement || e.getRootNode().host) {
      const s = getComputedStyle(e);
      if (s.visibility === 'hidden' || s.display === 'none' || +s.opacity < 0.1) return false;
    }
    return !el.disabled;
  };
  // What the player says about a break, such as "Programme starts in 0:45" or "Ad 2 of 4", for showing on the phone.
  const SAYS = /\b(starts?|begins?|resumes?|continues?|returns?|back|ends?) in\b|^(ad|advert|advertisement)\b.{0,12}\d/i;
  function countdown(v) {
    const box = v.getBoundingClientRect();
    for (const r of roots()) {
      const w = document.createTreeWalker(r, NodeFilter.SHOW_TEXT);
      for (let n; (n = w.nextNode());) {
        if (n.data.length > 90 || !SAYS.test(n.data)) continue;
        // The number is often in an element of its own beside the words.
        for (let e = n.parentElement, up = 0; e && up < 3; e = e.parentElement, up++) {
          const t = (e.innerText || '').replace(/\s+/g, ' ').trim();
          if (t.length > 80 || /^(script|style)$/i.test(e.tagName)) break;
          if (!/\d/.test(t)) continue;
          const b = e.getBoundingClientRect(), x = b.x + b.width / 2, y = b.y + b.height / 2;
          if (x >= box.left && x <= box.right && y >= box.top - 40 && y <= box.bottom + 40 && visible(e)) return t;
          break;
        }
      }
    }
    return null;
  }
  // A known button can also say something else (Prime reuses one class), so its text decides when it matches.
  function findSkip(kinds) {
    for (const r of roots()) {
      for (const el of r.querySelectorAll('button,[role="button"],a')) {
        const t = label(el);
        if (t.length > 40) continue;
        for (const k of kinds) if (TEXT[k].test(t) && visible(el)) return { el, kind: k };
      }
      for (const k of kinds) for (const el of r.querySelectorAll(KNOWN[k])) {
        const t = label(el), other = Object.keys(TEXT).find(x => TEXT[x].test(t));
        if ((!other || other === k) && visible(el)) return { el, kind: k };
      }
    }
    return null;
  }
  // The end-of-episode button and the permanent "Next episode" control share a name; only auto-press near the end.
  const nearEnd = v => v && isFinite(v.duration) && v.duration > 0 && v.duration - v.currentTime < 150;

  let pressed = new WeakMap(), skipped = 0;
  setInterval(() => {
    const v = video();
    if (!v || !v.src && !v.srcObject && !v.currentSrc) return;
    const kinds = [];
    if (cfg.skipAds) kinds.push('ad');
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
  const api = {
    configure(c) { Object.assign(cfg, c); },
    status() {
      const r = stand();
      if (r) return { volume: 1, muted: false, rate: 1, canRate: false, canSkip: false, skipped: 0, audioOnly: true, ...r.status() };
      const v = video();
      if (!v) return null;
      // A service's own player may be one that has just ended, and then it throws or knows nothing.
      const n = engine(), says = f => { try { const x = n[f]() / 1000; return x > 0 ? x : null; } catch { return null; } };
      return {
        playing: !v.paused && !v.ended, position: n && says('getCurrentTime') || v.currentTime,
        duration: n && says('getDuration') || (isFinite(v.duration) ? v.duration : null),
        volume: v.volume, muted: v.muted, rate: v.playbackRate, canSkip: !!findSkip(['ad', 'intro']), skipped, note: countdown(v),
      };
    },
    // Used when the view is put behind another screen.
    hold() { held = true; stopAll(); },
    release() {
      held = false;
      if (standHeld) { standHeld = false; stand()?.play(); }
      for (const m of stopped) if (m.isConnected && m.paused) m.play().catch(() => {});
      stopped.clear();
    },
    command(name, x) {
      const r = stand();
      if (r) return r.run(name, x);
      if (name === 'skip') { const h = findSkip(['ad', 'intro']); if (h) h.el.click(); return !!h; }
      if (name === 'next') { const h = findSkip(['next']); if (h) { h.el.click(); return true; }
        const b = document.querySelector(either('.ytp-next-button', RULES.next));
        if (b) b.click(); return !!b; }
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
    start() {
      if (held || window !== top) return null;
      const r = stand();
      if (r) { if (!r.playing) r.play(); return 'playing'; }
      // Some, such as iPlayer, have a player ready behind the Play button, but it stays empty until that is pressed.
      const first = document.querySelector(either(RULES.playFirst));
      if (first && visible(first)) { first.click(); return 'pressed'; }
      const v = video(), watching = /\/(watch|play|video|iplayer\/episode|on-demand)\//.test(location.pathname) || !!document.querySelector(either(RULES.watching));
      if (v && watching && (v.duration > 90 || v.duration === Infinity)) {
        if (!v.paused) return 'playing';
        const n = engine(); n ? n.play() : v.play().catch(() => {});
        return 'waiting';
      }
      const NO = /trailer|licen[cs]e|rent|buy|£|\$|€|trial|subscri|join|sign|log ?in|add to|with ads? plan/i;
      const YES = /^(play|resume|continue|continue watching|watch now|watch again|start watching|begin watching|watch|watch with prime)\b/i;
      const OWN = either(RULES.play);
      for (const strict of [true, false]) for (const root of roots()) for (const el of root.querySelectorAll(strict ? OWN : 'a,button,[role="button"]')) {
        const t = label(el) || (el.getAttribute('aria-label') || '');
        const all = t + ' ' + (el.getAttribute('aria-label') || '');
        if (t.length > 60 || NO.test(all) || !(YES.test(t) || strict && !t) || !visible(el)) continue;
        el.click();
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
        if ((numbered ? new RegExp(' episode \\d+' + want).test(t) : t.includes(want)) && !other(t) && visible(el) && !/ (trailer|extras?|download) /.test(t)) hits.push([t.length, el]);
      }
      if (hits.length) { hits.sort((a, b) => a[0] - b[0])[0][1].click(); return 'pressed'; }
      const named = new RegExp('^season ' + season + '( |$)'), any = /^season \d+( |$)/;
      const picks = all.flatMap(r => [...r.querySelectorAll('button,[role="tab"],[role="option"],[role="menuitem"],li')]).filter(el => any.test(plain(label(el))) && plain(label(el)).length < 40 && visible(el));
      const right = picks.find(el => named.test(plain(label(el))) && el.getAttribute('aria-selected') !== 'true');
      if (Date.now() - (api.pickedAt || 0) > 2500) { const el = right || picks[0]; if (el) { api.pickedAt = Date.now(); el.click(); } }
      return 'looking';
    },
    // Fills the screen with the player itself where the page shows it small. False if it fills the page already, or cannot.
    async full() {
      const v = video(); if (!v || window !== top) return false;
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
      await new Promise(r => setTimeout(r, 350));
      const now = size(v);
      if (now.width < innerWidth * .9 && now.height < innerHeight * .9) {
        // Some players keep the size they had on the page.
        const old = [];
        for (let e = v; e && e !== box; e = up(e)) { old.push([e, e.getAttribute('style')]); for (const [k, x] of [['width', '100%'], ['height', '100%'], ['max-width', 'none'], ['max-height', 'none'], ['padding', '0']]) e.style.setProperty(k, x, 'important'); }
        document.addEventListener('fullscreenchange', () => { for (const [e, s] of old) s == null ? e.removeAttribute('style') : e.setAttribute('style', s); }, { once: true });
      }
      return true;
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
  Object.defineProperty(window, '__foyer', { value: api });
})();
