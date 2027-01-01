'use strict';
/* The people in the cinema: a few built-in characters, each on the same simple bones, and what they can do. */
const CinemaPeople = (() => {
  const T = THREE, R = CinemaRules;
  const KINDS = ['usher', 'robot', 'cat', 'astronaut', 'ghost', 'dinosaur'], COLOURS = ['#e0473f', '#f0923c', '#f2cf4a', '#5bbf6a', '#3fb6c9', '#4f7fe8', '#9a63e0', '#e76bb0'];
  const tidy = l => ({ kind: KINDS.includes(l?.kind) ? l.kind : KINDS[0], colour: COLOURS.includes(l?.colour) ? l.colour : COLOURS[5] });
  let skinOf = null; // a faint unevenness, so that light does not slide over them as over plastic
  const std = (color, roughness = .75, o = {}) => { const k = skinOf ||= CinemaSurface.maps(128, 128, CinemaSurface.noise(128, 128, 12, 4), { deep: .003, wide: 0.5, rough: h => .82 + h * .36 }), hard = roughness <= .6; return new (hard ? T.MeshPhysicalMaterial : T.MeshStandardMaterial)({ color, roughness, roughnessMap: k.roughnessMap, normalMap: k.normalMap, normalScale: new T.Vector2(.6, .6), ...(hard && { clearcoat: .7, clearcoatRoughness: .14 }), ...o }); };
  const add = (to, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); to.add(m); return m; };
  const ball = (r, a = 40, b = 28) => new T.SphereGeometry(r, a < 40 ? a * 2 : a, b < 28 ? b * 2 : b), pill = (r, l) => new T.CapsuleGeometry(r, l, 12, 32), soft = (x, y, z, r = .05) => new T.RoundedBoxGeometry(x, y, z, 6, r);

  /* Everyone faces -z. hips carries the body; the limbs turn at the shoulder and the hip. */
  function body(look) {
    const g = new T.Group(), hips = new T.Group(), head = new T.Group(), limb = () => new T.Group(); hips.position.y = .78; g.add(hips); head.position.y = .74; hips.add(head);
    const arm = [limb(), limb()], leg = [limb(), limb()]; arm.forEach((a, i) => { a.position.set(i ? .29 : -.29, .5, 0); hips.add(a); }); leg.forEach((l, i) => { l.position.set(i ? .12 : -.12, 0, 0); hips.add(l); });
    const main = std(look.colour), dark = std('#1d1f27', .6), pale = std('#f4f1ea', .7), skin = std('#e9b690', .8), gold = std('#e8bf5a', .35, { metalness: .6 }), K = look.kind;
    const eyes = (y, z, x = .085, r = .034, m = dark) => { for (const s of [-1, 1]) add(head, ball(r, 10, 8), m, s * x, y, z); };
    const limbs = (a, l, hand, foot, r = .075) => { for (const x of arm) { add(x, pill(r, .34), a, 0, -.2, 0); add(x, ball(r * 1.15, 12, 10), hand, 0, -.45, 0); } for (const x of leg) { add(x, pill(r * 1.2, .44), l, 0, -.34, 0); add(x, soft(.15, .1, .27), foot, 0, -.72, -.05); } };
    if (K === 'usher') {
      add(hips, pill(.215, .3), main, 0, .28, 0); limbs(main, dark, skin, dark); for (let i = 0; i < 3; i++) for (const s of [-1, 1]) add(hips, ball(.022, 8, 6), gold, s * .07, .16 + i * .13, -.205);
      add(head, ball(.2), skin, 0, .12, 0); eyes(.14, -.18); add(head, ball(.03, 8, 6), skin, 0, .09, -.2); add(head, new T.CylinderGeometry(.17, .19, .15, 48), main, 0, .31, 0); add(head, new T.TorusGeometry(.185, .016, 12, 48), gold, 0, .25, 0, Math.PI / 2); add(head, ball(.205, 18, 8), std('#4b2f20'), 0, .125, .018).scale.set(1.02, .96, 1);
    } else if (K === 'robot') {
      const steel = std('#aeb7c4', .35, { metalness: .6 }), shine = new T.MeshBasicMaterial({ color: new T.Color('#8ff4ff').multiplyScalar(2.4) }); add(hips, soft(.46, .56, .32, .08), main, 0, .28, 0); add(hips, soft(.26, .2, .04, .02), dark, 0, .34, -.165); for (let i = 0; i < 3; i++) add(hips, ball(.024, 8, 6), new T.MeshBasicMaterial({ color: ['#ff6a5e', '#ffd25e', '#6dffa0'][i] }), -.07 + i * .07, .34, -.19);
      limbs(steel, steel, dark, main, .062); add(hips, new T.CylinderGeometry(.06, .06, .12, 10), steel, 0, .62, 0); add(head, soft(.4, .3, .32, .07), steel, 0, .14, 0); add(head, soft(.32, .15, .03, .02), dark, 0, .15, -.155); eyes(.155, -.165, .075, .032, shine); add(head, new T.CylinderGeometry(.01, .01, .16), steel, 0, .36, 0); add(head, ball(.035, 8, 6), main, 0, .45, 0);
    } else if (K === 'cat') {
      add(hips, pill(.2, .28), main, 0, .26, 0); add(hips, ball(.15), pale, 0, .24, -.1).scale.set(.9, 1.5, .8); limbs(main, main, pale, pale); add(head, ball(.225), main, 0, .13, 0).scale.set(1.08, .95, 1); add(head, ball(.095), pale, 0, .06, -.17).scale.set(1.2, .8, .8); add(head, ball(.024, 8, 6), std('#ff9ba6'), 0, .1, -.245); eyes(.17, -.195, .09, .036);
      for (const s of [-1, 1]) { add(head, new T.ConeGeometry(.085, .17, 4), main, s * .135, .34, 0, 0, Math.PI / 4, -s * .22); for (const a of [-.1, .1]) add(head, new T.CylinderGeometry(.004, .004, .2), pale, s * .18, .07 + a * .2, -.19, 0, 0, Math.PI / 2 + a * s); } const tail = add(hips, new T.TorusGeometry(.2, .04, 16, 40, Math.PI * 1.1), main, 0, .2, .32, 0, Math.PI / 2, -.4); g.userData.tail = tail;
    } else if (K === 'astronaut') {
      const suit = std('#eceef2', .6); add(hips, pill(.235, .26), suit, 0, .27, 0); add(hips, soft(.36, .46, .2, .05), main, 0, .34, .24); add(hips, soft(.22, .14, .05, .02), dark, 0, .36, -.22); limbs(suit, suit, main, main, .09); add(head, ball(.25), suit, 0, .14, 0); add(head, ball(.215), std('#18202e', .08, { metalness: .5 }), 0, .15, -.075).scale.set(1, .82, 1); add(head, new T.TorusGeometry(.2, .03, 14, 48), main, 0, -.06, 0, Math.PI / 2);
    } else if (K === 'ghost') {
      const sheet = std(look.colour, .9, { transparent: true, opacity: .86, emissive: look.colour, emissiveIntensity: .25 }); sheet.color.lerp(new T.Color('#ffffff'), .6); add(hips, new T.CylinderGeometry(.2, .34, .95, 48, 8, true), sheet, 0, .12, 0).material.side = T.DoubleSide; for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283; add(hips, ball(.1, 10, 8), sheet, Math.sin(a) * .27, -.36, Math.cos(a) * .27); } add(head, ball(.24), sheet, 0, .0, 0); eyes(.06, -.2, .085, .045); add(head, ball(.04, 10, 8), dark, 0, -.05, -.225); for (const x of arm) { add(x, pill(.07, .2), sheet, 0, -.14, 0); } leg.forEach(l => { l.visible = false; });
    } else {
      const belly = std('#f3e3b0', .8); add(hips, pill(.24, .26), main, 0, .25, 0); add(hips, ball(.2), belly, 0, .22, -.1).scale.set(.85, 1.35, .8); limbs(main, main, main, dark, .07); arm.forEach(a => a.scale.setScalar(.8)); add(head, ball(.21), main, 0, .14, .02); add(head, soft(.27, .18, .3, .07), main, 0, .09, -.2); add(head, soft(.25, .05, .26, .02), pale, 0, .0, -.19); eyes(.24, -.11, .11, .05, pale); eyes(.245, -.152, .112, .024);
      for (let i = 0; i < 5; i++) add(i < 2 ? head : hips, new T.ConeGeometry(.06, .13, 4), belly, 0, i < 2 ? .36 - i * .12 : .62 - (i - 2) * .2, i < 2 ? .06 + i * .14 : .24, .7 + i * .2); g.userData.tail = add(hips, new T.ConeGeometry(.14, .62, 32), main, 0, -.02, .42, 1.95);
    }
    return { g, hips, head, arm, leg };
  }
  /* A toy that could be nothing else. */
  function blaster(colour) {
    const g = new T.Group(), a = std(colour, .5), b = std('#ff8a2b', .5), c = std('#2b2e38', .6); add(g, soft(.075, .11, .34, .025), a, 0, 0, -.05); add(g, new T.CylinderGeometry(.033, .033, .18, 32), b, 0, .015, -.29, Math.PI / 2); add(g, new T.CylinderGeometry(.045, .045, .05, 32), b, 0, .015, -.39, Math.PI / 2); add(g, soft(.055, .17, .075, .02), c, 0, -.12, .05, .25); add(g, new T.CylinderGeometry(.06, .06, .1, 32), b, 0, -.06, -.14, Math.PI / 2); return g;
  }
  const foam = () => { const g = new T.Group(); add(g, new T.CylinderGeometry(.02, .02, .11, 8), std('#3f8cff', .9), 0, 0, 0, Math.PI / 2); add(g, ball(.026, 8, 6), std('#ff7a2b', .8), 0, 0, -.06); return g; };

  const label = (draw, w = 512, h = 128) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; const s = new T.Sprite(new T.SpriteMaterial({ map: t, transparent: true, depthWrite: false })); draw(c.getContext('2d'), w, h); return s; };
  function nameTag(name) { return label((g, w, h) => { g.font = '600 52px "Segoe UI",system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; const W = Math.min(w - 8, g.measureText(name).width + 44); g.fillStyle = '#0a0c12b8'; g.beginPath(); g.roundRect((w - W) / 2, 24, W, 80, 40); g.fill(); g.fillStyle = '#fff'; g.fillText(name, w / 2, 66, w - 40); }); }
  function speech(text) { return label((g, w, h) => { g.font = '500 40px "Segoe UI","Segoe UI Emoji",system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; const lines = ['']; for (const word of text.split(/\s+/)) { const t = (lines.at(-1) + ' ' + word).trim(); if (g.measureText(t).width < w - 60) lines[lines.length - 1] = t; else if (lines.length < 4) lines.push(word); else { lines[3] = lines[3].slice(0, -1) + '…'; break; } }
    const H = lines.length * 50 + 34, W = Math.min(w, Math.max(...lines.map(l => g.measureText(l).width)) + 56), top = h - H - 24; g.fillStyle = '#fffdf7'; g.beginPath(); g.roundRect((w - W) / 2, top, W, H, 28); g.fill(); g.beginPath(); g.moveTo(w / 2 - 16, h - 26); g.lineTo(w / 2 + 16, h - 26); g.lineTo(w / 2, h - 4); g.fill(); g.fillStyle = '#16181f'; lines.forEach((l, i) => g.fillText(l, w / 2, top + 42 + i * 50, w - 40)); }, 512, 272); }
  const emoji = e => label((g, w, h) => { g.font = '100px "Segoe UI Emoji",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(e, w / 2, h / 2 + 6); }, 128, 128);
  const gone = o => o.traverse(x => { x.geometry?.dispose(); for (const m of [x.material].flat()) { m?.map?.dispose(); m?.dispose(); } });
  let shade;

  /* What somebody is busy with, over their name: a small list, and the word for it. */
  const busyTag = text => label((g, w, h) => { g.font = '600 46px "Segoe UI",system-ui,sans-serif'; g.textBaseline = 'middle'; const t = Math.min(w - 120, g.measureText(text).width), W = t + 104, x = (w - W) / 2; g.fillStyle = '#ffc65c'; g.beginPath(); g.roundRect(x, 24, W, 80, 40); g.fill(); g.fillStyle = '#16181f'; for (let i = 0; i < 3; i++) { g.fillRect(x + 28, 48 + i * 14, 8, 6); g.fillRect(x + 42, 48 + i * 14, 24, 6); } g.fillText(text, x + 80, 66, w - 120); });

  function make(scene, name, look, glow, browsing = 'Browsing') {
    look = tidy(look); const b = body(look), root = b.g, gun = blaster(look.colour), tops = new T.Group(); let tag = null, words = null, until = 0, beat = 0, sat = 0, low = 0, armed = 0, down = 0, rises = [], flash = 0;
    gun.position.set(0, -.47, -.08); gun.rotation.x = -Math.PI / 2; b.arm[1].add(gun); gun.visible = false; root.rotation.order = 'YXZ'; root.traverse(m => { if (m.isMesh) { m.castShadow = look.kind !== 'ghost'; m.receiveShadow = true; } }); scene.add(root); scene.add(tops);
    shade ||= new T.MeshBasicMaterial({ map: glow, color: '#000000', transparent: true, opacity: .3, depthWrite: false }); const spot = new T.Mesh(new T.PlaneGeometry(1.1, 1.1).rotateX(-Math.PI / 2), shade); scene.add(spot);
    const corn = CinemaPopcorn.bucket(); corn.visible = false; b.arm[0].add(corn); let carry = 0, hand = 0, reach = 0; // reach: how far the free hand goes, to the mouth or overhead
    const cup = CinemaDrinks.glass(), stood = CinemaDrinks.glass(); let taste = 0, holds = 0; cup.visible = stood.visible = false; b.arm[1].add(cup); scene.add(stood); // in the hand, and in the holder of the seat
    const busy = busyTag(browsing); busy.scale.set(1.15, .2875, 1); busy.visible = false; tops.add(busy);
    if (name) { tag = nameTag(name); tag.scale.set(1.3, .325, 1); tops.add(tag); }
    const ease = (v, to, k) => v + (to - v) * k;
    return { look, root, head: b.head,
      update(s, dt, time) { // s: { x, y, z, yaw, pitch, flags, pace }
        const k = 1 - Math.exp(-dt * 10), sit = s.flags & R.SIT, pace = s.pace || 0; sat = ease(sat, sit ? 1 : 0, k); armed = ease(armed, s.flags & R.ARMED && !sit ? 1 : 0, k); down = ease(down, s.flags & R.DOWN ? 1 : 0, 1 - Math.exp(-dt * 6)); beat += dt * (2.2 + pace * 2.1);
        low = ease(low, s.flags & R.LOWER && !sit && !(s.flags & R.DOWN) ? 1 : 0, k); root.position.set(s.x, s.y + sat * -.22 + down * .22 - low * .46, s.z + sat * .06); root.rotation.set(down * -1.45, s.yaw, 0); const swing = Math.min(1, pace / 3) * .75, a = Math.sin(beat) * swing, float = look.kind === 'ghost' ? Math.sin(time * 2 + s.x) * .05 + .06 : 0;
        b.hips.position.y = .78 + float + Math.abs(Math.cos(beat)) * swing * .05; b.hips.rotation.x = -Math.min(.14, pace * .025); b.hips.scale.y = 1 + Math.sin(time * 1.8 + s.z) * .008;
        b.leg[0].rotation.x = a * (1 - sat) + sat * 1.5; b.leg[1].rotation.x = -a * (1 - sat) + sat * 1.5; if (low > .01) { b.leg[0].rotation.x += low * 1.3; b.leg[1].rotation.x -= low * 1.05; b.hips.rotation.x -= low * .3; } b.arm[0].rotation.set(-a * .9 + sat * .75, 0, -.12 - down * 1.2); b.arm[1].rotation.set((a * .9 + sat * .75) * (1 - armed) + armed * (Math.PI / 2 + s.pitch), 0, .12 * (1 - armed) + down * 1.2);
        carry = ease(carry, s.flags & R.CORNY && !(s.flags & (R.ARMED | R.DOWN)) ? 1 : 0, k); corn.visible = carry > .3;
        if (corn.visible) { const up = 1.02; b.arm[0].rotation.x = b.arm[0].rotation.x * (1 - carry) + up * carry; b.arm[0].rotation.z *= 1 - carry; corn.rotation.x = -b.arm[0].rotation.x; const q = b.arm[0].scale.x; corn.position.set(.06, -.5 - .02 / q, -.06); corn.scale.setScalar(1 / q); }
        const has = s.flags & R.CUP && !(s.flags & R.DOWN), put = s.flags & R.PUT && sit, t = s.flags >> R.TASTE & 7; if (has && t !== taste) { taste = t; cup.tone(t); stood.tone(t); }
        holds = ease(holds, has && !put && !(s.flags & R.ARMED) ? 1 : 0, k); cup.visible = holds > .3; stood.visible = !!(has && put) && root.visible; if (stood.visible) { const h = R.holder(s); stood.position.set(h.x, h.y, h.z); }
        if (cup.visible) { b.arm[1].rotation.x = b.arm[1].rotation.x * (1 - holds) + 1.02 * holds; b.arm[1].rotation.z *= 1 - holds; const q = b.arm[1].scale.x; cup.rotation.x = -b.arm[1].rotation.x; cup.position.set(-.03, -.5 - .02 / q, -.06); cup.scale.setScalar(1 / q); }
        if (hand > 0) { hand = Math.max(0, hand - dt * 2.6); const w = Math.sin((1 - hand) * Math.PI); b.arm[1].rotation.x += (reach - b.arm[1].rotation.x) * w; b.arm[1].rotation.z += ((reach > 2.5 ? 0 : -.5) - b.arm[1].rotation.z) * w; }
        b.head.rotation.x = Math.max(-.7, Math.min(.7, s.pitch)) * .8; gun.visible = armed > .3; if (root.userData.tail) root.userData.tail.rotation.z = Math.sin(time * 2.4 + s.x) * .25 - .2;
        flash = Math.max(0, flash - dt * 4); root.scale.setScalar(1 + flash * .07);
        spot.position.set(s.x, s.y + .015, s.z); spot.visible = !sit; tops.position.set(s.x, s.y + 1.98 - sat * .3 - down * 1.1 - low * .4, s.z); tops.visible = root.visible;
        busy.visible = !!(s.flags & R.AWAY) && !words; busy.position.y = (name ? .27 : 0) + Math.sin(time * 2.2) * .012;
        if (words) { words.position.y = .5; if (time > until) { tops.remove(words); gone(words); words = null; } }
        rises = rises.filter(e => { e.userData.age += dt; const t = e.userData.age / 2.6; e.position.set(e.userData.x + Math.sin(t * 7 + e.userData.x * 9) * .08, .25 + t * 1.5, 0); e.material.opacity = Math.min(1, (1 - t) * 2.5); if (t < 1) return true; tops.remove(e); gone(e); return false; });
      },
      say(text, time) { if (words) { tops.remove(words); gone(words); } words = speech(text); words.scale.set(1.9, 1.01, 1); tops.add(words); until = time + Math.min(9, 3.5 + text.length * .06); },
      cheer(e) { for (let i = 0; i < 4; i++) { const s = emoji(e), z = i ? .2 + Math.random() * .12 : .42; s.scale.set(z, z, 1); s.userData = { age: -i * .12, x: i ? (Math.random() - .5) * .7 : 0 }; tops.add(s); rises.push(s); } },
      hit() { flash = 1; }, eat() { hand = 1; reach = 2.25; }, toss() { hand = 1; reach = 2.9; }, show(on) { root.visible = spot.visible = tops.visible = on; if (!on) stood.visible = false; },
      away() { scene.remove(root, tops, spot, stood); gone(stood); spot.geometry.dispose(); gone(root); gone(tops); } };
  }
  return { KINDS, COLOURS, tidy, make, blaster, foam, gone };
})();
