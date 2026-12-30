// Netflix stops with an error if its video element is seeked directly; its own player has to do it.
({
  engine() {
    const p = window.netflix.appContext.state.playerApp.getAPI().videoPlayer;
    const id = p.getAllPlayerSessionIds().find(i => i.startsWith('watch')) || p.getAllPlayerSessionIds()[0];
    return p.getVideoPlayerBySessionId(id) || null;
  },
  tracks(what) {
    const p = this.engine(), key = t => t?.trackId ?? t?.new_track_id ?? t?.displayName;
    if (!p?.[`get${what}TrackList`] || !p[`set${what}Track`]) return null;
    return {
      list: async () => p[`get${what}TrackList`]().map(t => ({ name: t.displayName, on: key(t) === key(p[`get${what}Track`]()) })),
      set: async n => { await p[`set${what}Track`](p[`get${what}TrackList`]()[n]); },
    };
  },
  subtitles() { return this.tracks('TimedText'); },
  audio() { return this.tracks('Audio'); },
})
