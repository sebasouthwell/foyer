// YouTube's page stays the same one while people go from video to video, and its player can be asked about adverts, subtitles and languages.
({
  here: () => /(^|\.)youtube\.com$/.test(location.hostname),
  player() { return this.here() ? document.querySelector('#movie_player') : null; },
  advert() { const p = this.player(); return p ? p.classList.contains('ad-showing') : null; },
  // Its pages are long, so they are only searched for a Skip button while an advert plays. It has none for intros.
  noSkip() { return this.advert() === false; },
  // It takes no notice of a script that presses Skip, only of a key or the mouse.
  realPress() { return this.here(); },
  // No button on its pages starts "the" video: "Watch later" and the names of other videos only look like one.
  noPlayButton() { return this.here(); },
  subtitles(page) {
    const p = this.player(); if (!p?.getOption || this.advert()) return null;
    const all = () => p.getPlayerResponse()?.captions?.playerCaptionsTracklistRenderer?.captionTracks || [], name = t => t.name?.simpleText || (t.name?.runs || []).map(r => r.text).join('') || t.languageCode;
    if (!all().length) return null;
    const same = (a, b) => a.languageCode === b.languageCode && (a.kind || '') === (b.kind || ''), now = () => p.isSubtitlesOn() ? p.getOption('captions', 'track') : null;
    return {
      list: async () => { const at = now(); return [{ name: 'Off', on: !at?.languageCode }, ...all().map(t => ({ name: name(t), on: !!at && same(t, at) }))]; },
      async set(n) {
        if (n === 0) { p.setOption('captions', 'track', {}); return; }
        const t = all()[n - 1]; p.loadModule('captions'); // it is only there once subtitles have been on
        const own = await page.until(() => p.getOption('captions', 'tracklist', { includeAsr: true })?.find(x => same(x, t)), 2500);
        p.setOption('captions', 'track', own || { languageCode: t.languageCode });
        await page.until(() => now()?.languageCode === t.languageCode, 1500);
      },
    };
  },
  audio() {
    const p = this.player(), all = () => p.getAvailableAudioTracks?.() || []; if (!p || this.advert() || all().length < 2) return null;
    const name = t => Object.values(t).find(v => v && typeof v === 'object' && typeof v.name === 'string')?.name || t.id;
    return { list: async () => all().map(t => ({ name: name(t), on: t.id === p.getAudioTrack()?.id })), set: async n => { p.setAudioTrack(all()[n]); } };
  },
})
