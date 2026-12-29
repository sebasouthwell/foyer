// Runs in a hidden page of a service the user is signed in to, and reads the names in its own rows: what they were
// watching, what they have watched, what it recommends and its chart. It presses nothing and changes nothing.
// until: headings to look for in a quick update, which stops once they are found; null reads the whole page. rules: this site's entry in sites.json.
(async (last, until, rules) => {
  const wait = ms => new Promise(r => setTimeout(r, ms)), tidy = s => (s || '').replace(/\s+/g, ' ').trim();
  const slug = p => decodeURIComponent(p || '').replace(/-/g, ' '), host = location.hostname;
  // rules says which links are titles, and how to get the name out: some sites only spell it out in the address.
  if (!rules || !host.endsWith(rules.host)) return null;
  const link = new RegExp(rules.link), inLink = rules.nameInLink && new RegExp(rules.nameInLink), clean = (rules.clean || []).map(([find, flags, put]) => [new RegExp(find, flags), put]);
  const name = (t, p) => inLink ? slug(p.match(inLink)?.[1]) : clean.reduce((t, [find, put]) => t.replace(find, put), t);
  const up = e => e.parentElement || e.getRootNode().host;
  const every = () => { const all = []; (function walk(r) { for (const e of r.querySelectorAll('*')) { all.push(e); if (e.shadowRoot) walk(e.shadowRoot); } })(document); return all; };
  const kindOf = h => /subscription|sponsored|^explore|^our |: most popular|coming soon|previews/i.test(h) ? null
    : /continue watching|pick up where|keep watching|^watching$/i.test(h) ? 'going' : /^(watch (it )?again|recently watched)$/i.test(h) ? 'watched'
    : /top 10/i.test(h) ? 'top' : /trending|most popular|popular (now|today|right now)|everyone.s watching/i.test(h) ? 'hot'
    : /for you\b|because you |your next watch|top picks|recommended|inspired by|you (might|may) /i.test(h) ? 'forYou' : null;
  const whole = /\/viewed|\/watch-history|\/history/.test(location.pathname) ? 'watched' : /\/my4\/|\/continue-watching/.test(location.pathname) ? 'going' : /\/most-popular/.test(location.pathname) ? 'top' : null;
  const rows = new Map(); // carousels may throw away what scrolled off, so each look adds to the last
  function look() {
    const links = every().filter(e => e.matches('a[href]') && link.test(e.getAttribute('href'))).map(a => {
      const path = a.getAttribute('href'), said = tidy(a.getAttribute('aria-label') || a.querySelector('img[alt]')?.alt || a.innerText || a.textContent);
      return { a, path, name: tidy(name(said, path)) };
    }).filter(l => l.name.length > 1 && l.name.length < 100 && !/^\d+\+$|^select for details/i.test(l.name));
    const flat = t => t.toLowerCase().replace(/\(\d{4}\)/g, '').replace(/&/g, 'and').replace(/[^\p{L}\p{N}]/gu, ''), names = new Set(links.map(l => flat(l.name)));
    // A card's own title is not the heading of its row; some are cut short with an ellipsis.
    const card = t => names.has(flat(t)) || /…$/.test(t) && [...names].some(n => n.startsWith(flat(t)));
    const heads = rules.headings || 'h1,h2,h3,h4,[class*=rowTitle],[class*=row-header-title],[data-testid*=set-title],[data-testid*=carousel-title]';
    for (const l of links) {
      let kind = whole, row = whole || '';
      if (!whole) for (let p = up(l.a), n = 0; p && p !== document.body && n < 16; p = up(p), n++) {
        const h = [...p.querySelectorAll(heads)].map(x => tidy(x.innerText || x.textContent)).find(t => t && t.length < 90 && !card(t));
        if (h) { kind = kindOf(h); row = h; break; }
      }
      if (!kind) continue;
      if (!rows.has(row)) rows.set(row, { kind, row, names: [] });
      const list = rows.get(row).names; if (list.length < 40 && !list.some(x => x.toLowerCase() === l.name.toLowerCase())) list.push(l.name);
    }
  }
  const end = Date.now() + last;
  for (let still = 0, before = -1; Date.now() < end && still < 4;) {
    look(); const at = document.scrollingElement?.scrollTop ?? 0, now = [...rows.values()].reduce((n, r) => n + r.names.length, 0) + at;
    still = now === before && rows.size ? still + 1 : 0; before = now; 
    if (until && rows.size && until.every(h => rows.has(h))) break;
    scrollBy(0, innerHeight * .8); await wait(650);
  }
  await wait(300); look();
  return [...rows.values()];
})
