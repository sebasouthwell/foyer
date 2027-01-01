'use strict';
/* Popcorn: the striped bucket, and kernels that fly, bounce and lie about for a while. */
const CinemaPopcorn = (() => {
  const T = THREE, R = CinemaRules, MOST = 260, LIE = 14;
  /* One popped kernel: a few round lumps. */
  const lump = () => T.mergeGeometries([[0, 0, 0, .017], [.014, .006, .003, .012], [-.01, .009, .008, .012], [.001, -.007, -.013, .011], [-.006, .003, -.012, .01]].map(([x, y, z, r]) => new T.SphereGeometry(r, 9, 7).translate(x, y, z)));
  const white = () => new T.MeshStandardMaterial({ color: '#fff1c9', roughness: .95, emissive: '#5a4210', emissiveIntensity: .25 });
  /* level(k) shows how full it is, 0 to 1. */
  function bucket() {
    const c = document.createElement('canvas'); c.width = 256; c.height = 128; const g = c.getContext('2d'); for (let i = 0; i < 16; i++) { g.fillStyle = i % 2 ? '#f6efe2' : '#c9252f'; g.fillRect(i * 16, 0, 16, 128); } g.fillStyle = '#0002'; g.fillRect(0, 0, 256, 5);
    const map = new T.CanvasTexture(c); map.colorSpace = T.SRGBColorSpace; const all = new T.Group(), paper = new T.MeshStandardMaterial({ map, roughness: .75, side: T.DoubleSide });
    all.add(new T.Mesh(new T.CylinderGeometry(.115, .082, .22, 40, 1, true), paper), new T.Mesh(new T.CylinderGeometry(.083, .083, .006, 32).translate(0, -.108, 0), new T.MeshStandardMaterial({ color: '#efe6d6', roughness: .9 })));
    const top = new T.Mesh(T.mergeGeometries(Array.from({ length: 74 }, (_, i) => { const a = i * 2.39996, r = Math.sqrt((i + .5) / 74) * .09; return lump().rotateX(i * 1.3).rotateY(i * 2.1).translate(Math.cos(a) * r, .1 + .035 * (1 - (r / .09) ** 2) + (i % 3) * .006, Math.sin(a) * r); }).concat(new T.CylinderGeometry(.104, .1, .02, 24).translate(0, .088, 0))), white());
    all.add(top); all.traverse(m => { if (m.isMesh) m.castShadow = m.receiveShadow = true; }); all.level = k => { top.visible = k > 0; top.position.y = -.14 * (1 - k); top.scale.set(1 - .2 * (1 - k), 1, 1 - .2 * (1 - k)); }; return all;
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
  return { bucket, flying, BITES: 14 };
})();
