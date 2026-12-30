// The BBC's player draws its subtitles itself. The browser's own list has a track by that name too, but it is always empty, so
// switching that one does nothing. The real switch is in the settings panel of the player, and works while the panel is closed.
({
  subtitles(page) {
    if (!/(^|\.)bbc\.(co\.uk|com)$/.test(location.hostname)) return null;
    const button = () => page.all('smp-toggle.subs_toggle')[0]?.shadowRoot?.querySelector('[aria-checked]');
    if (!button()) return null;
    const on = () => button()?.getAttribute('aria-checked') === 'true';
    return {
      list: async () => button() ? [{ name: 'Off', on: !on() }, { name: 'On', on: on() }] : null,
      // It listens for the finger or mouse being lifted, not for a click.
      set: async n => { if (on() !== (n === 1)) button()?.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true, composed: true })); },
    };
  },
})
