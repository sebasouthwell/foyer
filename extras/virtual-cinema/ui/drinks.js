'use strict';
/* Drinks: a clear cup with something in it, and how it is filled under a tap. Which tap gives what is in rules.js. */
const CinemaDrinks = (() => {
  const T = THREE, R = CinemaRules, TONES = ['#b3262b', '#f08a24', '#4fb95f', '#4a2a17', '#3d9cf0', '#f04f6b'], HIGH = .17;
  /* Its middle is at 0. level(k): how full it is, 0 to 1. tone(t): what is in it, by the number of its tap. */
  function glass(t = 0) {
    const all = new T.Group(), clear = new T.MeshStandardMaterial({ color: '#eaf4f6', roughness: .15, transparent: true, opacity: .3, side: T.DoubleSide, depthWrite: false }), wet = new T.MeshStandardMaterial({ roughness: .25 }), H = HIGH - .024;
    const drink = new T.Mesh(new T.CylinderGeometry(.05, .039, H, 28).translate(0, H / 2, 0), wet), straw = new T.Mesh(new T.CylinderGeometry(.0045, .0045, .21, 10), new T.MeshStandardMaterial({ color: '#d8323c', roughness: .5 }));
    drink.position.y = -HIGH / 2 + .006; straw.position.set(.016, .035, 0); straw.rotation.z = -.16; all.add(drink, straw, new T.Mesh(new T.CylinderGeometry(.055, .042, HIGH, 32, 1, true), clear), new T.Mesh(new T.TorusGeometry(.055, .0028, 8, 32).rotateX(Math.PI / 2).translate(0, HIGH / 2, 0), clear)); drink.castShadow = true;
    all.level = k => { drink.visible = k > .01; drink.scale.set(.8 + .2 * k, Math.max(k, .01), .8 + .2 * k); }; all.tone = n => { wet.color.set(TONES[n] || TONES[0]); wet.emissive.set(TONES[n] || TONES[0]); wet.emissiveIntensity = n > 3 ? .3 : .12; }; all.straw = straw; all.slosh = (x, z) => drink.rotation.set(x, 0, z); // what is in it leans as it is carried
    all.tone(t); all.level(1); return all;
  }
  /* A cup under tap n while it fills: the stream thins as it falls and wavers, drops jump where it lands, bubbles rise, and the surface ripples as it climbs.
     tick(u, time): u is how far it is, 0 to 1. */
  function pouring(n) {
    const tap = R.TAPS[n], all = glass(tap.t), icy = tap.t > 3, mat = new T.MeshStandardMaterial({ color: TONES[tap.t], roughness: .12, emissive: TONES[tap.t], emissiveIntensity: .35 }), pale = new T.MeshStandardMaterial({ color: TONES[tap.t], roughness: .3, emissive: '#ffffff', emissiveIntensity: .22 });
    const run = new T.Mesh(new T.CylinderGeometry(1, 1, 1, 14, 30, true), mat), rest = run.geometry.attributes.position.array.slice(), top = new T.Mesh(new T.SphereGeometry(1, 30, 16), mat), flat = top.geometry.attributes.position.array.slice();
    const many = (count, r, m) => { const it = new T.InstancedMesh(new T.SphereGeometry(r, 8, 6), m, count); it.frustumCulled = false; all.add(it); return it; }, drops = many(18, .0042, mat), fizz = many(20, .0026, pale), M = new T.Matrix4(), own = (i, k) => { const v = Math.sin(i * 91.7 + k * 47.3) * 43758.5453; return v - Math.floor(v); }, SPOUT = .11, LOW = -HIGH / 2 + .008, put = (it, i, x, y, z, k) => { M.makeScale(k, k, k); M.setPosition(x, y, z); it.setMatrixAt(i, M); };
    run.frustumCulled = top.frustumCulled = false; all.position.set(tap.x, R.UP + 1.132, tap.z); all.straw.visible = false; all.add(run, top); all.level(0);
    return Object.assign(all, { tick(u, time) {
      const k = Math.min(1, Math.max(0, (u - .12) / .74)), high = LOW + k * (HIGH - .03), wide = (.8 + .2 * k) * (.039 + .011 * k) - .0015, on = u > .05 && u < .9, head = Math.min(1, (u - .05) / .07), tail = Math.max(0, (u - .86) / .04); // the stream starts at the spout, and its end falls after it
      all.level(k); run.visible = on; top.visible = k > .02;
      if (on) { const from = SPOUT + (high - SPOUT) * tail, to = SPOUT + (high - SPOUT) * head, p = run.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const d = .5 - rest[i * 3 + 1], y = from + (to - from) * d, t = (SPOUT - y) / (SPOUT - LOW), r = (icy ? .0115 : .0085) * (1 - .42 * Math.sqrt(Math.max(0, t))) * (1 + .16 * Math.sin(t * 24 - time * 34 + n)) + (d > .97 ? .004 : 0), sway = t * t * .0035; p.setXYZ(i, rest[i * 3] * r + Math.sin(time * 9 + t * 5) * sway, y, rest[i * 3 + 2] * r + Math.cos(time * 7.3 + t * 4) * sway); } p.needsUpdate = true; run.geometry.computeVertexNormals(); }
      if (top.visible) { const p = top.geometry.attributes.position, calm = on ? 1 : Math.max(0, 1 - (u - .9) * 12); for (let i = 0; i < p.count; i++) { const x = flat[i * 3], z = flat[i * 3 + 2], d = Math.hypot(x, z); p.setXYZ(i, x * wide, high + flat[i * 3 + 1] * .0012 + calm * (Math.sin(d * 15 - time * 26) * .0022 * (1 - d * .6) + Math.sin(x * 5 + time * 11) * .0012), z * wide); } p.needsUpdate = true; top.geometry.computeVertexNormals(); }
      for (let i = 0; i < 18; i++) { const long = .2 + own(i, 1) * .16, at = time + own(i, 2), q = (at % long) / long, turn = Math.floor(at / long) % 997, a = own(i, turn) * 6.283, far = (.008 + own(i, turn + 3) * .022) * q; put(drops, i, Math.cos(a) * far, high + (.02 + own(i, turn + 7) * .03) * 4 * q * (1 - q), Math.sin(a) * far, on && head === 1 && k > 0 && tail === 0 ? 1 - q * .5 : 1e-4); } drops.instanceMatrix.needsUpdate = true;
      for (let i = 0; i < 20; i++) { const q = (time * (.9 + own(i, 1)) + own(i, 2)) % 1, a = own(i, 3) * 6.283, r = wide * (.86 + .12 * own(i, 4)); put(fizz, i, Math.cos(a) * r, LOW + (high - LOW) * q, Math.sin(a) * r, !icy && k > .06 ? .5 + q * .7 : 1e-4); } fizz.instanceMatrix.needsUpdate = true;
    } });
  }
  return { glass, pouring, SIPS: 10, FILL: 2.2 };
})();
