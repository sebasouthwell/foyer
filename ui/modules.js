'use strict';
/* Shared by the PC's screens and the phone page. A module's pc.js or phone.js calls addModule once, with any of these:
     receive(data)     something its C# sent with Host.Send (PC only)
     kind, label       a kind of title of its own; label names its filter or tab
     available()       whether that kind is offered now
     page()            the rows to show for that kind
     items()           titles it holds, so that a search answers at once
     facts(item), caption(item), searchNote(q, items)   the words around its titles
     parts             the words for the parts of its titles, listed as a show's episodes are: has() whether there are any now, then name, hide, of(item),
                       finding, none, failed, group, count(n), title(part), starting(item, part), here, previous, next, choose. Its C# answers Parts
     home()            [[position, row], ...] for the home screen: Saved 10, recent 20, popular 60 and 61
     settings(change)  [[position, ...lines], ...] for Settings: services 10, screen 20, playing 40, skipping 50,
                       search 80, watching 90, speed 100, remote 110, local control 120
     serviceNote(s), serviceButton(s)   extras on a service's line in Settings
     start(change)     lines under the services at the first start, for something people should be asked about
     ask(change)       [{ title, text, yes: [label, done], no: [label, done] }] for a question to someone who has been past the first
                       start: asked once Foyer opens, and again the next time until it is answered
     panel             { icon, label(), on(), live(), draw(box, open) } for a panel of its own beside the page, with a button in the side menu:
                       on() is whether to offer it, live() whether the button should have a dot, and draw is called whenever something
                       may have changed. Its C# has to say OwnPanel (PC only)
     pill()            { text, people: [names], news, wait, first } for a live status in the bar at the top, or null; pressed() when it is pressed.
                       There is room for one: first puts it before those of other modules
     titleButtons(i)   buttons to put beside Save for a film or show
     card()            for the phone: something to show under what plays, and on the home screen
     told()            for the phone: called after each look at the PC
     fetch(), options(sw)               for the phone: get its data, and lines for the Options tab; sw(setting, name, note)
                       makes a switch
   Every script can use what app.js or remote.js defines, such as h, icon, shelf and toast. */
const modules = new Map();
const addModule = (id, def) => modules.set(id, Object.assign(def, { id }));
/* Asks every module that answers to this name, and puts the answers together. One that fails is left out. */
const fromModules = (what, ...a) => [...modules].flatMap(([id, m]) => { try { return (typeof m[what] === 'function' ? m[what](...a) : m[what]) ?? []; } catch (e) { console.error(id, what, e); return []; } }).filter(Boolean);
const ownKind = kind => [...modules.values()].find(m => m.kind && m.kind === kind);
const partsOf = i => { const p = ownKind(i?.kind)?.parts; return p?.has() ? p : null; };
/* How far one is, for an episode or another part. */
const partDone = e => e.progress >= .995 ? say('Finished') : e.progress > .005 && e.runtime ? say`${Math.max(1, Math.round(e.runtime * (1 - e.progress)))} min left` : e.runtime && say`${e.runtime} min`;
/* Parts that belong at a certain place on a screen, in order. */
const inOrder = parts => parts.filter(p => p && p[1]).sort((a, b) => a[0] - b[0]).flatMap(p => p.slice(1));
/* One that was added while Foyer runs: its words first, then its script. */
function plug({ id, from }) {
  if (modules.has(id)) return; (window.foyerImported ||= {})[id] = from; (window.foyerModules ||= []).push(id);
  const load = (src, done) => { const s = document.createElement('script'); s.onload = s.onerror = done; s.src = src; document.head.append(s); };
  load('https://foyer-skins.example/words.js?' + Date.now(), () => { Object.assign(words.words, window.foyerWords?.words); load(from + 'pc.js', () => { drawRail(); drawModulePanels(); drawSettings(); tourMore(); }); });
}
/* window.foyerModules names the modules that have this script. */
const loadModules = script => Promise.all((window.foyerModules || []).map(id => new Promise(done => {
  const s = document.createElement('script'); s.async = false; s.onload = s.onerror = done; s.src = `${window.foyerImported?.[id] || `modules/${id}/`}${script}`; document.head.append(s);
})));
