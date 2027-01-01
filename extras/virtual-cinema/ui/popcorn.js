'use strict';
/* Popcorn: the striped bucket, and kernels that fly, bounce and lie about for a while. */
const CinemaPopcorn = (() => {
  const T = THREE, R = CinemaRules, MOST = 260, LIE = 14;
  /* One popped kernel: a few round lumps. */
  const lump = (round = 9, high = 7) => T.mergeGeometries([[0, 0, 0, .017], [.014, .006, .003, .012], [-.01, .009, .008, .012], [.001, -.007, -.013, .011], [-.006, .003, -.012, .01]].map(([x, y, z, r]) => new T.SphereGeometry(r, round, high).translate(x, y, z)));
  const white = () => new T.MeshStandardMaterial({ color: '#fff1c9', roughness: .95, emissive: '#5a4210', emissiveIntensity: .25 });
  /* level(k) shows how full it is, 0 to 1. */
  function bucket() {
    const c = document.createElement('canvas'); c.width = 256; c.height = 128; const g = c.getContext('2d'); for (let i = 0; i < 16; i++) { g.fillStyle = i % 2 ? '#f6efe2' : '#c9252f'; g.fillRect(i * 16, 0, 16, 128); } g.fillStyle = '#0002'; g.fillRect(0, 0, 256, 5);
    const map = new T.CanvasTexture(c); map.colorSpace = T.SRGBColorSpace; const all = new T.Group(), paper = new T.MeshStandardMaterial({ map, roughness: .75, side: T.DoubleSide });
    all.add(new T.Mesh(new T.CylinderGeometry(.115, .082, .22, 40, 1, true), paper), new T.Mesh(new T.CylinderGeometry(.083, .083, .006, 32).translate(0, -.108, 0), new T.MeshStandardMaterial({ color: '#efe6d6', roughness: .9 })));
    const top = new T.Mesh(T.mergeGeometries(Array.from({ length: 74 }, (_, i) => { const a = i * 2.39996, r = Math.sqrt((i + .5) / 74) * .09; return lump().rotateX(i * 1.3).rotateY(i * 2.1).translate(Math.cos(a) * r, .1 + .035 * (1 - (r / .09) ** 2) + (i % 3) * .006, Math.sin(a) * r); }).concat(new T.CylinderGeometry(.104, .1, .02, 24).translate(0, .088, 0))), white());
    all.add(top); all.traverse(m => { if (m.isMesh) m.castShadow = m.receiveShadow = true; }); all.level = k => { top.visible = k > 0; top.position.y = -.14 * (1 - k); top.scale.set(1 - .2 * (1 - k), 1, 1 - .2 * (1 - k)); }; return all;
  }
  /* The heap in the machine, of the same kernels as in a bucket: only those that can be seen, over a soft filling. w, d and h are its size, and it stands on y = 0. */
  function heap(w, d, h) {
    const all = new T.Group(), gap = .031, at = [], any = k => (Math.random() - .5) * k, top = heap.top = (x, z) => h * (.72 + .28 * Math.max(0, 1 - (x / w * 2) ** 2) * Math.max(0, 1 - (z / d * 2) ** 2));
    for (let x = -w / 2 + .02; x <= w / 2 - .02; x += gap) for (let z = -d / 2 + .02; z <= d / 2 - .02; z += gap) at.push([x + any(.02), top(x, z) + any(.016), z + any(.02)]);
    for (let y = .015; y < h * .72; y += gap) { for (let x = -w / 2 + .02; x <= w / 2 - .02; x += gap) for (const s of [-1, 1]) at.push([x + any(.018), y + any(.016), s * (d / 2 - .02) + any(.012)]); for (let z = -d / 2 + .05; z <= d / 2 - .05; z += gap) for (const s of [-1, 1]) at.push([s * (w / 2 - .02) + any(.012), y + any(.016), z + any(.018)]); }
    const it = new T.InstancedMesh(lump(6, 4), new T.MeshStandardMaterial({ color: '#fff1c9', roughness: .95, emissive: '#6b4c14', emissiveIntensity: .45 }), at.length), M = new T.Matrix4(), Q = new T.Quaternion(), E = new T.Euler(), P = new T.Vector3(), K = new T.Vector3();
    at.forEach(([x, y, z], i) => it.setMatrixAt(i, M.compose(P.set(x, y, z), Q.setFromEuler(E.set(any(6.3), any(6.3), any(6.3))), K.setScalar(.95 + any(.3))))); it.computeBoundingSphere(); it.receiveShadow = true;
    const fill = new T.PlaneGeometry(w - .05, d - .05, 12, 12).rotateX(-Math.PI / 2), p = fill.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, top(p.getX(i), p.getZ(i)) - .012); fill.computeVertexNormals();
    const soft = new T.MeshStandardMaterial({ color: '#d9b766', roughness: 1, emissive: '#4a340c', emissiveIntensity: .4 }); all.add(it, new T.Mesh(fill, soft), new T.Mesh(new T.BoxGeometry(w - .05, h * .7, d - .05).translate(0, h * .35, 0), soft)); return all;
  }
  /* Over the heap hangs a kettle, and out of it kernels leap, tumble and land on the heap, a batch at a time. Where each one is follows from the time alone.
     w, d, h: the heap under it. tall: how much room there is. metal: what the kettle is made of. */
  function kettle(w, d, h, tall, metal) {
    const all = new T.Group(), N = 34, Y = tall - .24, G = 4.2, it = new T.InstancedMesh(lump(7, 5), white(), N), M = new T.Matrix4(), Q = new T.Quaternion(), E = new T.Euler(), P = new T.Vector3(), K = new T.Vector3(), own = (n, i, k) => { const v = Math.sin(n * 127.1 + i * 311.7 + k * 74.7) * 43758.5453; return v - Math.floor(v); };
    const pot = new T.Mesh(T.mergeGeometries([new T.CylinderGeometry(.118, .1, .1, 40, 1, true), new T.CylinderGeometry(.1, .065, .035, 40).translate(0, -.0675, 0), new T.CylinderGeometry(.108, .09, .1, 40, 1, true).scale(-1, 1, 1), new T.CylinderGeometry(.1, .1, .006, 32).translate(0, .012, 0), new T.TorusGeometry(.114, .006, 8, 40).rotateX(Math.PI / 2).translate(0, .05, 0), new T.CylinderGeometry(.007, .007, .25, 10).rotateZ(Math.PI / 2).translate(.235, .02, 0), new T.CylinderGeometry(.007, .007, .25, 10).rotateZ(Math.PI / 2).translate(-.235, .02, 0)]), metal); pot.position.y = Y; pot.castShadow = true;
    it.frustumCulled = false; all.add(pot, it);
    return Object.assign(all, { tick(time) {
      for (let i = 0; i < N; i++) {
        const turn = 1.7 + own(0, i, 1) * 1.5, at = time + own(0, i, 2) * turn, n = Math.floor(at / turn) % 9973, u = at % turn, busy = .5 + .5 * Math.sin((time - u) * .62), a = own(n, i, 3) * 6.283, far = .55 + .45 * own(n, i, 4), x1 = Math.cos(a) * (w / 2 - .05) * far, z1 = Math.sin(a) * (d / 2 - .05) * far, x0 = Math.cos(a) * .07, z0 = Math.sin(a) * .07, low = heap.top(x1, z1) + .008;
        const up = .75 + own(n, i, 5) * .42, land = (up + Math.sqrt(up * up + 2 * G * (Y + .04 - low))) / G, f = Math.min(1, u / land), on = own(n, i, 6) < .12 + .88 * busy, left = turn - u, k = on ? Math.min(1, u * 14 + .3, left * 4) : 0;
        const hop = u > land && u < land + .16 ? Math.sin((u - land) / .16 * Math.PI) * .018 : 0;
        it.setMatrixAt(i, M.compose(P.set(x0 + (x1 - x0) * f, f < 1 ? Y + .04 + up * u - G * u * u / 2 : low + hop, z0 + (z1 - z0) * f), Q.setFromEuler(E.set(a + f * 9, f * 7 + i, 0)), K.setScalar(Math.max(k, 1e-4))));
      }
      it.instanceMatrix.needsUpdate = true;
    } });
  }
  function flying(scene) {
    const it = new T.InstancedMesh(lump(), white(), MOST), M = new T.Matrix4(), Q = new T.Quaternion(), E = new T.Euler(), P = new T.Vector3(), one = new T.Vector3(1, 1, 1), bits = []; it.count = 0; it.frustumCulled = false; it.castShadow = true; scene.add(it);
    return { get count() { return bits.length; },
      /* way: where the hand went; wild: how far apart they go. */
      toss(from, way, n, speed, wild) { for (let i = 0; i < n; i++) { if (bits.length >= MOST) bits.shift(); const r = () => (Math.random() - .5) * 2, k = speed * (.75 + Math.random() * .5); bits.push({ x: from.x + r() * .05, y: from.y + r() * .04, z: from.z + r() * .05, vx: way.x * k + r() * wild, vy: way.y * k + r() * wild, vz: way.z * k + r() * wild, a: Math.random() * 6, b: Math.random() * 6, w: 5 + Math.random() * 9, age: 0, lies: false }); } },
      tick(dt) {
        for (let i = bits.length - 1; i >= 0; i--) {
          const b = bits[i]; b.age += dt; if (b.age > LIE) { bits.splice(i, 1); continue; } if (b.lies) continue;
          b.vy -= 7.5 * dt; const drag = Math.exp(-dt * .9); b.vx *= drag; b.vz *= drag; b.vy *= drag; b.a += b.w * dt; b.b += b.w * .7 * dt; const was = { x: b.x, y: b.y, z: b.z }, to = { x: b.x + b.vx * dt, y: b.y + b.vy * dt, z: b.z + b.vz * dt };
          let t = 2, s = null; for (const q of R.solids) { if (q.off) continue; const m = R.meets(was, to, q, .012); if (m != null && m < t) { t = m; s = q; } }
          if (!s) { Object.assign(b, to); continue; }
          // On top of something it bounces and comes to rest. Against a side it drops down.
          b.x = was.x + (to.x - was.x) * t; b.y = was.y + (to.y - was.y) * t; b.z = was.z + (to.z - was.z) * t;
          if (was.y >= s.y1 - .005) { b.y = s.y1 + .0125; if (Math.abs(b.vy) < .7) b.lies = true; b.vy = Math.abs(b.vy) * .34; b.vx *= .55; b.vz *= .55; } else if (was.y <= s.y0) b.vy = -Math.abs(b.vy) * .3; else { Object.assign(b, was); b.vx *= -.3; b.vz *= -.3; }
        }
        it.count = bits.length; bits.forEach((b, i) => { const k = Math.min(1, (LIE - b.age) * 2); it.setMatrixAt(i, M.compose(P.set(b.x, b.y, b.z), Q.setFromEuler(E.set(b.a, b.b, 0)), one.setScalar(k))); }); it.instanceMatrix.needsUpdate = true;
      } };
  }
  return { bucket, heap, kettle, flying, BITES: 14 };
})();
