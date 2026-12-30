// Prime Video lists its subtitles and languages as radio buttons, in a menu that is only on the page while it is open.
({
  menu(page, what) {
    if (!document.querySelector('.atvwebplayersdk-player-container, [class*="atvwebplayersdk"] video')) return null;
    const items = () => page.all(`[id*="atvwebplayersdk-${what}"] label, [class*="atvwebplayersdk-${what}"] label`).filter((b, i, l) => l.indexOf(b) === i && b.querySelector('input[type="radio"]') && b.textContent.trim());
    const button = () => page.all('button[class*="subtitle"], button[aria-label*="subtitle" i]').find(b => /atvwebplayersdk/.test(b.className + (b.parentElement?.className || '')) || /subtitle/i.test(b.getAttribute('aria-label') || ''));
    const within = async f => {
      const open = items().length > 0;
      if (!open) { await page.wake(); (await page.until(button, 2000))?.click(); if (!await page.until(() => items().length > 0, 1500)) return null; }
      try { return await f(items()); } finally { if (!open) button()?.click(); }
    };
    return {
      list: () => within(async all => all.map(b => ({ name: b.textContent.replace(/\s+/g, ' ').trim(), on: b.querySelector('input').checked }))),
      set: n => within(async all => { all[n]?.click(); await new Promise(r => setTimeout(r, 400)); return true; }),
    };
  },
  subtitles(page) { return this.menu(page, 'subtitle'); },
  audio(page) { return this.menu(page, 'audio'); },
})
