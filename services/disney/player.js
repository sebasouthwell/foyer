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
})
