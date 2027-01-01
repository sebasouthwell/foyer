'use strict';
/* What things are made of. Each surface starts as a height made from noise, and the rest follows from that: which way it leans (normal
   map), how dull it is (roughness map) and how dark its hollows are (occlusion). Nothing is downloaded. */
const CinemaSurface = (() => {
  const T = THREE;
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const clamp = v => v < 0 ? 0 : v > 1 ? 1 : v;

  /* Noise that meets itself at the edges: several layers, each twice as fine and half as strong. across and down stretch it, as for wood. */
  function noise(w, h, cells = 4, layers = 5, across = 1, down = 1) {
    const out = new Float32Array(w * h); let strong = 1, all = 0;
    for (let l = 0; l < layers; l++) {
      const cx = Math.min(w, Math.round(cells * across) << l), cy = Math.min(h, Math.round(cells * down) << l), grid = Float32Array.from({ length: cx * cy }, Math.random), X = new Int32Array(w), X1 = new Int32Array(w), F = new Float32Array(w);
      for (let x = 0; x < w; x++) { const a = x / w * cx, i = Math.floor(a), f = a - i; X[x] = i; X1[x] = (i + 1) % cx; F[x] = f * f * (3 - 2 * f); }
      for (let y = 0; y < h; y++) { const b = y / h * cy, j = Math.floor(b), g = b - j, v = g * g * (3 - 2 * g), r0 = j * cx, r1 = (j + 1) % cy * cx, row = y * w;
        for (let x = 0; x < w; x++) { const f = F[x], p = grid[r0 + X[x]], q = grid[r1 + X[x]]; out[row + x] += strong * ((p + (grid[r0 + X1[x]] - p) * f) * (1 - v) + (q + (grid[r1 + X1[x]] - q) * f) * v); } }
      all += strong; strong *= .5;
    }
    for (let i = 0; i < out.length; i++) out[i] = clamp((out[i] / all - .5) * 1.7 + .5); return out;
  }
  /* A height for each pixel. */
  const height = (w, h, at) => { const o = new Float32Array(w * h); for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) o[i] = at(x, y, i); return o; };
  /* How light a painting is, so that a pattern can stand out of the surface too. */
  const light = c => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, o = new Float32Array(c.width * c.height); for (let i = 0; i < o.length; i++) o[i] = (d[i * 4] * .3 + d[i * 4 + 1] * .59 + d[i * 4 + 2] * .11) / 255; return o; };
  /* Darkens and lightens a painting with noise, for wear. */
  function wear(c, n, k) { const g = c.getContext('2d'), p = g.getImageData(0, 0, c.width, c.height), d = p.data; for (let i = 0; i < n.length; i++) { const m = 1 + (n[i] - .5) * 2 * k; d[i * 4] *= m; d[i * 4 + 1] *= m; d[i * 4 + 2] *= m; } g.putImageData(p, 0, 0); }

  /* The maps of a surface. deep is how far it goes up and down and wide how much of the world it covers, both in metres; rough gives the dullness from the height. */
  function maps(w, h, high, { deep = .004, wide = 1, rough = () => .8, hollow = 2.5, like }) {
    const a = canvas(w, h), b = canvas(w, h), ga = a.getContext('2d'), gb = b.getContext('2d'), A = ga.createImageData(w, h), B = gb.createImageData(w, h), k = deep * w / wide, R = 3;
    for (let y = 0, i = 0; y < h; y++) {
      const u = (y + h - 1) % h * w, d = (y + 1) % h * w, u2 = (y + h - R) % h * w, d2 = (y + R) % h * w, row = y * w;
      for (let x = 0; x < w; x++, i++) {
        const l = (x + w - 1) % w, r = (x + 1) % w, l2 = (x + w - R) % w, r2 = (x + R) % w, me = high[i], X = (high[row + l] - high[row + r]) * .5 * k, Y = (high[d + x] - high[u + x]) * .5 * k, n = 127.5 / Math.hypot(X, Y, 1), j = i * 4;
        A.data[j] = 127.5 + X * n; A.data[j + 1] = 127.5 + Y * n; A.data[j + 2] = 127.5 + n; A.data[j + 3] = 255;
        B.data[j] = 255 * clamp(1 - hollow * Math.max(0, (high[row + l2] + high[row + r2] + high[u2 + x] + high[d2 + x]) / 4 - me)); B.data[j + 1] = 255 * clamp(rough(me, x, y, i)); B.data[j + 2] = 255; B.data[j + 3] = 255;
      }
    }
    ga.putImageData(A, 0, 0); gb.putImageData(B, 0, 0);
    const tex = c => { const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8; if (like) { t.repeat.copy(like.repeat); t.offset.copy(like.offset); } else if (wide) t.repeat.set(1 / wide, 1 / wide); return t; }, normalMap = tex(a), orm = tex(b);
    return { normalMap, roughnessMap: orm, aoMap: orm, roughness: 1 };
  }
  return { noise, height, light, wear, maps, canvas, clamp };
})();
