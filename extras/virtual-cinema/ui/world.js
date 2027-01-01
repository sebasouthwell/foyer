'use strict';
/* What the place looks like. All of it is made here from shapes and small painted textures, so there are no pictures or models to
   download, and it takes the colours of the skin that is on. */
const CinemaWorld = (() => {
  const T = THREE, R = CinemaRules;
  const mix = (a, b, t) => '#' + new T.Color(a).lerp(new T.Color(b), t).getHexString();
  function paint(w, h, draw, metres) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); draw(g, w, h);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; if (metres) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(1 / metres, 1 / metres); } return t;
  }
  const grain = (g, w, h, n, dark, light) => { for (let i = 0; i < n; i++) { g.fillStyle = Math.random() < .5 ? dark : light; g.fillRect(Math.random() * w, Math.random() * h, 1.5, 1.5); } };

  function looks(c) {
    const std = (o, rough = .9) => new T.MeshStandardMaterial({ roughness: rough, metalness: 0, ...o });
    const carpet = paint(256, 256, (g, w, h) => { // fans, as in an old picture palace
      g.fillStyle = mix(c.velvet, '#000000', .35); g.fillRect(0, 0, w, h);
      for (let y = 0; y <= 4; y++) for (let x = -1; x <= 4; x++) { const X = x * 64 + (y % 2) * 32 + 32, Y = y * 64; for (const [r, k] of [[31, mix(c.velvet, c.bulb, .30)], [25, mix(c.velvet, '#000000', .5)], [17, mix(c.velvet, c.bulb, .45)], [10, mix(c.velvet, '#000000', .45)], [4, c.bulb]]) { g.fillStyle = k; g.beginPath(); g.arc(X, Y, r, Math.PI, 0); g.fill(); } }
      grain(g, w, h, 5000, '#0002', '#fff1'); }, 1.6);
    const drape = paint(256, 256, (g, w, h) => { for (let x = 0; x < w; x++) { const f = .5 + .5 * Math.sin(x / w * Math.PI * 16), s = .5 + .5 * Math.sin(x / w * Math.PI * 6 + 1); g.fillStyle = mix(mix(c.velvet, '#000000', .72), c.velvet, f * .6 + s * .2); g.fillRect(x, 0, 1, h); } }, 3.2);
    const marble = paint(512, 512, (g, w, h) => { for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { g.fillStyle = (x + y) % 2 ? mix(c.night, '#000000', .15) : mix(c.paper, c.mist, .55); g.fillRect(x * 128, y * 128, 128, 128); g.strokeStyle = (x + y) % 2 ? '#ffffff14' : '#00000018'; for (let n = 0; n < 5; n++) { g.beginPath(); let a = x * 128 + Math.random() * 128, b = y * 128; g.save(); g.rect(x * 128, y * 128, 128, 128); g.clip(); g.beginPath(); g.moveTo(a, b); while (b < y * 128 + 128) g.lineTo(a += (Math.random() - .5) * 26, b += 14); g.stroke(); g.restore(); } } g.strokeStyle = '#0006'; for (let i = 0; i <= 4; i++) { g.strokeRect(i * 128, -2, .5, 520); g.strokeRect(-2, i * 128, 520, .5); } }, 4);
    const panel = paint(256, 512, (g, w, h) => { const base = mix(c.wall, c.velvet, .35); g.fillStyle = base; g.fillRect(0, 0, w, h); g.fillStyle = mix(base, '#000000', .35); g.fillRect(0, h * .76, w, h * .24); // wood below, paper above
      for (let i = 0; i < 4; i++) { const x = i * 64 + 32; g.fillStyle = mix(base, c.bulb, .16); g.beginPath(); g.ellipse(x, 90, 15, 30, 0, 0, 7); g.ellipse(x + 32, 250, 15, 30, 0, 0, 7); g.fill(); g.fillStyle = mix(base, c.bulb, .34); g.beginPath(); g.ellipse(x, 90, 5, 12, 0, 0, 7); g.ellipse(x + 32, 250, 5, 12, 0, 0, 7); g.fill(); }
      g.fillStyle = c.bulb; g.globalAlpha = .7; g.fillRect(0, h * .755, w, 4); g.globalAlpha = 1; g.strokeStyle = '#0007'; g.lineWidth = 3; g.strokeRect(14, h * .8, w - 28, h * .15); }, 0); panel.wrapS = panel.wrapT = T.RepeatWrapping; panel.repeat.set(1 / 2.4, 1 / 4.8); panel.offset.y = -R.UP / 4.8;
    const brick = paint(256, 256, (g, w, h) => { g.fillStyle = mix(c.night, '#000000', .4); g.fillRect(0, 0, w, h); for (let y = 0; y < 8; y++) for (let x = -1; x < 4; x++) { g.fillStyle = mix(mix('#4d3a38', c.velvet, .4), '#000000', Math.random() * .3); g.fillRect(x * 64 + (y % 2) * 32 + 2, y * 32 + 2, 60, 28); } grain(g, w, h, 6000, '#0003', '#fff1'); }, 2);
    const court = paint(256, 256, (g, w, h) => { g.fillStyle = mix('#3c4148', c.night, .45); g.fillRect(0, 0, w, h); grain(g, w, h, 9000, '#0003', '#fff1'); g.strokeStyle = '#0005'; g.lineWidth = 2; g.strokeRect(0, 0, w, h); }, 3);
    const crate = paint(256, 256, (g, w, h) => { g.fillStyle = '#9b7145'; g.fillRect(0, 0, w, h); for (let i = 0; i < 6; i++) { g.fillStyle = i % 2 ? '#8a6239' : '#a87c4d'; g.fillRect(0, i * 43, w, 41); } grain(g, w, h, 4000, '#0002', '#fff1'); g.strokeStyle = '#6d4c2b'; g.lineWidth = 26; g.strokeRect(13, 13, w - 26, h - 26); g.beginPath(); g.moveTo(20, 20); g.lineTo(w - 20, h - 20); g.stroke(); g.strokeStyle = '#0004'; g.lineWidth = 2; g.strokeRect(26, 26, w - 52, h - 52); }, 0);
    return { carpet: std({ map: carpet }, 1), drape: std({ map: drape }, .95), marble: std({ map: marble }, .28), panel: std({ map: panel }, .7), brick: std({ map: brick }), court: std({ map: court }, .7), crate: std({ map: crate }, .8),
      black: std({ color: mix(c.night, '#000000', .7) }, 1), plaster: std({ color: mix(c.wall, c.paper, .12) }), stage: std({ color: mix('#2a1a12', c.night, .4) }, .45), counter: std({ color: mix(c.velvet, '#000000', .15) }, .35), shelf: std({ color: mix('#3a2417', c.night, .3) }, .5),
      sofa: std({ color: mix(c.velvet, c.bulb, .18) }, .95), table: std({ color: '#2b1d14' }, .3), arcade: std({ color: '#15151c' }, .4), deck: std({ color: mix('#5c6168', c.night, .4) }, .6), barrier: std({ color: c.bulb }, .55), gold: new T.MeshStandardMaterial({ color: c.bulb, roughness: .3, metalness: .75 }), seat: std({ color: mix(c.velvet, '#b0182c', .35) }, .95), dark: std({ color: '#121216' }, .6) };
  }

  /* Boxes of one look become one mesh, with the texture in metres so that it runs on across them. */
  function build(solids, mats, scene) {
    const by = {};
    for (const s of solids) { if (s.look === 'none') continue; (by[s.look] ||= []).push(s); }
    for (const [look, all] of Object.entries(by)) {
      const pos = [], nor = [], uv = [], idx = [], fit = look === 'crate';
      const face = (p, n, u) => { const b = pos.length / 3; p.forEach((v, i) => { pos.push(...v); nor.push(...n); uv.push(...u[i]); }); idx.push(b, b + 1, b + 2, b, b + 2, b + 3); };
      for (const s of all) {
        const { x0, x1, y0, y1, z0, z1 } = s, q = fit ? [[0, 0], [1, 0], [1, 1], [0, 1]] : null;
        face([[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], [0, 1, 0], q || [[x0, -z1], [x1, -z1], [x1, -z0], [x0, -z0]]);
        face([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], [0, -1, 0], q || [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]);
        face([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [0, 0, 1], q || [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]);
        face([[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], [0, 0, -1], q || [[-x1, y0], [-x0, y0], [-x0, y1], [-x1, y1]]);
        face([[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], [1, 0, 0], q || [[-z1, y0], [-z0, y0], [-z0, y1], [-z1, y1]]);
        face([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], [-1, 0, 0], q || [[z0, y0], [z1, y0], [z1, y1], [z0, y1]]);
      }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('normal', new T.BufferAttribute(new Float32Array(nor), 3)); g.setAttribute('uv', new T.BufferAttribute(new Float32Array(uv), 2)); g.setIndex(idx);
      const m = new T.Mesh(g, mats[look]); m.matrixAutoUpdate = false; scene.add(m);
    }
  }

  /* Small parts that are only there to be seen, joined by what they are made of. */
  function pieces(scene) {
    const by = new Map();
    return { put(mat, geo, x, y, z, rx = 0, ry = 0, rz = 0) { geo.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z); if (!geo.index) { const n = geo.attributes.position.count; geo.setIndex([...Array(n).keys()]); } (by.get(mat) || by.set(mat, []).get(mat)).push(geo); },
      done() { for (const [mat, all] of by) { const m = new T.Mesh(T.mergeGeometries(all), mat); m.matrixAutoUpdate = false; scene.add(m); } } };
  }

  const glowPaint = () => paint(128, 128, g => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, '#ffff'); r.addColorStop(.25, '#fff7'); r.addColorStop(1, '#fff0'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });

  function make(c, words) {
    const scene = new T.Scene(), mats = looks(c), U = R.UP; scene.background = new T.Color(mix(c.night, '#000000', .8));
    build(R.solids, mats, scene);
    const P = pieces(scene), B = (x, y, z) => new T.BoxGeometry(x, y, z), lit = (color, k = 1) => new T.MeshBasicMaterial({ color: new T.Color(color).multiplyScalar(k) });
    const warm = lit(mix('#ffd9a0', c.bulb, .35), 1.25), accent = lit(c.bulb, 1.2), cool = lit(mix('#7ad7ff', c.bulb, .15), 1.1), glow = glowPaint();
    const halo = (x, y, z, size, color, k = .35) => { const s = new T.Sprite(new T.SpriteMaterial({ map: glow, color, transparent: true, opacity: k, blending: T.AdditiveBlending, depthWrite: false })); s.position.set(x, y, z); s.scale.setScalar(size); scene.add(s); return s; };

    /* ---- seats: one of each part, many times ---- */
    const parts = [[new T.RoundedBoxGeometry(.86, .2, .56, 3, .07), mats.seat, 0, .46, .02], [new T.RoundedBoxGeometry(.86, .78, .17, 3, .07), mats.seat, 0, .78, .33], [new T.RoundedBoxGeometry(.13, .1, .56, 2, .04), mats.dark, -.55, .66, .05], [B(.08, .6, .4), mats.dark, -.55, .32, .08], [new T.CylinderGeometry(.055, .045, .06, 10), mats.dark, -.55, .73, -.15]];
    for (const [g, m, x, y, z] of parts) { g.translate(x, y, z); const it = new T.InstancedMesh(g, m, R.seats.length), M = new T.Matrix4(); R.seats.forEach((s, i) => it.setMatrixAt(i, M.makeTranslation(s.x, s.y, s.z))); scene.add(it); }

    /* ---- the auditorium ---- */
    const S = R.SCREEN;
    for (const [w, h, x, y] of [[S.w + .7, .3, 0, S.y + S.h / 2 + .2], [S.w + .7, .3, 0, S.y - S.h / 2 - .2], [.3, S.h + .7, -S.w / 2 - .2, S.y], [.3, S.h + .7, S.w / 2 + .2, S.y]]) P.put(mats.dark, B(w, h, .22), x, y, S.z + .02);
    for (const side of [-1, 1]) { for (let i = 0; i < 9; i++) P.put(mats.seat, new T.CylinderGeometry(.17, .2, 8.9, 10, 1), side * (S.w / 2 + .55 + i * .24), 5.1, S.z + .2 + (i % 2) * .14); } // curtains, drawn back
    P.put(mats.seat, B(18, 1, .5), 0, 9.5, S.z + .35); for (let i = 0; i < 30; i++) P.put(mats.gold, new T.SphereGeometry(.09, 8, 6), -8.7 + i * .6, 8.98, S.z + .62);
    for (const side of [-1, 1]) for (let i = 0; i < 5; i++) { const z = -9 + i * 4.1, y = 3.3 + Math.max(0, i - 1) * .75; P.put(mats.gold, new T.CylinderGeometry(.19, .07, .46, 14, 1, true), side * 8.86, y, z); P.put(warm, new T.SphereGeometry(.1, 10, 8), side * 8.84, y + .2, z); halo(side * 8.75, y + .55, z, 2.6, mix('#ffb765', c.bulb, .4), .3); }
    for (let r = 1; r < 7; r++) for (const side of [-1, 1]) { P.put(accent, B(1.7, .03, .03), side * 7.95, .45 * r - .03, -4 + 1.6 * r - .01); P.put(mats.carpet, B(2, .225, .5), side * 7.98, .45 * r - .3375, -4 + 1.6 * r - .25); } // lights along the steps, and steps between the rows
    for (let x = -4; x <= 4; x += 2) for (let z = -8; z <= 8; z += 4) P.put(warm, new T.CylinderGeometry(.1, .1, .04, 12), x * 1.7, 9.99, z);
    P.put(mats.dark, B(1, .7, .6), 0, 8.2, 9.7); P.put(cool, new T.CylinderGeometry(.12, .12, .1, 14), 0, 8.15, 9.35, Math.PI / 2);

    /* ---- signs ---- */
    const sign = (text, w, h, x, y, z, ry, o = {}) => { const k = 120, t = paint(w * k, h * k, (g, W, H) => { if (o.back) { g.fillStyle = o.back; g.fillRect(0, 0, W, H); } g.textAlign = 'center'; g.textBaseline = 'middle'; let f = H * (o.size || .6); do g.font = `${o.weight || 700} ${f}px ${o.font || 'Georgia,serif'}`; while (g.measureText(text).width > W * .9 && (f *= .94)); g.shadowColor = o.color || c.bulb; g.shadowBlur = H * .16; g.fillStyle = o.color || c.bulb; g.fillText(text, W / 2, H * .53); g.shadowBlur = H * .05; g.fillStyle = mix(o.color || c.bulb, '#ffffff', .55); g.fillText(text, W / 2, H * .53); });
      const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map: t, transparent: !o.back, depthWrite: !!o.back })); m.position.set(x, y, z); m.rotation.y = ry; scene.add(m); return m; };
    for (const x of [-7.3, 7.3]) { sign(words.screen, 1.9, .42, x, U + 3.1, 10.43, 0, { back: '#0b0b10' }); sign(words.lobby, 1.5, .34, x, U + 3, 9.97, Math.PI, { back: '#0b0b10' }); }
    sign('FOYER', 7, 1.5, 0, U + 3.35, 24.95, Math.PI, { size: .8 }); halo(0, U + 3.3, 24.5, 8, c.bulb, .16);
    sign(words.arena, 2.6, .5, 11.96, U + 3.45, 17.5, -Math.PI / 2, { back: '#0b0b10', color: '#ff6a5e', font: 'system-ui,sans-serif' }); sign(words.lobby, 2, .45, 12.45, U + 3.4, 17.5, Math.PI / 2, { back: '#0b0b10' });

    /* ---- the lobby ---- */
    P.put(mats.gold, B(7.4, .06, 1.1), 0, U + 1.13, 21.45); P.put(mats.gold, B(7.3, .05, .02), 0, U + .2, 20.99); P.put(mats.gold, B(7.3, .05, .02), 0, U + .95, 20.99);
    // the popcorn machine, and cups and boxes
    P.put(mats.seat, B(.9, .5, .7), -2.2, U + 1.41, 21.5); P.put(mats.seat, B(.95, .16, .75), -2.2, U + 2.5, 21.5); for (const [x, z] of [[-.42, -.32], [.42, -.32], [-.42, .32], [.42, .32]]) P.put(mats.gold, B(.04, .84, .04), -2.2 + x, U + 2.05, 21.5 + z);
    const corn = new T.MeshStandardMaterial({ color: '#ffe6a3', roughness: 1, emissive: '#7a5a1c', emissiveIntensity: .8 }); for (let i = 0; i < 90; i++) P.put(corn, new T.SphereGeometry(.05 + Math.random() * .03, 5, 4), -2.2 + (Math.random() - .5) * .74, U + 1.7 + Math.random() * .28 * (1 - Math.random() * .4), 21.5 + (Math.random() - .5) * .54); halo(-2.2, U + 2, 21.3, 1.8, '#ffcf7a', .35);
    const white = new T.MeshStandardMaterial({ color: '#f3ede2', roughness: .7 }); for (let i = 0; i < 6; i++) { P.put(i % 2 ? white : mats.seat, new T.CylinderGeometry(.13, .09, .26, 12), .3 + i * .33, U + 1.3, 21.3 + (i % 3) * .16); }
    for (let r = 0; r < 3; r++) for (let i = 0; i < 12; i++) P.put([mats.seat, mats.gold, white, mats.sofa][(i * 7 + r * 3) % 4], B(.24, .3 + (i % 3) * .06, .18), -2.2 + i * .4, U + .55 + r * .68, 24.26);
    for (const s of R.solids.filter(s => s.look === 'arcade')) { const z = (s.z0 + s.z1) / 2, i = Math.round(z), col = [accent, cool, lit('#ff5f8a')][i % 3]; P.put(mats.dark, B(.5, .1, .84), -10.85, U + .98, z); P.put(col, B(.02, .55, .68), -10.985, U + 1.42, z); P.put(col, B(.02, .2, .8), -10.985, U + 1.79, z); P.put(mats.seat, new T.SphereGeometry(.045, 8, 6), -10.7, U + 1.16, z - .2); P.put(mats.dark, new T.CylinderGeometry(.015, .015, .12), -10.7, U + 1.08, z - .2); halo(-10.7, U + 1.45, z, 1.5, col.color, .28); }
    // pictures of no film in particular
    const art = [['#16324f', '#f4b860', 0], ['#4a1942', '#ff8fa3', 1], ['#123c35', '#9be8c4', 2], ['#3d1f14', '#ffcf87', 3]];
    const posters = [[-4.7, 10.47, 0], [-2.35, 10.47, 0], [2.35, 10.47, 0], [4.7, 10.47, 0]];
    posters.forEach(([x, z, ry], i) => { const [a, b, k] = art[i], t = paint(300, 440, (g, w, h) => { const s = g.createLinearGradient(0, 0, 0, h); s.addColorStop(0, a); s.addColorStop(1, mix(a, b, .5)); g.fillStyle = s; g.fillRect(0, 0, w, h); g.fillStyle = b;
        if (k === 0) { g.beginPath(); g.arc(150, 170, 74, 0, 7); g.fill(); g.fillStyle = a; for (let y = 180; y < 260; y += 13) g.fillRect(60, y, 180, 3 + (y - 180) / 10); g.fillStyle = mix(a, '#000000', .5); g.beginPath(); g.moveTo(0, 440); g.lineTo(0, 330); g.lineTo(90, 250); g.lineTo(170, 330); g.lineTo(230, 280); g.lineTo(300, 340); g.lineTo(300, 440); g.fill(); }
        if (k === 1) { for (let n = 0; n < 9; n++) { g.globalAlpha = .15 + n * .09; g.beginPath(); g.ellipse(150, 200, 130 - n * 14, 150 - n * 17, n * .2, 0, 7); g.fill(); } g.globalAlpha = 1; }
        if (k === 2) { for (let n = 0; n < 60; n++) g.fillRect(Math.random() * w, Math.random() * 300, 2, 2); g.beginPath(); g.arc(210, 110, 42, 0, 7); g.fill(); g.fillStyle = mix(a, '#000000', .45); g.beginPath(); g.moveTo(120, 420); g.lineTo(140, 190); g.lineTo(150, 130); g.lineTo(160, 190); g.lineTo(180, 420); g.fill(); g.fillRect(0, 400, w, 40); }
        if (k === 3) { for (let n = 0; n < 7; n++) { g.fillStyle = n % 2 ? b : mix(b, a, .5); g.beginPath(); g.moveTo(150, 210); g.arc(150, 210, 150, n * .9, n * .9 + .45); g.fill(); } g.fillStyle = a; g.beginPath(); g.arc(150, 210, 46, 0, 7); g.fill(); }
        g.fillStyle = '#fff'; g.globalAlpha = .9; g.fillRect(60, 356, 180, 12); g.globalAlpha = .5; g.fillRect(90, 380, 120, 5); g.fillRect(80, 392, 140, 5); });
      const m = new T.Mesh(new T.PlaneGeometry(1.5, 2.2), new T.MeshStandardMaterial({ map: t, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: .45, roughness: .4 })); m.position.set(x, U + 2, z); m.rotation.y = ry; scene.add(m); P.put(mats.gold, B(1.68, 2.38, .06), x, U + 2, 10.42); });
    for (const [x, z] of [[-6, 14], [6, 14], [-6, 20], [6, 20], [0, 16.5]]) { P.put(mats.gold, new T.TorusGeometry(.62, .035, 8, 32), x, U + 4.2, z, Math.PI / 2); P.put(warm, new T.CylinderGeometry(.5, .5, .09, 24), x, U + 4.24, z); P.put(mats.gold, new T.CylinderGeometry(.02, .02, .55), x, U + 4.52, z); halo(x, U + 4.1, z, 3.4, '#ffc987', .28); }
    for (let i = 0; i < 4; i++) { const x = 3.9 + i * 1.2; P.put(mats.gold, new T.CylinderGeometry(.035, .035, 1, 10), x, U + .5, 18.6); P.put(mats.gold, new T.CylinderGeometry(.17, .19, .05, 16), x, U + .03, 18.6); P.put(mats.gold, new T.SphereGeometry(.06, 10, 8), x, U + 1.03, 18.6); if (i < 3) P.put(mats.seat, new T.TorusGeometry(.6, .025, 6, 14, Math.PI), x + .6, U + .98, 18.6, 0, 0, Math.PI); }

    /* ---- the arena ---- */
    for (let i = 0; i < 4; i++) { const z = 11 + i * 5.3; P.put(cool, B(20, .07, .12), 24, U + 6.6, z); } for (const [x, z, w, d] of [[24, 8.06, 23.4, .04], [24, 29.94, 23.4, .04]]) P.put(accent, B(w, .08, d), x, U + 3.2, z); P.put(accent, B(.04, .08, 21.8), 35.95, U + 3.2, 19);
    P.put(accent, B(6.04, .05, .05), 24, U + 1.48, 16.5); P.put(accent, B(6.04, .05, .05), 24, U + 1.48, 21.5);

    P.done();
    /* ---- light ---- */
    scene.add(new T.HemisphereLight(mix('#cfd6ff', c.paper, .3), mix(c.velvet, '#000000', .3), .75));
    const lamp = (color, k, x, y, z, far) => { const l = new T.PointLight(color, k, far, 1.4); l.position.set(x, y, z); scene.add(l); return l; };
    const house = [lamp('#ffb877', 34, 0, 8.4, -3, 22), lamp('#ffb877', 26, 0, 8.6, 6, 18)];
    lamp('#ffd2a0', 30, -6, U + 3.8, 17, 17); lamp('#ffd2a0', 30, 6, U + 3.8, 17, 17);
    lamp('#a9dcff', 46, 18, U + 6, 19, 24); lamp('#a9dcff', 46, 30, U + 6, 19, 24);
    const beam = lamp('#b9c9ff', 0, 0, 4.5, S.z + 4, 24);
    let dim = 1; // the house lights go down while something plays, and the screen lights the room instead
    return { scene, glow, mats, mix, paint, screen: null,
      tick(dt, dark, time) { dim += ((dark ? .1 : 1) - dim) * (1 - Math.exp(-dt * 1.2)); house[0].intensity = 34 * dim; house[1].intensity = 26 * dim; beam.intensity = (1 - dim) * (24 + 5 * Math.sin(time * 1.7) + 3 * Math.sin(time * 4.3 + 1)); } };
  }
  return { make };
})();
