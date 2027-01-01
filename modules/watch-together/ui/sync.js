'use strict';
/* Keeping people at the same moment. Only decides: what it is told and when goes in, what to do comes out. Times are in milliseconds,
   places in the film in seconds. */
const partySync = (() => {
  const where = (s, now) => s.pos + (s.playing ? Math.max(0, now - s.t) / 1000 : 0);
  /* A guest's player against what the host says. step gives { state, command, asks }: a command for the own player, and what the
     person did themselves, which the host is asked to do for everyone. */
  function follower() {
    let last = null, quiet = 0, next = 0, tries = 0, still = 0, told = null, lead = .5, aimed = 0, joined = false; // lead: how long this player takes to jump, learnt from where it ended up
    return {
      reset(now) { joined = false; told = null; last = null; quiet = now + 4000; next = now + 1500; tries = still = 0; },
      step(p, s, now, may) {
        if (!p) { last = null; still = 0; joined = false; return { state: 'away' }; } // a player that has just come may still go to where it was left last time
        if (p.note || p.advert) { last = null; still = 0; return { state: 'wait' }; }
        if (!s) return { state: 'ok' };
        // Something new from the host is followed at once, however often the last thing had to be repeated.
        if (s !== told) { if (told && (told.playing !== s.playing || Math.abs(s.pos - where(told, s.t)) > 1.5)) { next = Math.min(next, now); tries = 0; } told = s; }
        const was = last, at = where(s, now), length = p.duration || Infinity; last = { playing: p.playing, pos: p.position, now };
        still = p.playing && was?.playing && Math.abs(p.position - was.pos) < .15 && now - was.now > 500 ? still + 1 : p.playing && was?.playing && now - was.now <= 500 ? still : 0;
        if (still >= 3) return { state: 'wait' };
        if (at > length - 3 || p.position > length - 3) return { state: 'ok' }; // the end is everyone's own
        if (was && joined && now > quiet) {
          const due = was.pos + (was.playing ? (now - was.now) / 1000 * (p.rate || 1) : 0);
          const pressed = p.playing !== was.playing && p.playing !== s.playing, jumped = Math.abs(p.position - due) > 4 && Math.abs(p.position - at) > 4;
          if ((pressed || jumped) && may) { quiet = now + 3000; next = now + 3000; tries = 0; return { state: 'ok', asks: { playing: p.playing, ...(jumped ? { to: p.position } : {}) } }; }
        }
        const off = p.position - at, wrong = p.playing !== s.playing ? [s.playing ? 'play' : 'pause'] : Math.abs(off) > 1.4 ? ['seekTo'] : null;
        if (!wrong) { joined = true; if (now > next) tries = 0; return { state: 'ok' }; }
        if (now < next) return { state: 'ok' };
        if (wrong[0] === 'seekTo') {
          if (s.playing && aimed && now - aimed < 15000 && Math.abs(off) < 6) lead = Math.min(6, Math.max(0, lead - off)); // the last jump landed beside it
          aimed = now; wrong.push(at + (s.playing ? lead : 0));
        }
        next = now + Math.min(30000, 2500 * 2 ** tries++); quiet = now + 3500; // one that does not work is not repeated without end
        return { state: 'ok', command: wrong };
      },
    };
  }
  /* The host's own player: what to tell the others, and whether to wait for somebody. */
  function leader() {
    let said = null, hold = null, go = 0, place = 0;
    return {
      get holding() { return hold; },
      step(p, now, waits, wait) {
        // An advert has a time of its own, so the place stays where the film was.
        const advert = !!(p?.note || p?.advert); if (!advert) place = p?.position || 0;
        const s = { playing: !!p?.playing && !advert, pos: place, t: now, ...(advert ? { advert } : {}) };
        let command = null;
        if (hold) {
          if (s.playing && now - hold.at > 1500) { hold = null; go = now + 60000; } // the host does not want to wait
          else if (!waits.length && now - hold.at > 2500 || now - hold.at > 90000) { hold = null; go = now + 15000; command = ['play']; s.playing = true; }
          else if (hold) hold.for = waits;
        } else if (wait && s.playing && waits.length && now > go) { hold = { at: now, for: waits }; command = ['pause']; s.playing = false; }
        const tell = !said || s.playing !== said.playing || !!s.advert !== !!said.advert || Math.abs(s.pos - where(said, now)) > 1.5 || now - said.t > 3000; if (tell) said = s;
        return { say: tell ? s : null, command };
      },
    };
  }
  return { where, follower, leader };
})();
