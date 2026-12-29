// Runs on the signed-in Netflix page and lists a show's episodes: season s, number n, title t, and the id its address uses.
(async show => {
  if (!location.hostname.endsWith('netflix.com')) return null;
  const build = window.netflix?.reactContext?.models?.serverDefs?.data?.BUILD_IDENTIFIER;
  for (const at of ['/nq/website/memberapi/release', build && '/nq/website/memberapi/' + build, build && '/api/shakti/' + build]) try {
    const r = at && await fetch(at + '/metadata?movieid=' + show);
    const j = r && r.ok && await r.json();
    if (j?.video?.seasons) return j.video.seasons.flatMap(s => s.episodes.map(e => ({ s: s.seq, n: e.seq, t: e.title || '', id: String(e.id ?? e.episodeId) })));
  } catch { }
  return null;
})
