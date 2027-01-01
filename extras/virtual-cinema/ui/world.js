'use strict';
/* What the place looks like. All of it is made here from shapes and small painted textures, so there are no pictures or models to
   download, and it takes the colours of the skin that is on. */
const CinemaWorld = (() => {
  const T = THREE, R = CinemaRules, N = CinemaSurface;
  const mix = (a, b, t) => '#' + new T.Color(a).lerp(new T.Color(b), t).getHexString();
  function paint(w, h, draw, metres) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); draw(g, w, h);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; if (metres) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(1 / metres, 1 / metres); } return t;
  }
  const grain = (g, w, h, n, dark, light) => { for (let i = 0; i < n; i++) { g.fillStyle = Math.random() < .5 ? dark : light; g.fillRect(Math.random() * w, Math.random() * h, 1.5, 1.5); } };

  /* A round cup that is open at the top: outside, rim, inside and bottom. r1 is the radius at the top, r0 at the bottom. */
  function cup(r1, r0, h, wall = .008, round = 32) {
    const inside = new T.CylinderGeometry(r1 - wall, r0 - wall, h - wall, round, 1, true).translate(0, wall / 2, 0), i = inside.index.array, n = inside.attributes.normal.array; for (let k = 0; k < i.length; k += 3) [i[k], i[k + 1]] = [i[k + 1], i[k]]; for (let k = 0; k < n.length; k++) n[k] *= -1;
    return T.mergeGeometries([new T.CylinderGeometry(r1, r0, h, round, 1, true), inside, new T.CylinderGeometry(r0 - wall, r0, wall, round).translate(0, -h / 2 + wall / 2, 0), new T.TorusGeometry(r1 - wall / 2, wall * .75, 8, round).rotateX(Math.PI / 2).translate(0, h / 2, 0)]);
  }
  /* Sideways it only goes away from the screen, so that it never hangs over the film. */
  /* Cloth that hangs moves a little all the time, and more where somebody brushes past: gust is for the left and the right of the screen. */
  const air = { uT: { value: 0 }, uGust: { value: new T.Vector2() }, uShut: { value: 0 } };
  function hanging(mat) {
    mat.onBeforeCompile = s => { Object.assign(s.uniforms, air);
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
        uniform float uT;uniform vec2 uGust;uniform float uShut;
        float wide(){return mix(1.,4.82,uShut);}
        float low(vec3 p){float l=clamp((9.-p.y)/8.7,0.,1.);return l*sqrt(l);}
        float gust(vec3 p){return p.x<0.?uGust.x:uGust.y;}
        float sway(vec3 p){return low(p)*(sin(p.x*2.2+uT*.8+p.y*.35)*.1+sin(p.x*5.1-uT*1.35+p.y*.8)*.035)*(1.+gust(p)*1.3);}`)
        .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal=normalize(objectNormal-vec3((sway(position+vec3(.05,0.,0.))-sway(position-vec3(.05,0.,0.)))*10.,0.,0.));objectNormal=normalize(objectNormal*vec3(1./wide(),1.,1.));')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat inner=clamp((9.-abs(position.x))/1.88,0.,1.);transformed.x=sign(position.x)*(9.-(9.-abs(position.x))*wide());transformed.z+=sway(position)+inner*uShut*.26;transformed.x+=sign(position.x)*low(position)*(1.+sin(uT*.7+position.y*.55))*.09*(1.+gust(position)*.8)*(1.-uShut);'); };
    mat.customProgramCacheKey = () => 'hanging'; return mat;
  }
  /* The same for the walls of cloth, where the folds are only painted: they drift from side to side, more towards the floor. */
  function drifting(mat) {
    mat.onBeforeCompile = s => { s.uniforms.uT = air.uT; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;').replace('#include <uv_vertex>', `#include <uv_vertex>
        {float a=position.x+position.z,k=(sin(a*.9+uT*.55+position.y*.5)*.06+sin(a*2.3-uT*.9+position.y*.9)*.02)*clamp((10.-position.y)/6.,0.,1.);vMapUv.x+=k;vNormalMapUv.x+=k;vRoughnessMapUv.x+=k;vAoMapUv.x+=k;}`); };
    mat.customProgramCacheKey = () => 'drifting'; return mat;
  }

  function looks(c) {
    const std = (o, rough = .9) => new T.MeshStandardMaterial({ roughness: rough, metalness: 0, ...o });
    const pile = mix(mix(c.velvet, '#000000', .45), '#2b2b2e', .55), thread = mix(c.mist, '#4a4744', .6);
    const carpet = paint(256, 256, (g, w, h) => { // fans, as in an old picture palace, in quiet colours so that they do not draw the eye from the screen
      g.fillStyle = pile; g.fillRect(0, 0, w, h);
      for (let y = 0; y <= 4; y++) for (let x = -1; x <= 4; x++) { const X = x * 64 + (y % 2) * 32 + 32, Y = y * 64; for (const [r, k] of [[31, mix(pile, thread, .24)], [25, mix(pile, '#000000', .22)], [17, mix(pile, thread, .32)], [10, mix(pile, '#000000', .2)], [4, mix(pile, thread, .5)]]) { g.fillStyle = k; g.beginPath(); g.arc(X, Y, r, Math.PI, 0); g.fill(); } }
      grain(g, w, h, 5000, '#0002', '#fff1'); }, 1.6);
    const drape = paint(256, 256, (g, w, h) => { for (let x = 0; x < w; x++) { const f = .5 + .5 * Math.sin(x / w * Math.PI * 16), s = .5 + .5 * Math.sin(x / w * Math.PI * 6 + 1); g.fillStyle = mix(mix(c.velvet, '#000000', .72), c.velvet, f * .6 + s * .2); g.fillRect(x, 0, 1, h); } }, 3.2);
    const marble = paint(512, 512, (g, w, h) => { for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { g.fillStyle = (x + y) % 2 ? mix(c.night, '#000000', .15) : mix(mix(c.paper, c.mist, .6), '#000000', .3); g.fillRect(x * 128, y * 128, 128, 128); g.strokeStyle = (x + y) % 2 ? '#ffffff14' : '#00000018'; for (let n = 0; n < 5; n++) { g.beginPath(); let a = x * 128 + Math.random() * 128, b = y * 128; g.save(); g.rect(x * 128, y * 128, 128, 128); g.clip(); g.beginPath(); g.moveTo(a, b); while (b < y * 128 + 128) g.lineTo(a += (Math.random() - .5) * 26, b += 14); g.stroke(); g.restore(); } } g.strokeStyle = '#0006'; for (let i = 0; i <= 4; i++) { g.strokeRect(i * 128, -2, .5, 520); g.strokeRect(-2, i * 128, 520, .5); } }, 4);
    const panel = paint(256, 512, (g, w, h) => { const base = mix(c.wall, c.velvet, .35); g.fillStyle = base; g.fillRect(0, 0, w, h); g.fillStyle = mix(base, '#000000', .35); g.fillRect(0, h * .76, w, h * .24); // wood below, paper above
      for (let i = -1; i < 4; i++) { const x = i * 64 + 32; g.fillStyle = mix(base, c.bulb, .16); // from one before the edge, so that the half that is cut off on the right comes back on the left
        g.beginPath(); g.ellipse(x, 90, 15, 30, 0, 0, 7); g.ellipse(x + 32, 250, 15, 30, 0, 0, 7); g.fill(); g.fillStyle = mix(base, c.bulb, .34); g.beginPath(); g.ellipse(x, 90, 5, 12, 0, 0, 7); g.ellipse(x + 32, 250, 5, 12, 0, 0, 7); g.fill(); }
      g.fillStyle = c.bulb; g.globalAlpha = .7; g.fillRect(0, h * .755, w, 4); g.globalAlpha = 1; g.strokeStyle = '#0007'; g.lineWidth = 3; g.strokeRect(14, h * .8, w - 28, h * .15); }, 0); panel.wrapS = panel.wrapT = T.RepeatWrapping; panel.repeat.set(1 / 2.4, 1 / 4.8); panel.offset.y = -R.UP / 4.8;
    const brick = paint(256, 256, (g, w, h) => { g.fillStyle = mix(c.night, '#000000', .4); g.fillRect(0, 0, w, h); for (let y = 0; y < 8; y++) for (let x = -1; x < 4; x++) { g.fillStyle = mix(mix('#4d3a38', c.velvet, .4), '#000000', Math.random() * .3); g.fillRect(x * 64 + (y % 2) * 32 + 2, y * 32 + 2, 60, 28); } grain(g, w, h, 6000, '#0003', '#fff1'); }, 2);
    const court = paint(256, 256, (g, w, h) => { g.fillStyle = mix('#3c4148', c.night, .45); g.fillRect(0, 0, w, h); grain(g, w, h, 9000, '#0003', '#fff1'); g.strokeStyle = '#0005'; g.lineWidth = 2; g.strokeRect(0, 0, w, h); }, 3);
    const crate = paint(256, 256, (g, w, h) => { g.fillStyle = '#9b7145'; g.fillRect(0, 0, w, h); for (let i = 0; i < 6; i++) { g.fillStyle = i % 2 ? '#8a6239' : '#a87c4d'; g.fillRect(0, i * 43, w, 41); } grain(g, w, h, 4000, '#0002', '#fff1'); g.strokeStyle = '#6d4c2b'; g.lineWidth = 26; g.strokeRect(13, 13, w - 26, h - 26); g.beginPath(); g.moveTo(20, 20); g.lineTo(w - 20, h - 20); g.stroke(); g.strokeStyle = '#0004'; g.lineWidth = 2; g.strokeRect(26, 26, w - 52, h - 52); }, 0);
    /* Every surface from noise: see surface.js. Smooth ones get a coat of varnish on top. */
    const pic = t => t.image, fine = N.noise(256, 256, 16, 4), broad = N.noise(256, 256, 3, 6), at = (n, x, y) => n[(y & 255) * 256 + (x & 255)];
    const made = (map, high, o) => { const c = pic(map); return N.maps(c.width, c.height, high, { ...o, like: map }); }, bare = (high, o) => N.maps(256, 256, high, o);
    const glossy = (o, coat = 1, dull = .12) => new T.MeshPhysicalMaterial({ metalness: 0, clearcoat: coat, clearcoatRoughness: dull, ...o });
    const H = N.height, woodN = N.noise(256, 256, 3, 5, 1, 14), brushed = N.noise(256, 256, 4, 4, 1, 24);
    N.wear(pic(marble), N.noise(512, 512, 5, 5), .1); N.wear(pic(brick), broad, .3); N.wear(pic(court), broad, .28); N.wear(pic(crate), woodN, .3); N.wear(pic(carpet), broad, .16);
    const cl = N.light(pic(carpet)), pl = N.light(pic(panel)), edge = (v, size, w) => Math.min(1, Math.min(v % size, size - v % size) / w);
    const S = {
      carpet: made(carpet, H(256, 256, (x, y, i) => cl[i] * .9 + fine[i] * .55), { deep: .016, wide: 1.6, rough: h => 1 - h * .12, hollow: 1.5 }),
      drape: made(drape, H(256, 256, (x, y) => .5 + .34 * Math.sin(x / 256 * Math.PI * 16) + .12 * Math.sin(x / 256 * Math.PI * 6 + 1) + at(fine, x, y) * .05), { deep: .17, wide: 3.2, rough: h => .97 - h * .16, hollow: 1.2 }),
      marble: made(marble, H(512, 512, (x, y) => Math.min(edge(x, 128, 2), edge(y, 128, 2)) + at(broad, x >> 1, y >> 1) * .025), { deep: .003, wide: 4, rough: (h, x, y) => h < .8 ? .8 : .1 + .2 * at(broad, x >> 1, y >> 1), hollow: 1 }),
      panel: made(panel, H(256, 512, (x, y, i) => pl[i] * 1.6 + at(y > 389 ? woodN : fine, x, y) * .2), { deep: .012, wide: 2.4, rough: (h, x, y) => y > 389 ? .28 + .25 * at(woodN, x, y) : .72 - pl[y * 256 + x] * .4 }),
      brick: made(brick, H(256, 256, (x, y) => { const row = y >> 5, X = (x + (row % 2) * 32 + 64) % 64; return Math.min(edge(X, 64, 4), edge(y, 32, 4)) * .8 + at(fine, x, y) * .3 + at(broad, x, y) * .2; }), { deep: .022, wide: 2, rough: h => 1 - h * .28, hollow: 1.6 }),
      court: made(court, H(256, 256, (x, y, i) => Math.min(edge(x, 256, 3), edge(y, 256, 3)) * .5 + fine[i] * .35 + broad[i] * .2), { deep: .004, wide: 3, rough: (h, x, y, i) => .22 + .55 * broad[i] }),
      crate: made(crate, H(256, 256, (x, y, i) => edge(y, 43, 4) * .55 + woodN[i] * .4 + (Math.min(x, y, 255 - x, 255 - y) < 26 ? .5 : 0)), { deep: .016, wide: 1.4, rough: h => .95 - h * .3 }),
      plaster: bare(H(256, 256, (x, y, i) => broad[i] * .6 + fine[i] * .4), { deep: .006, wide: 2.2, rough: () => .93 }), wood: bare(woodN, { deep: .0016, wide: 1.1, rough: h => .3 + h * .3 }),
      cloth: bare(H(256, 256, (x, y, i) => .5 + .2 * Math.sin(x * Math.PI / 4) * Math.sin(y * Math.PI / 4) + fine[i] * .5), { deep: .0035, wide: .5, rough: h => 1 - h * .14, hollow: .8 }), metal: bare(brushed, { deep: .00012, wide: .6, rough: h => .28 + h * .12, hollow: 0 }), deck: bare(H(256, 256, (x, y, i) => (((x >> 4) + (y >> 4)) % 2 ? edge(x + y, 16, 4) : edge(x - y + 256, 16, 4)) * .6 + fine[i] * .3), { deep: .004, wide: .8, rough: h => .34 + .3 * h }),
    };
    for (const k of ['normalMap', 'roughnessMap']) S.cloth[k].repeat.set(2, 2); S.cloth.normalScale = new T.Vector2(.5, .5);
    const of = (surface, o) => new T.MeshStandardMaterial({ metalness: 0, ...S[surface], ...o }), coated = (surface, o, coat, dull) => glossy({ ...S[surface], ...o }, coat, dull);
    const all = { carpet: of('carpet', { map: carpet }), drape: drifting(of('drape', { map: drape })), marble: CinemaPicture.shiny(coated('marble', { map: marble }, .8, .06), 1), panel: of('panel', { map: panel }), brick: of('brick', { map: brick }), court: CinemaPicture.shiny(of('court', { map: court }), .75), crate: of('crate', { map: crate }),
      black: of('plaster', { color: mix(c.night, '#000000', .7) }), plaster: of('plaster', { color: mix(c.wall, c.paper, .12) }), stage: coated('wood', { color: mix('#2a1a12', c.night, .4) }, .7, .2), counter: coated('wood', { color: mix(c.velvet, '#000000', .15) }), shelf: coated('wood', { color: mix('#3a2417', c.night, .3) }, .5, .25),
      sofa: of('cloth', { color: mix(c.velvet, c.bulb, .18) }), table: coated('wood', { color: '#2b1d14' }), arcade: coated('plaster', { color: '#15151c' }, 1, .08), deck: of('deck', { color: mix('#5c6168', c.night, .4), metalness: .55 }), barrier: coated('plaster', { color: c.bulb }, .8, .15), gold: of('metal', { color: c.bulb, metalness: .9 }), seat: of('cloth', { color: mix(c.velvet, '#b0182c', .35) }), curtain: hanging(of('cloth', { color: mix(c.velvet, '#b0182c', .35), side: T.DoubleSide })), dark: coated('metal', { color: '#121216', roughness: 1.6 }, .4, .3), lampGold: of('metal', { color: c.bulb, metalness: .9 }), mesh: of('cloth', { color: '#1b1c20' }), steel: of('metal', { color: '#b9bec4', metalness: .85 }), paper: new T.MeshStandardMaterial({ color: '#f3ede2', roughness: .8 }), leather: coated('plaster', { color: mix('#7a2b2a', c.velvet, .2) }, .35, .45) };
    all.lampGold.userData.light = true;
    for (const m of Object.values(all)) { m.vertexColors = true; m.shadowSide = T.DoubleSide; } return all;
  }

  /* How much of the room a spot can see, from short looks in all directions. It is worked out once for every corner of the finer mesh. */
  const LOOKS = Array.from({ length: 14 }, (_, i) => { const u = (i + .5) / 14, a = i * 2.39996, r = Math.sqrt(u); return [Math.cos(a) * r, Math.sin(a) * r, Math.sqrt(1 - u)]; }), REACH = 1.5;
  function open(x, y, z, n, near) {
    let dark = 0; const [a, b, c] = n, s = a ? [0, 1, 0] : [1, 0, 0], t = [b * s[2] - c * s[1], c * s[0] - a * s[2], a * s[1] - b * s[0]]; x += a * .03; y += b * .03; z += c * .03;
    for (const [u, v, w] of LOOKS) {
      const dx = s[0] * u + t[0] * v + a * w, dy = s[1] * u + t[1] * v + b * w, dz = s[2] * u + t[2] * v + c * w; let first = REACH;
      for (const q of near) { let t0 = 0, t1 = first; const X = 1 / (dx || 1e-9), Y = 1 / (dy || 1e-9), Z = 1 / (dz || 1e-9); let p = (q.x0 - x) * X, r = (q.x1 - x) * X; t0 = Math.max(t0, Math.min(p, r)); t1 = Math.min(t1, Math.max(p, r)); p = (q.y0 - y) * Y; r = (q.y1 - y) * Y; t0 = Math.max(t0, Math.min(p, r)); t1 = Math.min(t1, Math.max(p, r)); p = (q.z0 - z) * Z; r = (q.z1 - z) * Z; t0 = Math.max(t0, Math.min(p, r)); t1 = Math.min(t1, Math.max(p, r)); if (t0 < t1) first = t0; }
      dark += 1 - first / REACH;
    }
    return Math.max(.3, 1 - dark / LOOKS.length * 1.15);
  }

  /* Boxes of one look become one finely divided mesh, with the texture in metres so that it runs on across them. */
  const CASTS = new Set(['crate', 'barrier', 'deck', 'counter', 'sofa', 'table', 'arcade', 'shelf', 'stage']), CELL = .36;
  function build(solids, mats, scene) {
    const by = {}, floors = [];
    for (const s of solids) { if (s.look === 'none') continue; (by[s.look] ||= []).push(s); }
    for (const [look, all] of Object.entries(by)) {
      const pos = [], nor = [], uv = [], col = [], idx = [], fit = look === 'crate';
      const face = (p, n, u, own) => { // p: four corners, counted round
        const E = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), I = Math.max(1, Math.ceil(E(p[0], p[1]) / CELL)), J = Math.max(1, Math.ceil(E(p[0], p[3]) / CELL)), lo = [0, 1, 2].map(k => Math.min(p[0][k], p[2][k]) - REACH), hi = [0, 1, 2].map(k => Math.max(p[0][k], p[2][k]) + REACH);
        const near = solids.filter(q => q !== own && q.door == null && q.x0 < hi[0] && q.x1 > lo[0] && q.y0 < hi[1] && q.y1 > lo[1] && q.z0 < hi[2] && q.z1 > lo[2] && (n[0] * (n[0] > 0 ? q.x1 - p[0][0] : q.x0 - p[0][0]) + n[1] * (n[1] > 0 ? q.y1 - p[0][1] : q.y0 - p[0][1]) + n[2] * (n[2] > 0 ? q.z1 - p[0][2] : q.z0 - p[0][2])) > .02), b = pos.length / 3;
        for (let j = 0; j <= J; j++) for (let i = 0; i <= I; i++) { const s = i / I, t = j / J, v = [0, 1, 2].map(k => p[0][k] + (p[1][k] - p[0][k]) * s + (p[3][k] - p[0][k]) * t), a = near.length ? open(v[0], v[1], v[2], n, near) : 1; pos.push(...v); nor.push(...n); uv.push(u[0][0] + (u[1][0] - u[0][0]) * s + (u[3][0] - u[0][0]) * t, u[0][1] + (u[1][1] - u[0][1]) * s + (u[3][1] - u[0][1]) * t); col.push(a, a, a); }
        for (let j = 0; j < J; j++) for (let i = 0; i < I; i++) { const q = b + j * (I + 1) + i; idx.push(q, q + 1, q + I + 2, q, q + I + 2, q + I + 1); }
      };
      for (const s of all) {
        const { x0, x1, y0, y1, z0, z1 } = s, q = fit ? [[0, 0], [1, 0], [1, 1], [0, 1]] : null;
        face([[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], [0, 1, 0], q || [[x0, -z1], [x1, -z1], [x1, -z0], [x0, -z0]], s);
        if (y0 > 0) face([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], [0, -1, 0], q || [[x0, z0], [x1, z0], [x1, z1], [x0, z1]], s);
        face([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [0, 0, 1], q || [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], s);
        face([[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], [0, 0, -1], q || [[-x1, y0], [-x0, y0], [-x0, y1], [-x1, y1]], s);
        face([[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], [1, 0, 0], q || [[-z1, y0], [-z0, y0], [-z0, y1], [-z1, y1]], s);
        face([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], [-1, 0, 0], q || [[z0, y0], [z1, y0], [z1, y1], [z0, y1]], s);
      }
      const g = new T.BufferGeometry(); for (const [k, a, n] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['color', col, 3]]) g.setAttribute(k, new T.BufferAttribute(new Float32Array(a), n)); g.setIndex(idx);
      const m = new T.Mesh(g, mats[look]); m.matrixAutoUpdate = false; m.receiveShadow = true; m.castShadow = CASTS.has(look); scene.add(m); if (look === 'marble' || look === 'court') floors.push(m);
    }
    return floors;
  }
  /* For parts that are not boxes of the room: a little darker towards the bottom, or even. */
  const tint = (g, low, high) => { if (g.attributes.color) return g; const p = g.attributes.position, a = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) a.fill(low == null ? 1 : .42 + .58 * Math.min(1, Math.max(0, (p.getY(i) - low) / (high - low))), i * 3, i * 3 + 3); g.setAttribute('color', new T.BufferAttribute(a, 3)); return g; };

  /* Small parts that are only there to be seen, joined by what they are made of. */
  function pieces(scene) {
    const by = new Map();
    return { put(mat, geo, x, y, z, rx = 0, ry = 0, rz = 0) { tint(geo).rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z); if (!geo.index) { const n = geo.attributes.position.count; geo.setIndex([...Array(n).keys()]); } (by.get(mat) || by.set(mat, []).get(mat)).push(geo); },
      done() { for (const [mat, all] of by) { const m = new T.Mesh(T.mergeGeometries(all), mat); m.matrixAutoUpdate = false; if (!mat.isMeshBasicMaterial) { m.receiveShadow = true; m.castShadow = !mat.userData.light; } scene.add(m); } } }; // a lamp throws no shadow of itself
  }

  const glowPaint = () => paint(128, 128, g => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, '#ffff'); r.addColorStop(.25, '#fff7'); r.addColorStop(1, '#fff0'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });

  function make(c, words) {
    const scene = new T.Scene(), mats = looks(c), U = R.UP; scene.background = new T.Color(mix(c.night, '#000000', .8));
    const floors = build(R.solids, mats, scene);
    const P = pieces(scene), B = (x, y, z) => new T.BoxGeometry(x, y, z), lit = (color, k = 1) => new T.MeshBasicMaterial({ color: new T.Color(color).multiplyScalar(k) });
    const lampy = () => lit(mix('#ffd9a0', c.bulb, .35), 3.6), cold = () => lit(mix('#7ad7ff', c.bulb, .15), 2.8), warm = lampy(), warmLobby = lampy(), coolArena = cold(), halos = { lobby: [] }, accent = lit(c.bulb, 2), cool = cold(), glow = glowPaint();
    const halo = (x, y, z, size, color, k = .35) => { const s = new T.Sprite(new T.SpriteMaterial({ map: glow, color, transparent: true, opacity: k * .45, blending: T.AdditiveBlending, depthWrite: false })); s.position.set(x, y, z); s.scale.setScalar(size); scene.add(s); return s; };

    /* ---- seats: one of each part, many times ---- */
    const parts = [[new T.RoundedBoxGeometry(.86, .2, .56, 5, .07), mats.seat, 0, .46, .02], [new T.RoundedBoxGeometry(.86, .78, .17, 5, .07), mats.seat, 0, .78, .33], [new T.RoundedBoxGeometry(.13, .1, .5, 2, .04), mats.dark, -.55, .66, .09, 1], [B(.08, .6, .4), mats.dark, -.55, .32, .08, 1], [cup(.082, .082, .1, .022, 32), mats.dark, -.55, .66, -.235, 1], [new T.RoundedBoxGeometry(.12, .08, .22, 2, .03), mats.dark, -.55, .585, -.2, 1], [new T.TorusGeometry(.0635, .0045, 8, 32).rotateX(Math.PI / 2), mats.gold, -.55, .724, -.235, 1]];
    const ends = R.seats.filter((s, i) => i % 12 === 11).map(s => ({ ...s, x: s.x + 1.1 })); // the last seat of a row has an arm on its other side too
    for (const [g, m, x, y, z, arm] of parts) { tint(g.translate(x, y, z), .05, .95); const all = arm ? [...R.seats, ...ends] : R.seats, it = new T.InstancedMesh(g, m, all.length), M = new T.Matrix4(); all.forEach((s, i) => it.setMatrixAt(i, M.makeTranslation(s.x, s.y, s.z))); it.castShadow = it.receiveShadow = true; scene.add(it); }

    /* ---- the auditorium ---- */
    const wash = new T.MeshBasicMaterial({ map: paint(128, 160, g => { const p = g.createImageData(128, 160); for (let y = 0, i = 0; y < 160; y++) for (let x = 0; x < 128; x++, i += 4) { const u = (x - 63.5) / 64, v = (118 - y) / 118, w = .22 + Math.max(0, v) * .6, a = Math.exp(-(u * u) / (w * w)) * (v > 0 ? Math.exp(-v * 2.6) : Math.exp(-v * v * 60)), e = Math.max(0, 1 - u * u) * Math.min(1, y / 40) * Math.min(1, (159 - y) / 12); p.data.fill(255, i, i + 3); p.data[i + 3] = 255 * a * e; } g.putImageData(p, 0, 0); }), color: new T.Color(mix('#ffb765', c.bulb, .3)).multiplyScalar(.5), transparent: true, blending: T.AdditiveBlending, depthWrite: false }); // what each lamp throws on the wall behind it
    const S = R.SCREEN;
    for (const [w, h, x, y] of [[S.w + .7, .3, 0, S.y + S.h / 2 + .2], [S.w + .7, .3, 0, S.y - S.h / 2 - .2], [.3, S.h + .7, -S.w / 2 - .2, S.y], [.3, S.h + .7, S.w / 2 + .2, S.y]]) P.put(mats.dark, B(w, h, .22), x, y, S.z + .02);
    for (const side of [-1, 1]) { // the curtains, as they hang drawn back: cloth with deep folds. To shut, hanging() spreads each from its outer edge to the middle
      const w = 9 - S.w / 2 - .12, g = new T.PlaneGeometry(w, 8.7, 240, 24), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const u = p.getX(i) / w + .5, v = .5 - p.getY(i) / 8.7, a = u * 6.283 * 14 + Math.sin(v * 2.2 + u * 9) * .5; p.setZ(i, Math.sin(a) * (.09 + .07 * v) + Math.sin(a * 2.3 + 1) * .025); p.setX(i, p.getX(i) + Math.cos(a) * .012); } { const k = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) k.fill(.25 + .75 * Math.min(1, Math.max(0, p.getZ(i) / .3 + .5)), i * 3, i * 3 + 3); g.setAttribute('color', new T.BufferAttribute(k, 3)); } g.computeVertexNormals(); P.put(mats.curtain, g, side * (S.w / 2 + .12 + w / 2), 4.65, S.z + .36); }
    P.put(mats.seat, B(18, 1, .5), 0, 9.5, S.z + .35); for (let i = 0; i < 30; i++) P.put(mats.gold, new T.SphereGeometry(.09, 20, 14), -8.7 + i * .6, 8.98, S.z + .62);
    for (const side of [-1, 1]) for (let i = 0; i < 5; i++) { const z = -9 + i * 4.1, y = 3.3 + Math.max(0, i - 1) * .75; P.put(mats.lampGold, cup(.19, .07, .46, .012, 40), side * 8.8, y, z); P.put(mats.lampGold, new T.CylinderGeometry(.085, .085, .03, 32), side * 8.8, y - .235, z); P.put(mats.lampGold, new T.SphereGeometry(.05, 20, 14), side * 8.8, y - .285, z); P.put(mats.lampGold, B(.14, .09, .09), side * 8.94, y - .1, z); P.put(warm, new T.SphereGeometry(.1, 24, 16), side * 8.8, y + .2, z); const g = new T.Mesh(new T.PlaneGeometry(3, 3.4), wash); g.position.set(side * 8.985, y + .75, z); g.rotation.y = -side * Math.PI / 2; scene.add(g); }
    for (let r = 1; r < 7; r++) for (const side of [-1, 1]) { P.put(accent, B(1.7, .03, .03), side * 7.95, .45 * r - .03, -4 + 1.6 * r - .01); P.put(mats.carpet, B(2, .225, .5), side * 7.98, .45 * r - .3375, -4 + 1.6 * r - .25); } // lights along the steps, and steps between the rows
    for (let x = -4; x <= 4; x += 2) for (let z = -8; z <= 8; z += 4) P.put(warm, new T.CylinderGeometry(.1, .1, .04, 12), x * 1.7, 9.99, z);
    /* loudspeakers: a row along each wall, two at the back, and a tall one on each side of the screen */
    const cone = (x, y, z, r, ry, rx = 0) => { for (const [g, m, out] of [[new T.TorusGeometry(r, r * .09, 10, 36), mats.steel, .004], [cup(r * .95, r * .3, r * .4, r * .04, 36).rotateX(Math.PI / 2), mats.mesh, -r * .18], [new T.SphereGeometry(r * .3, 20, 12), mats.dark, -r * .26]]) P.put(m, g.translate(0, 0, out).rotateX(rx), x, y, z, 0, ry); };
    const speaker = (x, y, z, ry) => { const a = .3, g = new T.RoundedBoxGeometry(.5, .78, .36, 3, .03).rotateX(a); P.put(mats.dark, g, x, y, z, 0, ry); const s = Math.sin(ry), c2 = Math.cos(ry), at = (up, out) => [x + s * out, y + up, z + c2 * out]; for (const [h, r] of [[-.13, .17], [.2, .09]]) { const out = .182 * Math.cos(a) + h * Math.sin(a), up = h * Math.cos(a) - .182 * Math.sin(a); cone(...at(up, out), r, ry, a); } P.put(mats.dark, B(.1, .1, .3), x - s * .2, y + .1, z - c2 * .2, 0, ry); };
    for (const side of [-1, 1]) { for (let i = 0; i < 5; i++) speaker(side * 8.66, 5.35 + Math.max(0, i - 1) * .7, -6.95 + i * 3.6, -side * Math.PI / 2); speaker(side * 3.4, 7.6, 9.68, Math.PI);
      P.put(mats.dark, new T.RoundedBoxGeometry(.88, 1.98, .62, 3, .03), side * 8.05, 1, -12.62); cone(side * 8.05, .5, -12.305, .33, 0); cone(side * 8.05, 1.22, -12.305, .25, 0); cone(side * 8.05, 1.7, -12.305, .1, 0); }
    P.put(mats.dark, B(1, .7, .6), 0, 8.2, 9.7); P.put(cool, new T.CylinderGeometry(.12, .12, .1, 14), 0, 8.15, 9.35, Math.PI / 2);

    /* ---- signs ---- */
    const sign = (text, w, h, x, y, z, ry, o = {}) => { const k = 120, t = paint(w * k, h * k, (g, W, H) => { if (o.back) { g.fillStyle = o.back; g.fillRect(0, 0, W, H); } g.textAlign = 'center'; g.textBaseline = 'middle'; let f = H * (o.size || .6); do g.font = `${o.weight || 700} ${f}px ${o.font || 'Georgia,serif'}`; while (g.measureText(text).width > W * .9 && (f *= .94)); g.shadowColor = o.color || c.bulb; g.shadowBlur = H * .16; g.fillStyle = o.color || c.bulb; g.fillText(text, W / 2, H * .53); g.shadowBlur = H * .05; g.fillStyle = mix(o.color || c.bulb, '#ffffff', .55); g.fillText(text, W / 2, H * .53); });
      const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map: t, color: new T.Color(2.1, 2.1, 2.1), transparent: !o.back, depthWrite: !!o.back })); m.position.set(x, y, z); m.rotation.y = ry; scene.add(m); return m; };
    for (const x of [-7.3, 7.3]) { sign(words.screen, 1.9, .42, x, U + 3.1, 10.43, 0, { back: '#0b0b10' }); sign(words.lobby, 1.5, .34, x, U + 3, 9.97, Math.PI, { back: '#0b0b10' }); }
    sign('FOYER', 7, 1.5, 0, U + 3.35, 24.95, Math.PI, { size: .8 }); halo(0, U + 3.3, 24.5, 8, c.bulb, .16);
    sign(words.arena, 2.6, .5, 11.96, U + 3.45, 17.5, -Math.PI / 2, { back: '#0b0b10', color: '#ff6a5e', font: 'system-ui,sans-serif' }); sign(words.lobby, 2, .45, 12.45, U + 3.4, 17.5, Math.PI / 2, { back: '#0b0b10' });

    /* ---- the lobby ---- */
    P.put(mats.gold, B(7.4, .06, 1.1), 0, U + 1.13, 21.45); for (const [x, z, d] of [[-3.15, 23.5, 3], [3.15, 22.31, .62], [3.15, 24.39, 1.22]]) P.put(mats.gold, B(1, .06, d), x, U + 1.13, z); // it runs on along both sides to the wall P.put(mats.gold, B(7.3, .05, .02), 0, U + .2, 20.99); P.put(mats.gold, B(7.3, .05, .02), 0, U + .95, 20.99);
    // the popcorn machine, and cups and boxes
    P.put(mats.seat, B(.9, .5, .7), -2.2, U + 1.41, 21.5); P.put(mats.seat, B(.95, .16, .75), -2.2, U + 2.5, 21.5); for (const [x, z] of [[-.42, -.32], [.42, -.32], [-.42, .32], [.42, .32]]) P.put(mats.gold, B(.04, .84, .04), -2.2 + x, U + 2.05, 21.5 + z);
    const corn = CinemaPopcorn.heap(.8, .6, .27), kettle = CinemaPopcorn.kettle(.8, .6, .27, .76, mats.steel); for (const q of [corn, kettle]) { q.position.set(-2.2, U + 1.66, 21.5); scene.add(q); } halo(-2.2, U + 2, 21.3, 1.8, '#ffcf7a', .35);
    const white = new T.MeshStandardMaterial({ color: '#f3ede2', roughness: .7 }); for (let i = 0; i < 6; i++) { P.put(i % 2 ? white : mats.seat, cup(.13, .09, .26, .006, 40), .1 + i * .31, U + 1.292, 21.3 + (i % 3) * .16); }
    behindCounter();
    /* the sofa: a frame on brass feet, three cushions to sit on and three to lean on, round arms, and two loose ones */
    { const soft = (w, h, d, r = .06) => new T.RoundedBoxGeometry(w, h, d, 5, Math.min(r, w / 2.1, h / 2.1, d / 2.1)), X = -10.98;
      P.put(mats.sofa, soft(1.45, .2, 3.2, .05), X, U + .2, 14.5); P.put(mats.sofa, soft(.22, .86, 3.2, .09), -11.62, U + .58, 14.5);
      for (let i = 0; i < 3; i++) { const z = 13.57 + i * .93; P.put(mats.sofa, soft(1.02, .19, .9, .07), -10.72, U + .39, z); const b = soft(.2, .5, .88, .09); b.rotateZ(.16); P.put(mats.sofa, b, -11.38, U + .72, z); for (const [y, q] of [[.66, -.2], [.66, .2], [.84, 0]]) P.put(mats.gold, new T.SphereGeometry(.018, 12, 8), -11.262 - (y - .72) * .16, U + y, z + q); P.put(mats.gold, new T.CylinderGeometry(.008, .008, .84, 8), -10.225, U + .39, z, Math.PI / 2); }
      for (const z of [12.92, 16.08]) { P.put(mats.sofa, soft(1.42, .42, .26, .06), X, U + .38, z); P.put(mats.sofa, new T.CapsuleGeometry(.14, 1.2, 8, 20), X, U + .58, z, 0, 0, Math.PI / 2); P.put(mats.gold, new T.TorusGeometry(.085, .01, 8, 28), -10.235, U + .58, z, 0, Math.PI / 2); }
      for (const x of [-11.55, -10.38]) for (const z of [13, 16]) P.put(mats.gold, new T.CylinderGeometry(.035, .022, .11, 16), x, U + .055, z);
      for (const [z, m, a] of [[13.35, mats.seat, .5], [15.68, mats.leather, -.4]]) { const g = new T.SphereGeometry(.22, 24, 16).scale(1, 1, .42); P.put(m, g, -11.12, U + .68, z, -.25, Math.PI / 2 + a); } }
    /* the stool: a buttoned round cushion on a wooden ring and four legs */
    P.put(mats.leather, new T.CylinderGeometry(.43, .44, .13, 48), -8.8, U + .345, 14.5); P.put(mats.leather, new T.SphereGeometry(.43, 48, 20, 0, 6.2832, 0, Math.PI / 2).scale(1, .14, 1), -8.8, U + .408, 14.5); P.put(mats.leather, new T.TorusGeometry(.43, .018, 10, 56), -8.8, U + .408, 14.5, Math.PI / 2);
    for (let i = 0; i < 9; i++) { const a = i * Math.PI / 4, r = i < 8 ? .25 : 0; P.put(mats.gold, new T.SphereGeometry(.018, 12, 8), -8.8 + Math.cos(a) * r, U + .408 + .06 * Math.sqrt(1 - (r / .43) ** 2), 14.5 + Math.sin(a) * r); } for (let i = 0; i < 36; i++) { const a = i * Math.PI / 18; P.put(mats.gold, new T.SphereGeometry(.009, 8, 6), -8.8 + Math.cos(a) * .442, U + .3, 14.5 + Math.sin(a) * .442); }
    P.put(mats.table, new T.CylinderGeometry(.41, .4, .06, 48), -8.8, U + .25, 14.5); for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + i * Math.PI / 2, x = Math.cos(a), z = Math.sin(a), g = new T.CylinderGeometry(.03, .018, .25, 16).rotateZ(x * .16).rotateX(-z * .16); P.put(mats.table, g, -8.8 + x * .33, U + .125, 14.5 + z * .33); P.put(mats.gold, new T.CylinderGeometry(.02, .02, .03, 14), -8.8 + x * .349, U + .015, 14.5 + z * .349); } P.put(mats.gold, new T.TorusGeometry(.3, .012, 8, 48), -8.8, U + .1, 14.5, Math.PI / 2);
    /* the machines: a picture to play on behind a dark frame, a lit name above it, a stick and buttons, and a coin door */
    const arcades = R.ARCADES.map((z0, i) => { const z = z0 + .45, tone = [c.bulb, '#63c7f0', '#ff5f8a'][i], glowy = lit(tone, 1.3), C = CinemaGames.SIZE;
      const view = document.createElement('canvas'); view.width = C.w; view.height = C.h; const map = new T.CanvasTexture(view); map.colorSpace = T.SRGBColorSpace; map.anisotropy = 4; const m = new T.Mesh(new T.PlaneGeometry(.64, .48), new T.MeshBasicMaterial({ map, color: new T.Color(1.25, 1.25, 1.25) })); m.position.set(-10.975, U + 1.4, z); m.rotation.y = Math.PI / 2; scene.add(m);
      const name = paint(512, 128, (g, w, h) => { const s = g.createLinearGradient(0, 0, w, 0); s.addColorStop(0, mix(tone, '#000000', .55)); s.addColorStop(.5, mix(tone, '#000000', .15)); s.addColorStop(1, mix(tone, '#000000', .55)); g.fillStyle = s; g.fillRect(0, 0, w, h); g.font = '700 76px Georgia,serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.fillText(words.games[i], w / 2, h / 2 + 5, w - 50); }), top = new T.Mesh(new T.PlaneGeometry(.84, .2), new T.MeshBasicMaterial({ map: name, color: new T.Color(1.5, 1.5, 1.5) })); top.position.set(-10.965, U + 1.78, z); top.rotation.y = Math.PI / 2; scene.add(top);
      for (const [h, d, y, q] of [[.07, .84, 1.675, 0], [.07, .84, 1.125, 0], [.5, .1, 1.4, -.37], [.5, .1, 1.4, .37]]) P.put(mats.dark, B(.05, h, d), -10.965, U + y, z + q);
      for (const q of [-.44, .44]) { P.put(mats.arcade, new T.RoundedBoxGeometry(.5, .62, .03, 2, .012), -10.86, U + .86, z + q); P.put(glowy, B(.012, 1.84, .018), -10.985, U + .94, z + q); }
      const top2 = new T.RoundedBoxGeometry(.42, .07, .86, 3, .02); top2.rotateZ(-.14); P.put(mats.dark, top2, -10.78, U + 1.03, z); // leans towards the player
      P.put(mats.steel, new T.CylinderGeometry(.045, .05, .012, 24), -10.74, U + 1.066, z + .22, 0, 0, -.14); P.put(mats.steel, new T.CylinderGeometry(.01, .01, .12, 12), -10.73, U + 1.12, z + .22); P.put(mats.seat, new T.SphereGeometry(.033, 20, 14), -10.73, U + 1.19, z + .22);
      for (const [x, q, k] of [[0, -.1, 0], [.03, -.2, 1], [0, -.3, 0]]) { P.put(mats.dark, new T.CylinderGeometry(.033, .036, .014, 24), -10.74 + x, U + 1.066 - x * .14, z + q, 0, 0, -.14); P.put(k ? glowy : mats.barrier, new T.CylinderGeometry(.023, .023, .026, 24), -10.74 + x, U + 1.074 - x * .14, z + q, 0, 0, -.14); }
      P.put(mats.steel, new T.RoundedBoxGeometry(.02, .34, .3, 2, .008), -10.99, U + .48, z); for (const q of [-.06, .06]) { P.put(mats.dark, B(.012, .09, .05), -10.975, U + .55, z + q); P.put(glowy, B(.006, .035, .008), -10.967, U + .56, z + q); } P.put(mats.dark, B(.012, .07, .12), -10.975, U + .39, z); P.put(mats.dark, B(.06, .08, .86), -10.98, U + .04, z);
      return { view, map, m, z }; });
    // filled buckets, to take away
    const buckets = [-1.45, -1.17, -.89, -.61].map((x, i) => { const b = CinemaPopcorn.bucket(); b.position.set(x, U + 1.27, 21.3 + (i % 2) * .22); b.rotation.y = i * 1.1; scene.add(b); return b; });
    // pictures of no film in particular
    const art = [['#16324f', '#f4b860', 0], ['#4a1942', '#ff8fa3', 1], ['#123c35', '#9be8c4', 2], ['#3d1f14', '#ffcf87', 3]];
    const posters = [[-4.7, 10.47, 0], [-2.35, 10.47, 0], [2.35, 10.47, 0], [4.7, 10.47, 0]];
    const frames = []; posters.forEach(([x, z, ry], i) => { const [a, b, k] = art[i], t = paint(300, 440, (g, w, h) => { const s = g.createLinearGradient(0, 0, 0, h); s.addColorStop(0, a); s.addColorStop(1, mix(a, b, .5)); g.fillStyle = s; g.fillRect(0, 0, w, h); g.fillStyle = b;
        if (k === 0) { g.beginPath(); g.arc(150, 170, 74, 0, 7); g.fill(); g.fillStyle = a; for (let y = 180; y < 260; y += 13) g.fillRect(60, y, 180, 3 + (y - 180) / 10); g.fillStyle = mix(a, '#000000', .5); g.beginPath(); g.moveTo(0, 440); g.lineTo(0, 330); g.lineTo(90, 250); g.lineTo(170, 330); g.lineTo(230, 280); g.lineTo(300, 340); g.lineTo(300, 440); g.fill(); }
        if (k === 1) { for (let n = 0; n < 9; n++) { g.globalAlpha = .15 + n * .09; g.beginPath(); g.ellipse(150, 200, 130 - n * 14, 150 - n * 17, n * .2, 0, 7); g.fill(); } g.globalAlpha = 1; }
        if (k === 2) { for (let n = 0; n < 60; n++) g.fillRect(Math.random() * w, Math.random() * 300, 2, 2); g.beginPath(); g.arc(210, 110, 42, 0, 7); g.fill(); g.fillStyle = mix(a, '#000000', .45); g.beginPath(); g.moveTo(120, 420); g.lineTo(140, 190); g.lineTo(150, 130); g.lineTo(160, 190); g.lineTo(180, 420); g.fill(); g.fillRect(0, 400, w, 40); }
        if (k === 3) { for (let n = 0; n < 7; n++) { g.fillStyle = n % 2 ? b : mix(b, a, .5); g.beginPath(); g.moveTo(150, 210); g.arc(150, 210, 150, n * .9, n * .9 + .45); g.fill(); } g.fillStyle = a; g.beginPath(); g.arc(150, 210, 46, 0, 7); g.fill(); }
        g.fillStyle = '#fff'; g.globalAlpha = .9; g.fillRect(60, 356, 180, 12); g.globalAlpha = .5; g.fillRect(90, 380, 120, 5); g.fillRect(80, 392, 140, 5); });
      const m = new T.Mesh(new T.PlaneGeometry(1.5, 2.2), new T.MeshStandardMaterial({ map: t, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: .45, roughness: .4 })); m.position.set(x, U + 2, z); m.rotation.y = ry; scene.add(m); frames.push({ m, own: t }); P.put(mats.gold, B(1.68, 2.38, .06), x, U + 2, 10.42); });
    for (const [x, z] of [[-6, 14], [6, 14], [-6, 20], [6, 20], [0, 16.5]]) { P.put(mats.lampGold, new T.TorusGeometry(.62, .035, 16, 64), x, U + 4.2, z, Math.PI / 2); P.put(warmLobby, new T.CylinderGeometry(.5, .5, .09, 48), x, U + 4.24, z); P.put(mats.lampGold, new T.CylinderGeometry(.54, .5, .05, 48), x, U + 4.31, z); P.put(mats.lampGold, new T.CylinderGeometry(.02, .02, .55), x, U + 4.52, z); halos.lobby.push(halo(x, U + 4.1, z, 3.4, '#ffc987', .28)); }
    /* the queue: the long rope ends at the corner of the counter, the short one leaves room to step out */
    for (const [x, z0, z1] of R.ROPES) { const n = Math.round((z1 - z0) / 1.22), by = (z1 - z0) / n;
      for (let i = 0; i <= n; i++) { const z = z0 + i * by, desk = z > 20.9; if (!desk) { P.put(mats.gold, new T.CylinderGeometry(.035, .035, 1, 24), x, U + .5, z); P.put(mats.gold, new T.CylinderGeometry(.17, .19, .05, 40), x, U + .03, z); P.put(mats.gold, new T.SphereGeometry(.06, 20, 14), x, U + 1.03, z); } else P.put(mats.gold, new T.TorusGeometry(.035, .012, 10, 24), x, U + .96, 20.97);
        if (i < n) { const g = new T.CylinderGeometry(.028, .028, 1, 12, 20, true), p = g.attributes.position; for (let k = 0; k < p.count; k++) { const t = p.getY(k) + .5, s2 = 4 * t * (1 - t); p.setXYZ(k, p.getX(k), .96 - .26 * s2 + p.getZ(k), t * by); } g.computeVertexNormals(); P.put(mats.seat, g, x, U, z); for (const t of [.03, by - .03]) P.put(mats.gold, new T.SphereGeometry(.036, 14, 10), x, U + .95, z + t); } } }

    /* ---- the arena ---- */
    for (let i = 0; i < 4; i++) { const z = 11 + i * 5.3; P.put(coolArena, B(20, .07, .12), 24, U + 6.6, z); } for (const [x, z, w, d] of [[24, 8.06, 23.4, .04], [24, 29.94, 23.4, .04]]) P.put(accent, B(w, .08, d), x, U + 3.2, z); P.put(accent, B(.04, .08, 21.8), 35.95, U + 3.2, 19);
    P.put(accent, B(6.04, .05, .05), 24, U + 1.48, 16.5); P.put(accent, B(6.04, .05, .05), 24, U + 1.48, 21.5);

    /* ---- frames around the doorways, and the doors: two leaves each, with a window and a brass bar ---- */
    const leaf = (w, h, steel) => { // its hinge is at x = 0 and it reaches to x = w
      const g = new T.Group(), by = new Map(), put = (m, W, H, D, x, y, z = 0) => { const b = tint(new T.RoundedBoxGeometry(W, H, D, 2, Math.min(W, H, D) * .2)).translate(x, y, z); (by.get(m) || by.set(m, []).get(m)).push(b); }, body = steel ? mats.deck : mats.counter, a = w * .36, b = w * .64, lo = h * .5, hi = h * .76, D = .07;
      put(body, a - .01, h - .03, D, a / 2 + .01, h / 2); put(body, w - b - .01, h - .03, D, (w + b) / 2 - .01, h / 2); put(body, b - a + .03, lo, D, w / 2, lo / 2 + .01); put(body, b - a + .03, h - hi - .02, D, w / 2, (h + hi) / 2 - .01); // what is left open in the middle is the window
      for (const z of [-1, 1]) { for (const [W, H, x, y] of [[.035, hi - lo + .07, a, (lo + hi) / 2], [.035, hi - lo + .07, b, (lo + hi) / 2], [b - a, .035, w / 2, lo], [b - a, .035, w / 2, hi]]) put(mats.gold, W, H, .02, x, y, z * .04); put(steel ? mats.barrier : mats.gold, w * .78, .24, .012, w / 2, .16, z * .04); put(mats.gold, .035, h * .2, .035, w - .11, h * .4, z * .085); for (const y of [.31, .49]) put(mats.gold, .03, .03, .06, w - .11, h * y, z * .06); }
      for (const [m, all] of by) { const e = new T.Mesh(T.mergeGeometries(all), m); e.castShadow = e.receiveShadow = true; g.add(e); } return g;
    };
    const half = (w, h) => { // a low one, for the way behind the counter
      const g = new T.Group(); for (const [m, W, H, D, x, y, z] of [[mats.counter, w - .02, h - .18, .06, w / 2, (h + .08) / 2, 0], [mats.gold, w - .02, .05, .1, w / 2, h - .03, 0], [mats.gold, w - .16, .02, .075, w / 2, h - .2, 0], [mats.gold, w - .16, .02, .075, w / 2, .22, 0], [mats.gold, .03, .14, .1, w - .09, h * .62, 0]]) { const e = new T.Mesh(tint(new T.RoundedBoxGeometry(W, H, D, 2, .008)).translate(x, y, z), m); e.castShadow = e.receiveShadow = true; g.add(e); } return g; };
    const doors = R.DOORS.map((d, n) => { const long = d.along === 'x', all = new T.Group(); all.position.set(d.x, U, d.z); if (!long) all.rotation.y = Math.PI / 2; scene.add(all);
      const two = [-1, 1].map(s => { const pivot = new T.Group(), l = d.gate ? half(d.w / 2 - .003, d.h) : leaf(d.w / 2 - .003, d.h, n === 2); pivot.position.x = s * d.w / 2; if (s > 0) l.scale.x = -1; pivot.add(l); all.add(pivot); return pivot; });
      if (!d.gate) for (const s of [-1, 1]) for (const q of [-1, 1]) { const at = (a, b) => long ? [d.x + a, d.z + b] : [d.x + b, d.z + a]; let [x, z] = at(s * (d.w / 2 + .05), q * .22); P.put(mats.gold, long ? B(.1, d.h + .1, .05) : B(.05, d.h + .1, .1), x, U + d.h / 2 + .05, z); if (s > 0) { [x, z] = at(0, q * .22); P.put(mats.gold, long ? B(d.w + .2, .1, .05) : B(.05, .1, d.w + .2), x, U + d.h + .05, z); } }
      return { two, open: 0, d }; });
    /* ---- the panels for the lights ---- */
    const panels = R.SWITCHES.map(s => { const c2 = document.createElement('canvas'); c2.width = 180; c2.height = 250; const map = new T.CanvasTexture(c2); map.colorSpace = T.SRGBColorSpace; map.anisotropy = 8; const m = new T.Mesh(new T.PlaneGeometry(R.PANEL.w, R.PANEL.h), new T.MeshBasicMaterial({ map, toneMapped: false })); m.position.set(s.x + Math.sin(s.turn) * .022, s.y, s.z + Math.cos(s.turn) * .022); m.rotation.y = s.turn; scene.add(m);
      P.put(mats.gold, new T.RoundedBoxGeometry(R.PANEL.w + .04, R.PANEL.h + .04, .03, 2, .012), s.x, s.y, s.z + 0, 0, s.turn); return { s, c: c2, map, key: '' }; });
    function drawPanel(p, v, auto, on) { // left the dimmer, right the switch. on: 'dim', 'switch' or null, whichever is looked at
      const key = [v.toFixed(2), auto, on].join(); if (key === p.key) return; p.key = key; const g = p.c.getContext('2d'); g.fillStyle = mix(c.night, '#000000', .35); g.fillRect(0, 0, 180, 250); g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = mix(c.night, '#000000', .7); g.beginPath(); g.roundRect(42, 26, 14, 198, 7); g.fill(); const y = 224 - 198 * v; g.fillStyle = c.bulb; g.globalAlpha = .35 + .65 * v; g.beginPath(); g.roundRect(42, y, 14, 224 - y, 7); g.fill(); g.globalAlpha = 1; for (let i = 0; i <= 4; i++) { g.fillStyle = c.mist; g.fillRect(66, 25 + i * 49.5, 10, 2); } g.fillStyle = on === 'dim' ? c.bulb : c.paper; g.beginPath(); g.roundRect(24, Math.min(212, Math.max(14, y - 12)), 50, 24, 8); g.fill();
      const lit2 = v > .1; g.fillStyle = mix(c.velvet, '#000000', .25); g.beginPath(); g.roundRect(100, 60, 60, 124, 12); g.fill(); g.fillStyle = on === 'switch' ? c.bulb : mix(c.paper, '#000000', .1); g.beginPath(); g.roundRect(106, lit2 ? 66 : 122, 48, 56, 9); g.fill(); g.fillStyle = c.night; if (lit2) g.fillRect(128, 80, 4, 28); else { g.lineWidth = 4; g.strokeStyle = c.night; g.beginPath(); g.arc(130, 150, 12, 0, 7); g.stroke(); }
      if (auto) { g.fillStyle = c.bulb; g.font = '700 26px "Segoe UI",system-ui,sans-serif'; g.fillText('A', 130, 214); } p.map.needsUpdate = true;
    }

    /* Behind the counter, along the wall: cold drinks, two drums of slush, hot snacks and boxes of sweets. On the counter a till with its ticket printer. */
    function behindCounter() {
      const top = U + .99, Z = 24.68, box = (w, h, d, r = .02) => new T.RoundedBoxGeometry(w, h, d, 3, r), TASTE = ['#c8282c', '#f08a24', '#3fa64b', '#5a3a1e']; P.put(mats.gold, B(5.4, .04, .7), 0, U + .97, 24.65);
      // drinks
      P.put(mats.steel, box(1.3, .56, .16), 1.55, top + .28, Z + .2); P.put(mats.steel, box(1.3, .22, .42), 1.55, top + .44, Z); P.put(mats.dark, box(1.3, .05, .44), 1.55, top + .025, Z - .02); for (let i = 0; i < 11; i++) P.put(mats.steel, B(1.2, .008, .012), 1.55, top + .054, Z - .2 + i * .034);
      TASTE.forEach((t, i) => { const x = 1.1 + i * .3; P.put(lit(t, 1.5), box(.22, .14, .012, .005), x, top + .45, Z - .213); P.put(white, new T.CircleGeometry(.035, 24), x, top + .46, Z - .2205, 0, Math.PI); P.put(mats.dark, new T.CylinderGeometry(.022, .014, .08, 16), x, top + .29, Z - .12); P.put(mats.dark, box(.05, .09, .012, .005), x, top + .27, Z - .165); });
      // slush
      for (const [x, tone] of [[.2, '#2f8fe8'], [.56, '#e8405c']]) { const ice = new T.MeshPhysicalMaterial({ color: tone, roughness: .35, emissive: tone, emissiveIntensity: .22, clearcoat: 1 }); P.put(mats.dark, box(.32, .05, .44), x, top + .025, Z); P.put(mats.dark, box(.32, .24, .24), x, top + .12, Z + .1); P.put(ice, new T.CylinderGeometry(.125, .125, .3, 32), x, top + .39, Z + .02, Math.PI / 2); P.put(mats.steel, new T.CylinderGeometry(.135, .135, .03, 32), x, top + .39, Z + .18, Math.PI / 2); P.put(mats.steel, new T.TorusGeometry(.125, .012, 10, 36), x, top + .39, Z - .13); P.put(mats.dark, box(.3, .06, .42), x, top + .545, Z); P.put(mats.steel, new T.CylinderGeometry(.02, .016, .09, 14), x, top + .285, Z - .17); P.put(mats.seat, box(.03, .1, .02, .006), x, top + .345, Z - .18, -.3); }
      // hot snacks, warm behind glass
      { const x = -.72; P.put(mats.seat, box(.82, .08, .46), x, top + .04, Z); P.put(mats.seat, box(.82, .07, .46), x, top + .5, Z); for (const a of [-.39, .39]) for (const b of [-.21, .21]) P.put(mats.gold, B(.025, .4, .025), x + a, top + .27, Z + b); P.put(mats.steel, B(.76, .012, .4), x, top + .28, Z); P.put(warmLobby, B(.7, .015, .05), x, top + .455, Z); const crust = new T.MeshStandardMaterial({ color: '#b56a2c', roughness: .55 }); for (let i = 0; i < 5; i++) for (const y of [.11, .31]) P.put(crust, y < .2 ? new T.TorusGeometry(.055, .02, 10, 24) : new T.CapsuleGeometry(.026, .16, 6, 12), x - .28 + i * .14, top + y + (y < .2 ? 0 : .01), Z - .03, Math.PI / 2, y < .2 ? 0 : .12 * (i - 2)); }
      // cups in piles and a holder with straws
      for (const [x, m, r] of [[-1.42, white, .075], [-1.62, mats.seat, .075], [-1.84, white, .09]]) for (let i = 0; i < 5; i++) P.put(m, cup(r, r * .72, .17, .005), x, top + .09 + i * .045, Z); P.put(mats.steel, cup(.05, .05, .13, .006), -2.08, top + .065, Z); for (let i = 0; i < 12; i++) P.put(i % 2 ? mats.seat : white, new T.CylinderGeometry(.005, .005, .24, 8), -2.08 + Math.cos(i * 2.4) * .028, top + .14, Z + Math.sin(i * 2.4) * .028, Math.sin(i * 2.4) * .12, 0, -Math.cos(i * 2.4) * .12);
      // sweets on two shelves
      for (const y of [1.6, 2.02]) P.put(mats.shelf, box(5, .035, .28, .01), 0, U + y, 24.86); for (const x of [-2.45, -.82, .82, 2.45]) P.put(mats.gold, B(.03, .8, .24), x, U + 2, 24.87);
      for (let r = 0; r < 2; r++) for (let i = 0; i < 17; i++) { const x = -2.28 + i * .285, m = [mats.seat, mats.gold, white, mats.sofa, mats.leather][(i * 7 + r * 3) % 5], h = .2 + (i * 5 + r) % 3 * .045; if (Math.abs(Math.abs(x) - .82) < .11) continue; if ((i + r) % 4 === 3) { P.put(m, new T.CylinderGeometry(.065, .065, h, 24), x, U + 1.62 + r * .42 + h / 2, 24.85); P.put(mats.gold, new T.CylinderGeometry(.068, .068, .03, 24), x, U + 1.63 + r * .42 + h, 24.85); } else { P.put(m, box(.19, h, .11, .008), x, U + 1.62 + r * .42 + h / 2, 24.85); P.put((i + r) % 2 ? white : mats.gold, B(.14, h * .32, .004), x, U + 1.62 + r * .42 + h * .6, 24.793); } }
      // the till: staff see its screen, customers a small display; beside it the printer with a strip of tickets coming out
      const T0 = U + 1.16; P.put(mats.dark, box(.42, .11, .4), 2.75, T0 + .055, 21.5); P.put(mats.steel, B(.36, .008, .004), 2.75, T0 + .05, 21.702); P.put(mats.dark, B(.05, .16, .05), 2.75, T0 + .18, 21.5); const face = box(.4, .28, .03, .01); P.put(mats.dark, face, 2.75, T0 + .34, 21.5, -.25); P.put(lit('#7fc9e8', .9), new T.PlaneGeometry(.35, .22), 2.75, T0 + .345, 21.5 + .018, -.25); P.put(mats.dark, box(.2, .07, .03, .008), 2.75, T0 + .24, 21.43); P.put(lit(c.bulb, 1.4), new T.PlaneGeometry(.17, .045), 2.75, T0 + .24, 21.4135, 0, Math.PI);
      P.put(mats.steel, box(.24, .17, .3, .03), 2.33, T0 + .085, 21.46); P.put(mats.dark, B(.17, .012, .03), 2.33, T0 + .166, 21.36); P.put(mats.dark, new T.CylinderGeometry(.06, .06, .2, 28), 2.33, T0 + .17, 21.52, 0, 0, Math.PI / 2); P.put(lit('#7be08a', 2), new T.SphereGeometry(.006, 8, 6), 2.43, T0 + .13, 21.308);
      const ticket = paint(128, 512, (g, w, h) => { g.fillStyle = '#f6e7bd'; g.fillRect(0, 0, w, h); for (let i = 0; i < 4; i++) { const y = i * 128; g.strokeStyle = '#a3362f'; g.lineWidth = 4; g.strokeRect(10, y + 12, w - 20, 104); g.fillStyle = '#a3362f'; g.textAlign = 'center'; g.font = '700 26px Georgia,serif'; g.fillText('FOYER', w / 2, y + 52); for (let n = 0; n < 22; n++) g.fillRect(24 + n * 3.7, y + 70, n % 3 ? 1.5 : 2.6, 30); g.setLineDash([5, 5]); g.strokeStyle = '#0005'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); g.setLineDash([]); } });
      const strip = new T.PlaneGeometry(.12, .5, 1, 24), p = strip.attributes.position; for (let i = 0; i < p.count; i++) { const t = .5 - p.getY(i) / .5, a = t * 2.5; p.setXYZ(i, -p.getX(i), .17 + .1 * Math.sin(Math.min(a, 1.9) * 1.25) - Math.max(0, t - .5) * .4, -.1 - t * .2); } strip.computeVertexNormals(); P.put(new T.MeshStandardMaterial({ map: ticket, roughness: .85, side: T.DoubleSide }), strip, 2.33, T0, 21.46);
    }

    P.done();
    /* ---- light ---- */
    const sky = new T.HemisphereLight(mix('#cfd6ff', c.paper, .3), mix(c.velvet, '#000000', .3), .5); scene.add(sky);
    const lamp = (color, k, x, y, z, far) => { const l = new T.PointLight(color, k, far, 1.4); l.position.set(x, y, z); scene.add(l); return l; };
    const house = [lamp('#ffb877', 34, 0, 8.4, -3, 22), lamp('#ffb877', 26, 0, 8.6, 6, 18)];
    const inLobby = [lamp('#ffd2a0', 6.5, -6, U + 3.8, 17, 17), lamp('#ffd2a0', 6.5, 6, U + 3.8, 17, 17)];
    const inArena = [lamp('#a9dcff', 15, 18, U + 6, 19, 24), lamp('#a9dcff', 15, 30, U + 6, 19, 24)];
    const sun = new T.DirectionalLight('#ffe4c0', 4.6); scene.add(sun, sun.target); // soft light from straight above, which casts the shadows
    const beam = lamp('#b9c9ff', 0, 0, 4.5, S.z + 4, 24);
    let dim = 1; // the house lights go down while something plays, and the screen lights the room instead
    const full = new Map([warm, warmLobby, coolArena, wash].map(m => [m, m.color.clone()])), is = { hall: 1, lobby: 1, arena: 1 }, glowing = (m, k) => m.color.copy(full.get(m)).multiplyScalar(.03 + .97 * k); let lamps = 1;
    /* What plays hangs in the frames. art: { picture, title, wide, now }, or null for the ones that are always here. A wide picture gets the title under it. */
    function posters2(art) {
      frames.forEach((f, i) => { const was = f.m.material.map, band = i === 0 || i === 3; let t = f.own;
        if (art) t = paint(600, 880, (g, w, h) => {
          g.fillStyle = c.night; g.fillRect(0, 0, w, h); const p = art.picture, H = art.wide ? 500 : h, k = Math.max(w / p.width, H / p.height), W2 = w / k, H2 = H / k; g.drawImage(p, (p.width - W2) / 2, (p.height - H2) / 2, W2, H2, 0, 0, w, H); g.textAlign = 'center'; g.textBaseline = 'middle';
          if (art.wide) { let size = 62, lines; do { g.font = `700 ${size}px Georgia,serif`; lines = ['']; for (const word of art.title.split(/\s+/)) { const s = (lines.at(-1) + ' ' + word).trim(); if (g.measureText(s).width < w - 70 || !lines.at(-1)) lines[lines.length - 1] = s; else lines.push(word); } size -= 4; } while (lines.length > 4 && size > 26); g.fillStyle = c.paper; lines.slice(0, 5).forEach((l, n, all) => g.fillText(l, w / 2, 660 + (n - (all.length - 1) / 2) * (size + 14), w - 50)); }
          if (band) { g.fillStyle = mix(c.night, '#000000', .3); g.fillRect(0, h - 92, w, 92); g.fillStyle = c.bulb; g.fillRect(0, h - 96, w, 5); g.font = '700 44px Georgia,serif'; g.fillText(art.now, w / 2, h - 44, w - 40); }
        });
        f.m.material.map = f.m.material.emissiveMap = t; f.m.material.needsUpdate = true; if (was !== f.own && was !== t) was.dispose(); });
    }
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    return { frames, arcades, posters: posters2, buckets, doors, panels, get dim() { return dim; }, is, scene, glow, mats, mix, paint, sun, floors,
      /* set: the doors and lights, see tidy in rules.js. on: the panel that is looked at. shut: how far the curtains are, 0 to 1. folk: where everyone is and how fast they go. */
      tick(dt, dark, time, room, set, on, folk = [], shut = 0) {
        air.uShut.value = shut * shut * (3 - 2 * shut); if (room !== 'hall') kettle.tick(calm ? 0 : time);
        // Whoever walks close to a curtain stirs it, and it takes a while to hang still again.
        if (!calm) air.uT.value = time; for (const [k, side] of [['x', -1], ['y', 1]]) { let near = 0; for (const p of folk) if (p.z < -11 && p.x * side > 5.4) near = Math.max(near, Math.min(1, p.pace / 2.5)); const g = air.uGust.value; g[k] = calm ? 0 : g[k] + (near - g[k]) * (1 - Math.exp(-dt * (near > g[k] ? 3 : .6))); }
        const own = set.light.hall, slow = own == null ? 1.2 : 5; dim += ((own ?? (dark ? .1 : 1)) - dim) * (1 - Math.exp(-dt * slow)); lamps += ((own ?? 1) - lamps) * (1 - Math.exp(-dt * 5)); // by themselves the lamps on the walls stay lit during a film
        for (const k of ['lobby', 'arena']) is[k] += (set.light[k] - is[k]) * (1 - Math.exp(-dt * 5)); is.hall = dim; glowing(warm, lamps); glowing(wash, lamps); glowing(warmLobby, is.lobby); glowing(coolArena, is.arena); for (const h of halos.lobby) h.material.opacity = .28 * .45 * is.lobby;
        inLobby.forEach(l => { l.intensity = 6.5 * is.lobby; }); inArena.forEach(l => { l.intensity = 15 * is.arena; });
        for (const [n, q] of doors.entries()) { const to = set.doors[n] ? 1 : 0; if (q.open !== to) q.open = Math.abs(to - q.open) < .002 ? to : q.open + (to - q.open) * (1 - Math.exp(-dt * 6)); q.two[0].rotation.y = -q.d.swing * q.open * 1.66; q.two[1].rotation.y = q.d.swing * q.open * 1.66; }
        for (const [n, p] of panels.entries()) { const v = set.light[p.s.room]; drawPanel(p, v ?? (dark ? .1 : 1), v === null, on?.n === n ? on.u < .5 ? 'dim' : 'switch' : null); }
        const inHall = room === 'hall', k = is[room], s = inHall ? .05 + 3.1 * dim : .1 + 4.5 * k; sun.intensity += (s - sun.intensity) * (1 - Math.exp(-dt * 4)); scene.environmentIntensity = inHall ? .03 + .37 * dim : .03 + .27 * k; sky.intensity = .12 + .38 * (inHall ? Math.max(dim, lamps * .6) : k); house[0].intensity = 34 * dim; house[1].intensity = 26 * dim; beam.intensity = (1 - dim) * (24 + 5 * Math.sin(time * 1.7) + 3 * Math.sin(time * 4.3 + 1)); } };
  }
  return { make };
})();
