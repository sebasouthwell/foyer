'use strict';
// Shared by the PC's screens and the phone page.
const plain = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
/* Sorts search results into series. The biggest series claims its titles first, so a film in both a trilogy and a
   franchise appears once, under the franchise. Sections keep the order the results came in. */
function bySeries(items) {
  const groups = new Map();
  for (const i of items) for (const n of i.series || []) {
    const k = plain(n);
    if (!groups.has(k)) groups.set(k, { name: n, all: new Set() });
    groups.get(k).all.add(i);
  }
  // Titles Wikidata has not filed yet: "Name: Something" or "Name 2" joins a series called Name, unless it is older
  // than the series (a 2009 documentary called "The Boys: …" is not part of The Boys).
  for (const g of groups.values()) if (g.all.size > 1) for (const i of items) {
    if ((i.year || 0) < Math.min(...[...g.all].map(x => x.year || 9999))) continue;
    const rest = i.title.toLowerCase().startsWith(g.name.toLowerCase()) ? i.title.slice(g.name.length) : '';
    if (!i.series?.length && /^(:| \d| [-–] )/.test(rest)) g.all.add(i);
  }
  const left = new Set(items), out = [];
  for (;;) {
    let best = null, n = 1;
    for (const g of groups.values()) { const c = [...g.all].filter(i => left.has(i)).length; if (c > n) { n = c; best = g; } }
    if (!best) break;
    const mine = items.filter(i => best.all.has(i) && left.has(i));
    mine.forEach(i => left.delete(i));
    out.push({ name: best.name, at: items.indexOf(mine[0]), items: mine.sort((a, b) => (a.year || 9999) - (b.year || 9999)) });
  }
  return { groups: out.sort((a, b) => a.at - b.at), rest: items.filter(i => left.has(i)) };
}
/* A small store in the browser itself: shown at once on opening, then replaced when the real answer comes. */
const keep = {
  // Descriptions differ from one language to another, so what was kept in one is not shown in the next.
  get(k, mark) { try { const v = JSON.parse(localStorage['kept:' + k]); return v.mark === mark + words.code ? v.is : null; } catch { return null; } },
  set(k, mark, is) { try { localStorage['kept:' + k] = JSON.stringify({ mark: mark + words.code, is }); } catch { keep.clear(); } }, // full: start again
  clear() { for (const k of Object.keys(localStorage)) if (k.startsWith('kept:')) delete localStorage[k]; },
};
/* One list out of what each service shows, taking a title from each service in turn. */
function gather(lists, what, only, skip = []) {
  const from = Object.entries(lists).filter(([id]) => !only || id === only).map(([, l]) => l[what] || []), seen = new Set(skip), out = [];
  for (let n = 0; n < 40 && out.length < 60; n++) for (const l of from) if (l[n] && !seen.has(l[n].key)) { seen.add(l[n].key); out.push(l[n]); }
  return out;
}
/* A chart kept from days ago is not today's. */
const hotName = (lists, only, region) => Object.entries(lists).some(([id, l]) => (!only || id === only) && Date.now() - new Date(l.hotAt || l.at) < 1728e5) ? say`Hot in ${placeName(region)} today` : say`Hot in ${placeName(region)} lately`;
const placeName = c => c === 'GB' ? say('the UK') : c === 'US' ? say('the US') : countryName(c);
