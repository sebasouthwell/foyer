// Netflix stops with an error if its video element is seeked directly; its own player has to do it.
({
  engine() {
    const p = window.netflix.appContext.state.playerApp.getAPI().videoPlayer;
    const id = p.getAllPlayerSessionIds().find(i => i.startsWith('watch')) || p.getAllPlayerSessionIds()[0];
    return p.getVideoPlayerBySessionId(id) || null;
  },
})
