'use strict';
/* Foyer's words in the chosen language, on the PC and the phone. The English text is the key, and window.foyerWords, which is there before
   this runs, holds what it is in the other language: languages/<code>.json. What is missing there stays in English.
     say('Close')                   say`Search ${name}`, whose key is "Search {0}"
     many(n, '{0} film', '{0} films')
   Whole sentences, never pieces put together: other languages have another order. tools/words.ps1 finds every key by looking for these calls. */
const words = window.foyerWords || { code: 'en', words: {} };
const say = (text, ...holes) => {
  const key = typeof text === 'string' ? text : text.reduce((all, part, n) => `${all}{${n - 1}}${part}`), is = words.words[key] || key;
  return holes.length ? is.replace(/\{(\d)\}/g, (_, n) => holes[n] ?? '') : is;
};
const plural = new Intl.PluralRules(words.code), many = (n, one, more) => say(plural.select(n) === 'one' ? one : more, n);
const later = text => text; // only for the collector: something that say(variable) turns into words elsewhere
const locale = words.code === 'en' ? 'en-GB' : words.code; // for dates and the like
const countryName = c => { try { return new Intl.DisplayNames([locale], { type: 'region' }).of(c); } catch { return c; } };
const andList = a => new Intl.ListFormat(locale).format(a);
document.documentElement.lang = locale;
/* What is written in the page itself. */
{
  const all = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, n => /^(script|style|kbd)$/i.test(n.parentElement.tagName) || !/[a-z]{2}/i.test(n.data) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT);
  while (all.nextNode()) { const n = all.currentNode, key = n.data.trim(); n.data = n.data.replace(key, () => say(key)); }
  for (const a of ['title', 'aria-label', 'placeholder']) for (const e of document.body.querySelectorAll(`[${a}]`)) e.setAttribute(a, say(e.getAttribute(a)));
}
