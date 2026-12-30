// Disney+'s <video> counts from wherever playback started and never says how long the title is. Its own player knows both.
({
  engine() {
    const p = document.querySelector('disney-web-player')?.mediaPlayer, now = () => p.timeline.info;
    if (!p || !Number.isFinite(now()?.playheadPositionMs)) return null;
    const length = () => [now().programDurationMs, now().seekableDurationMs].find(x => x > 0 && Number.isFinite(x));
    return {
      play: () => p.play(), pause: () => p.pause(), seek: ms => p.seek(Math.min(ms, (length() ?? Infinity) - 1000)),
      getCurrentTime: () => now().playheadPositionMs, getDuration: length,
    };
  },
  // Only in its settings menu, which is opened, read or pressed, and closed again.
  menu(page, what, called) {
    if (!/(^|\.)disneyplus\.com$/.test(location.hostname) || !document.querySelector('disney-web-player')) return null;
    const items = () => page.all(`button[class*="${what}"][class*="list"], [class*="${what}"][class*="list"] button, [class*="${what}"][class*="list"] [role="radio"]`).filter((b, i, l) => l.indexOf(b) === i && b.textContent.trim());
    const within = async f => {
      await page.wake();
      const menu = await page.until(() => page.all('button.settings-modal-control-button')[0], 2500); if (!menu) return null;
      menu.click();
      try {
        const part = await page.until(() => page.all('button.settings-nav-item').find(b => called.test(b.dataset.view || b.textContent)), 1500);
        part?.click();
        return await page.until(() => items().length > 0, 1500) ? await f(items()) : null;
      } finally { page.all('button.modal-menu-header__close-button')[0]?.click(); }
    };
    const on = b => [b, ...b.querySelectorAll('[aria-checked]')].some(e => e.getAttribute('aria-checked') === 'true');
    return {
      list: () => within(async all => all.map(b => ({ name: (b.querySelector('[class*="label"]') || b).textContent.trim(), on: on(b) }))),
      set: n => within(async all => { const b = all[n]; if (b && !on(b)) { b.click(); await new Promise(r => setTimeout(r, 500)); } return true; }),
    };
  },
  subtitles(page) { return this.menu(page, 'subtitle', /subtitle|caption/i); },
  audio(page) { return this.menu(page, 'audio', /audio/i); },
})
