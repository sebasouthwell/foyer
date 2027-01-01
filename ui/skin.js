'use strict';
/* Puts on the skin in use: colours, letters, logo and effects. The PC's screens and the phone's page both use this file.
   Everything it works from is data (see "Skins" in docs/app-standard.md). */
const skin = (() => {
  const root = document.documentElement, base = location.protocol === 'https:' ? 'https://foyer-skins.example' : '/skins';
  const at = file => `${base}/${now.id}/${file}`;
  const heard = new Map();
  let now = null, sig = '', mood = '', font = null;

  /* Which kind of story a title is. Its genres say so; without any, its description may. */
  const GENRES = [['horror', /horror/i, /\b(haunt|ghost|vampire|demon|terrif|horror)/i], ['science-fiction', /sci/i, /\b(space|alien|robot|galax|planet|android|spaceship|time travel)/i],
    ['fantasy', /fantas/i, /\b(magic|wizard|witch|dragon|sorcer|curse|enchant|kingdom|prophecy)/i], ['crime', /crime/i, /\b(murder|detective|killer|heist|police|crime|conspiracy)/i],
    ['romance', /roman/i, /\b(falls? in love|love story|romance|romantic|wedding)/i], ['history', /histor|war|western/i, /\b(century|world war|empire|victorian|histor)/i],
    ['documentary', /document|reality|sport/i, /\b(documentary|true story of)/i], ['family', /kid|family|animat/i, /\b(for children|family film)/i], ['comedy', /comed/i, /\b(comedy|hilarious)/i],
    ['action', /action/i, /\b(battle|assassin|mercenar|mission)/i], ['thriller', /myster|thriller/i, null], ['drama', /drama/i, null]];
  const FRAMES = ['gilt', 'wood', 'mount', 'gilt', 'silver', 'wood', 'gilt'];
  const MIND = /\b(psycholog|psychotic|psychopath|paranoi|sanity|insan|delusion|hallucinat|obsess|gasligh|amnesia|unravel|unhinged|asylum|manipulat|twisted)/i;
  function genre(i) {
    if (!i) return '';
    // The ones that play with the mind come first, whatever else they are filed under.
    if (MIND.test(`${i.title || ''} ${i.text || ''}`) && (!i.genres?.length || /myster|thriller|horror|drama/i.test(i.genres.join(' ')))) return 'thriller';
    if (!i.genres?.length && heard.has(i.title)) i = heard.get(i.title); // a film with the same name tells what kind of story it is
    if (i.genres?.length) { const g = i.genres.join(' '); return GENRES.find(([, re]) => re.test(g))?.[0] || ''; }
    const words = `${i.title || ''} ${i.text || ''}`; return GENRES.find(([, , re]) => re?.test(words))?.[0] || '';
  }

  /* Colours follow the title being looked at, when the skin has one for its genre. */
  function follow(item) {
    if (!now) return;
    root.toggleAttribute('data-old-page', !!item && now.antique.includes(item.kind));
    const g = genre(item), m = now.genres?.[g], next = m ? g : '';
    if (next === mood) return; mood = next;
    root.style.setProperty('--bulb', m?.colour || now.colours.bulb);
    effects.use(m?.effect ? [...now.effects.filter(e => e.kind !== m.effect), { kind: m.effect, amount: .55, speed: .5, colour: m.colour }] : now.effects, m?.colour || now.colours.bulb);
  }

  /* An old binding for the kinds of title the skin names, in a leather that suits the story. */
  function bind(el, item) {
    if (item.genres?.length && heard.size < 3000) heard.set(item.title, item);
    if (now?.framed?.includes(item.kind)) { let n = 0; for (const c of item.title || '') n = n * 31 + c.codePointAt(0) >>> 0; el.dataset.framed = FRAMES[n % FRAMES.length]; } // a title keeps its frame
    if (now?.held.includes(item.kind)) queueMicrotask(() => hold(el, item)); // the caller is still building the cover
    if (!now?.antique.includes(item.kind)) return;
    el.dataset.old = ''; const c = now.genres?.[genre(item)]?.colour; if (c) el.style.setProperty('--leather', c);
  }

  /* A cover frozen in crystal under a sigil. Both are drawn from the title, so each title keeps its own. */
  // Only sigils on screen turn. The angle comes from the clock, so a list drawn again does not set them back.
  const turning = (cover, on) => { if (on && !cover.classList.contains('near')) cover.querySelector('.sigil').style.animationDelay = `-${(performance.now() / 1000 % 70).toFixed(2)}s`; cover.classList.toggle('near', on); };
  const near = new IntersectionObserver(seen => seen.forEach(s => turning(s.target, s.isIntersecting)));
  function hold(el, item) {
    const cover = el.querySelector('.poster, .art'); if (!cover || cover.querySelector('.sigil')) return;
    let h = 2166136261; for (const ch of item.title || '') h = Math.imul(h ^ ch.codePointAt(0), 16777619);
    const rand = (a, b) => { h = Math.imul(h ^ h >>> 15, 2246822519) + 0x9e3779b9 | 0; const z = Math.imul(h ^ h >>> 13, 3266489917); return a + ((z ^ z >>> 16) >>> 0) / 4294967296 * (b - a); };
    const f = n => n.toFixed(1), path = (pts, shut) => 'M' + pts.map(p => p.map(f).join(' ')).join('L') + (shut ? 'Z' : '');
    const svg = (cls, box, body) => { const t = document.createElement('template'); t.innerHTML = `<svg class="${cls}" viewBox="${box}" preserveAspectRatio="none" aria-hidden="true">${body}</svg>`; return t.content.firstChild; };

    // Crystals grow in clusters from the corners, big ones in two that face each other, with a few along the sides.
    // Each is a prism: a lit side, a dark side and a pointed end.
    let ice = ''; const away = [], big = rand(0, 1) < .5;
    const shard = (x, y, dir, long, wide) => {
      const u = [Math.cos(dir), Math.sin(dir)], at = (l, w) => [x + u[0] * l - u[1] * w, y + u[1] * l + u[0] * w], neck = long - wide * rand(1, 1.7), ridge = wide * rand(.1, .5);
      const l0 = at(-14, -wide), l1 = at(neck, -wide), r0 = at(-14, wide), r1 = at(neck * rand(.84, 1), wide), m0 = at(-14, ridge), m1 = at(neck * .9, ridge), tip = at(long, ridge * .5);
      ice += `<g><path class="lit-face" d="${path([l0, l1, tip, m1, m0], 1)}"/><path class="dark-face" d="${path([r0, r1, tip, m1, m0], 1)}"/><path class="edge" d="${path([l0, l1, tip, r1, r0])}M${path([m0, m1, tip]).slice(1)}"/></g>`;
      away.push([-u[0] * rand(26, 54), -u[1] * rand(26, 54)]);
    };
    [[0, 0, .25], [200, 0, .75], [200, 300, 1.25], [0, 300, 1.75]].forEach(([x, y, q], i) => {
      const main = i % 2 === +big, n = main ? 7 : 4;
      for (const k of [...Array(n).keys()].sort((p, r) => Math.abs(r - (n - 1) / 2) - Math.abs(p - (n - 1) / 2))) { // the middle ones last, in front
        const mid = 1 - Math.abs(k - (n - 1) / 2) / (n / 2); shard(x, y, (q + (k / (n - 1) - .5) * .56) * Math.PI + rand(-.07, .07), (main ? 34 : 22) + rand(0, 22) + mid * rand(8, main ? 56 : 24), rand(5, 9) + mid * (main ? 6 : 3)); }
    });
    for (let i = 0; i < 5; i++) { const right = rand(0, 1) < .5; shard(right ? 200 : 0, rand(80, 230), (right ? Math.PI : 0) + rand(-.6, .6), rand(12, 26), rand(5, 8)); }
    const polar = (r, a) => [100 + Math.cos(a) * r, 100 + Math.sin(a) * r], n = Math.floor(rand(5, 10)), step = n > 6 ? 3 : 2, turn = rand(0, 6.28);
    let marks = [96, 78, rand(24, 38)].map(r => `<circle cx="100" cy="100" r="${f(r)}"/>`).join('');
    for (let i = 0; i < n; i++) marks += `<path d="${path([polar(78, turn + i / n * 6.283), polar(78, turn + (i + step) / n * 6.283)])}"/>`;
    for (let i = 0; i < 13; i++) { const a = i / 13 * 6.283, sign = Array.from({ length: Math.floor(rand(3, 6)) }, () => polar(87 + rand(-6, 6), a + rand(-.12, .12))); marks += `<path d="${path(sign)}"/>`; }
    el.dataset.held = ''; cover.append(svg('ice', '0 0 200 300', ice), svg('sigil', '0 0 200 200', marks));
    cover.querySelectorAll('.ice g').forEach((g, i) => { g.style.setProperty('--x', f(away[i][0]) + 'px'); g.style.setProperty('--y', f(away[i][1]) + 'px'); }); // from here, since the phone's page allows no styles in markup
    turning(cover, true); near.observe(cover);
  }

  function logo(el) {
    if (!el) return;
    el.hidden = !now.id && now.text === 'Foyer';
    el.replaceChildren();
    if (now.logo) { const i = new Image(); i.src = at(now.logo); i.alt = now.text; i.draggable = false; el.append(i); return; }
    const t = document.createElement('span'); t.className = 'letters'; t.dataset.text = now.capitals ? now.text.toUpperCase() : now.text; t.textContent = t.dataset.text;
    t.style.letterSpacing = now.spacing ? now.spacing + 'em' : ''; el.append(t);
  }

  /** Returns whether anything changed. */
  function wear(d) {
    if (!d || JSON.stringify(d) === sig) return false;
    now = d; sig = JSON.stringify(d); mood = '';
    for (const [k, v] of Object.entries(d.colours)) root.style.setProperty('--' + k, v);
    root.style.setProperty('--dim', 1 - d.dim);
    root.dataset.lettering = d.lettering; root.dataset.skin = d.id; root.toggleAttribute('data-hung', !!d.framed?.length);
    if (font) document.fonts.delete(font); font = null;
    if (d.font) { const f = font = new FontFace('Skin', `url("${at(d.font)}")`, { weight: '100 900' }); document.fonts.add(f); f.load().catch(() => {}); }
    root.style.setProperty('--head', d.font ? 'Skin, Bricolage' : 'Bricolage');
    document.querySelectorAll('.skin-logo').forEach(logo);
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', d.colours.night);
    document.querySelector('meta[name=apple-mobile-web-app-title]')?.setAttribute('content', d.text);
    effects.use(d.effects, d.colours.bulb);
    return true;
  }

  /* Changing from one skin to another: the new one spreads from where it was chosen. redraw is told whether anything changed, and
     is part of the change, since covers are drawn to suit the skin. */
  let from = null, passing = null;
  addEventListener('pointerdown', e => { from = { x: e.clientX, y: e.clientY, at: Date.now() }; }, true);
  function change(d, redraw) {
    const go = () => redraw(wear(d)), seen = now && d && d.id !== now.id;
    if (!seen || !document.startViewTransition || document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches) return go();
    passing?.skipTransition();
    const near = from && Date.now() - from.at < 3000 ? from : { x: innerWidth / 2, y: innerHeight / 2 };
    const far = Math.hypot(Math.max(near.x, innerWidth - near.x), Math.max(near.y, innerHeight - near.y)), at = `at ${near.x}px ${near.y}px`;
    root.classList.add('changing');
    const t = passing = document.startViewTransition(async () => { go(); await Promise.race([font?.loaded.catch(() => {}), new Promise(r => setTimeout(r, 250))]); });
    let moves = [];
    t.ready.then(() => {
      const how = { duration: 750, easing: 'cubic-bezier(.45,0,.2,1)', fill: 'both' };
      moves = [root.animate({ clipPath: [`circle(0px ${at})`, `circle(${far}px ${at})`] }, { ...how, pseudoElement: '::view-transition-new(root)' }),
        root.animate({ filter: ['none', 'brightness(.35) saturate(.6)'], transform: ['none', 'scale(1.03)'] }, { ...how, pseudoElement: '::view-transition-old(root)' })];
    }).catch(() => {}); // skipped, such as by another change; the skin is on all the same
    t.finished.catch(() => {}).then(() => { for (const m of moves) m.cancel(); if (passing === t) { passing = null; root.classList.remove('changing'); } });
    return t.updateCallbackDone;
  }
  return { wear, change, follow, bind, genre, get now() { return now; } };
})();
