'use strict';

/* Paints the face of the second lady: skin, shadow in the folds, blush, eyes, brows, lips.
 *
 * Runs in a browser page (lady-pictures.mjs opens one). Everything is placed in metres on her
 * finished face, seen from the front, and carried from there to its place in her picture.
 *
 * paintLady(picture, head) draws on a canvas that holds her old skin picture. head has
 *   place   x, y, z of every point of her head     uv      its place in the picture, 0 to 1
 *   index   triangles                              marks   68 points of the face, numbered in the
 *                                                          usual way: 17 brows, 27 nose, 36 eyes, 48 lips */
function paintLady(canvas, head) {
  const W = canvas.width, g = canvas.getContext('2d', { willReadFrequently: true }), { place, uv, index, marks } = head;
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), ramp = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); }, mix = (a, b, t) => a + (b - a) * t;
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, spread = v => (rnd() + rnd() - 1) * v;

  // ---- from a place on the face, seen from the front, to a place in the picture
  const CELL = 0.004, cells = new Map(), corner = (i, k) => place[i * 3 + k];
  for (let t = 0; t < index.length; t += 3) {
    const [a, b, c] = [index[t], index[t + 1], index[t + 2]];
    if ((corner(b, 0) - corner(a, 0)) * (corner(c, 1) - corner(a, 1)) - (corner(b, 1) - corner(a, 1)) * (corner(c, 0) - corner(a, 0)) <= 0 || corner(a, 2) < 0.02) continue;
    const xs = [a, b, c].map(i => corner(i, 0)), ys = [a, b, c].map(i => corner(i, 1));
    for (let i = Math.floor(Math.min(...xs) / CELL); i <= Math.floor(Math.max(...xs) / CELL); i++) for (let j = Math.floor(Math.min(...ys) / CELL); j <= Math.floor(Math.max(...ys) / CELL); j++) {
      const key = i * 4096 + j;
      if (!cells.has(key)) cells.set(key, []);
      cells.get(key).push([a, b, c]);
    }
  }
  function to([x, y]) {
    let best = null, front = -9, close = null, gap = 1e9;
    for (const [a, b, c] of cells.get(Math.floor(x / CELL) * 4096 + Math.floor(y / CELL)) || []) {
      const ax = corner(a, 0), ay = corner(a, 1), bx = corner(b, 0) - ax, by = corner(b, 1) - ay, cx = corner(c, 0) - ax, cy = corner(c, 1) - ay, d = bx * cy - by * cx;
      const p = ((x - ax) * cy - (y - ay) * cx) / d, q = ((y - ay) * bx - (x - ax) * by) / d, r = 1 - p - q, z = r * corner(a, 2) + p * corner(b, 2) + q * corner(c, 2), at = [0, 1].map(k => (r * uv[a * 2 + k] + p * uv[b * 2 + k] + q * uv[c * 2 + k]) * W);
      if (p >= -1e-6 && q >= -1e-6 && r >= -1e-6) { if (z > front) { front = z; best = at; } }
      else if (Math.max(-p, -q, -r) < gap) { gap = Math.max(-p, -q, -r); close = at; }
    }
    return best || (gap < 6 ? close : null);
  }
  const MM = (() => { const a = to([-0.02, 1.62]), b = to([0.02, 1.62]); return (b[0] - a[0]) / 40; })();                // points of the picture in a millimetre
  const mark = i => marks[i], both = draw => { draw(1); draw(-1); };

  // ---- brushes: colour, strength, softness in millimetres
  const layer = (soft, strength, draw, blend = 'source-over') => { g.save(); g.filter = soft ? `blur(${soft * MM}px)` : 'none'; g.globalAlpha = strength; g.globalCompositeOperation = blend; draw(); g.restore(); };
  const path = (points, closed) => { let first = true; g.beginPath(); for (const p of points) { const q = to(p); if (!q) continue; if (first) g.moveTo(...q); else g.lineTo(...q); first = false; } if (closed) g.closePath(); };
  const area = (points, colour, strength, soft, blend) => layer(soft, strength, () => { g.fillStyle = colour; path(points, true); g.fill(); }, blend);
  const spot = ([x, y], rx, ry, colour, strength, lean = 0, blend = 'source-over') => {
    const at = to([x, y]);
    if (!at) return;
    layer(0, strength, () => {
      g.translate(...at); g.rotate(-lean); g.scale(rx * 1000 * MM, ry * 1000 * MM);
      const shade = g.createRadialGradient(0, 0, 0, 0, 0, 1);
      for (let i = 0; i <= 8; i++) shade.addColorStop(i / 8, colour.replace('rgb', 'rgba').replace(')', `,${(Math.cos(i / 8 * Math.PI) + 1) / 2})`));
      g.fillStyle = shade; g.fillRect(-1, -1, 2, 2);
    }, blend);
  };
  /* A smooth line through points, n steps from each to the next */
  const smooth = (p, n = 8) => { const out = []; for (let i = 0; i < p.length - 1; i++) { const [a, b, c, d] = [p[Math.max(0, i - 1)], p[i], p[i + 1], p[Math.min(p.length - 1, i + 2)]]; for (let k = 0; k < n; k++) { const t = k / n; out.push([0, 1].map(e => 0.5 * (2 * b[e] + (c[e] - a[e]) * t + (2 * a[e] - 5 * b[e] + 4 * c[e] - d[e]) * t * t + (3 * b[e] - a[e] - 3 * c[e] + d[e]) * t * t * t))); } } out.push(p[p.length - 1].slice(0, 2)); return out; };
  /* The band around a line, width(t) metres wide */
  const band = (line, width, up = 0.5) => { const a = [], b = [], s = Math.sign(line[line.length - 1][0] - line[0][0]); line.forEach((p, i) => { const q = line[Math.max(0, i - 1)], r = line[Math.min(line.length - 1, i + 1)], l = Math.hypot(r[0] - q[0], r[1] - q[1]) || 1, n = [-(r[1] - q[1]) / l, (r[0] - q[0]) / l], w = width(i / (line.length - 1)); a.push([p[0] + n[0] * s * w * up, p[1] + n[1] * s * w * up]); b.push([p[0] - n[0] * s * w * (1 - up), p[1] - n[1] * s * w * (1 - up)]); }); return [...a, ...b.reverse()]; };

  // ---- the opening of each eye, as two lines from the inner corner to the outer
  const ids = new Map(), same = new Int32Array(place.length / 3), one = [];
  for (let i = 0; i < same.length; i++) { const key = [0, 1, 2].map(k => Math.round(corner(i, k) * 1e6)).join(); if (!ids.has(key)) { ids.set(key, one.length); one.push(i); } same[i] = ids.get(key); }
  const edges = new Map(), next = new Map();
  for (let t = 0; t < index.length; t += 3) for (let q = 0; q < 3; q++) { const a = same[index[t + q]], b = same[index[t + (q + 1) % 3]], key = Math.min(a, b) * 1e6 + Math.max(a, b); edges.set(key, (edges.get(key) || 0) + 1); }
  for (const [key, n] of edges) if (n === 1) for (const [a, b] of [[Math.floor(key / 1e6), key % 1e6], [key % 1e6, Math.floor(key / 1e6)]]) { if (!next.has(a)) next.set(a, []); next.get(a).push(b); }
  function lids(side) {
    const middle = [mark(side > 0 ? 42 : 36), mark(side > 0 ? 45 : 39)].reduce((s, p) => s.map((v, k) => v + p[k] / 2), [0, 0]);
    let start = -1, gap = 9;
    for (const v of next.keys()) { const d = Math.hypot(corner(one[v], 0) - middle[0], corner(one[v], 1) - middle[1]); if (d < gap && corner(one[v], 2) > 0.05) { gap = d; start = v; } }
    const loop = [start], seen = new Set(loop);
    for (let v = start; ;) { v = next.get(v).find(n => !seen.has(n)); if (v === undefined) break; seen.add(v); loop.push(v); }
    const ring = loop.map(v => [corner(one[v], 0), corner(one[v], 1)]), at = f => ring.reduce((b, p, i) => (f(p) > f(ring[b]) ? i : b), 0), inner = at(p => -p[0] * side), outer = at(p => p[0] * side);
    const even = (line, n = 40) => { const far = [0]; for (let i = 1; i < line.length; i++) far.push(far[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1])); let out = Array.from({ length: n + 1 }, (_, k) => { const d = k / n * far[far.length - 1]; let i = 1; while (i < far.length - 1 && far[i] < d) i++; const t = (d - far[i - 1]) / ((far[i] - far[i - 1]) || 1); return [0, 1].map(e => mix(line[i - 1][e], line[i][e], t)); }); for (let turn = 0; turn < 3; turn++) out = out.map((p, i) => (i && i < n ? p.map((v, e) => (out[i - 1][e] + 2 * v + out[i + 1][e]) / 4) : p)); return out; };
    const walk = (a, b) => { const out = []; for (let i = a; ; i = (i + 1) % ring.length) { out.push(ring[i]); if (i === b) return out; } }, u = walk(inner, outer), d = walk(outer, inner).reverse(), high = l => l.reduce((s, p) => s + p[1], 0) / l.length;
    const [upper, lower] = (high(u) > high(d) ? [u, d] : [d, u]).map(l => even(l));
    return { upper, lower };
  }

  // ---- how closed in each point is: rays against the whole head
  function shadow() {
    const S = 0.006, grid = new Map(), key = (x, y, z) => (x + 64) * 65536 + (y + 64) * 256 + z + 64, middle = 1.55, P = one.map(i => [corner(i, 0), corner(i, 1) - middle, corner(i, 2)]), N = P.map(() => [0, 0, 0]);
    for (let t = 0; t < index.length; t += 3) {
      const q = [0, 1, 2].map(k => same[index[t + k]]), [a, b, c] = q.map(i => P[i]), e = b.map((v, k) => v - a[k]), f = c.map((v, k) => v - a[k]), n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]];
      q.forEach(i => n.forEach((v, k) => { N[i][k] += v; }));
      const lo = [0, 1, 2].map(k => Math.floor(Math.min(a[k], b[k], c[k]) / S)), hi = [0, 1, 2].map(k => Math.floor(Math.max(a[k], b[k], c[k]) / S)), tri = { a, e, f, q };
      for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) { const h = key(x, y, z); if (!grid.has(h)) grid.set(h, []); grid.get(h).push(tri); }
    }
    const rays = Array.from({ length: 48 }, (_, i) => { const z = 1 - (i + 0.5) / 48, r = Math.sqrt(1 - z * z), a = i * 2.39996; return [Math.cos(a) * r, Math.sin(a) * r, z]; });
    return P.map((p, i) => {
      if (p[2] < 0.02 || p[1] < -0.10) return 1;
      const l = Math.hypot(...N[i]) || 1, n = N[i].map(v => v / l), side = Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], u = [side[1] * n[2] - side[2] * n[1], side[2] * n[0] - side[0] * n[2], side[0] * n[1] - side[1] * n[0]], ul = Math.hypot(...u);
      u.forEach((v, k) => { u[k] = v / ul; });
      const w = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]], from = p.map((v, k) => v + n[k] * 0.0004);
      let open = 0, all = 0;
      for (const r of rays) {
        const d = [0, 1, 2].map(k => u[k] * r[0] + w[k] * r[1] + n[k] * r[2]);
        let far = 0.022, last = null;
        for (let s = 0; s < far; s += S * 0.45) {
          const h = key(...from.map((v, k) => Math.floor((v + d[k] * s) / S)));
          if (h === last) continue;
          last = h;
          for (const { a, e, f, q } of grid.get(h) || []) {
            if (q.includes(i)) continue;
            const x = [d[1] * f[2] - d[2] * f[1], d[2] * f[0] - d[0] * f[2], d[0] * f[1] - d[1] * f[0]], det = e[0] * x[0] + e[1] * x[1] + e[2] * x[2];
            if (Math.abs(det) < 1e-14) continue;
            const t = from.map((v, k) => v - a[k]), m = (t[0] * x[0] + t[1] * x[1] + t[2] * x[2]) / det;
            if (m < 0 || m > 1) continue;
            const y = [t[1] * e[2] - t[2] * e[1], t[2] * e[0] - t[0] * e[2], t[0] * e[1] - t[1] * e[0]], o = (d[0] * y[0] + d[1] * y[1] + d[2] * y[2]) / det, z = (f[0] * y[0] + f[1] * y[1] + f[2] * y[2]) / det;
            if (o >= 0 && m + o <= 1 && z > 0 && z < far) far = z;
          }
        }
        all += r[2]; open += r[2] * Math.sqrt(far / 0.022);
      }
      return open / all;
    });
  }

  // ==== the old picture: lighter, and pinker than before
  const all = g.getImageData(0, 0, W, W), a = all.data;
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
    if (x < 0.219 * W && y > 0.781 * W) continue;
    const i = (y * W + x) * 4, painted = ramp(0, 60, a[i] - a[i + 2]);             // not on hair
    a[i] = Math.min(255, a[i] * (1 + 0.045 * painted)); a[i + 1] = Math.min(255, a[i + 1] * (1 + 0.055 * painted)); a[i + 2] = Math.min(255, a[i + 2] * (1 + 0.115 * painted));
  }
  g.putImageData(all, 0, 0);

  // ==== clean skin over the whole face
  const SKIN = 'rgb(224,182,157)', oval = (rx, up, down, cy = 1.545) => Array.from({ length: 48 }, (_, i) => { const t = i / 48 * Math.PI * 2, s = Math.sin(t); return [Math.cos(t) * rx * (s < 0 ? 1 - 0.20 * s * s : 1), cy + s * (s > 0 ? up : down)]; });
  area(oval(0.0600, 0.083, 0.072), SKIN, 1, 4.0);
  area(oval(0.0575, 0.078, 0.067), SKIN, 1, 2.5);
  // Skin is never one colour: large soft patches, yellower above, pinker below
  for (let i = 0; i < 75; i++) {                              // in pairs: one side alone would make her face look crooked
    const x = spread(0.055), y = 1.545 + spread(0.075), rx = 0.004 + rnd() * 0.010, ry = 0.004 + rnd() * 0.010, much = 0.10 + rnd() * 0.08, lean = rnd() * 3;
    both(s => spot([s * x, y], rx, ry, ['rgb(236,160,138)', 'rgb(238,204,170)', 'rgb(206,158,134)', 'rgb(240,196,176)'][i % 4], much, s * lean));
  }
  spot([0, 1.615], 0.050, 0.026, 'rgb(236,200,166)', 0.35);

  // ==== warmth: cheeks, nose, chin, and light on the bridge of the nose and the cheekbones
  const nose = mark(30), chin = mark(8), eye = [42, 45].reduce((s, i) => s.map((v, k) => v + mark(i)[k] / 2), [0, 0]);
  both(s => {
    spot([s * 0.0385, nose[1] + 0.0010], 0.0240, 0.0175, 'rgb(232,134,120)', 0.27, s * 0.45);
    spot([s * 0.0330, nose[1] - 0.0010], 0.0140, 0.0115, 'rgb(236,126,114)', 0.13, s * 0.4);
    spot([s * 0.0430, eye[1] - 0.0155], 0.0190, 0.0085, 'rgb(250,220,198)', 0.30, s * 0.42);
    spot([s * eye[0], eye[1] - 0.0100], 0.0130, 0.0050, 'rgb(240,204,184)', 0.45, s * 0.05);
    spot([s * 0.0085, nose[1] - 0.0055], 0.0055, 0.0060, 'rgb(222,132,114)', 0.28);
  });
  spot([0, nose[1] - 0.001], 0.0085, 0.0075, 'rgb(234,142,124)', 0.30);
  spot([0, nose[1] + 0.012], 0.0032, 0.0200, 'rgb(250,220,198)', 0.30);
  spot([0, nose[1] + 0.001], 0.0036, 0.0033, 'rgb(252,226,208)', 0.28);
  spot([0, chin[1] + 0.013], 0.0130, 0.0090, 'rgb(236,160,140)', 0.26);

  // ==== shadow in the folds
  const closed = shadow(), dark = new Float32Array(W * W).fill(1);
  for (let t = 0; t < index.length; t += 3) {
    const q = [index[t], index[t + 1], index[t + 2]], p = q.map(i => [uv[i * 2] * W, uv[i * 2 + 1] * W]), v = q.map(i => closed[same[i]]), d = (p[1][0] - p[0][0]) * (p[2][1] - p[0][1]) - (p[1][1] - p[0][1]) * (p[2][0] - p[0][0]);
    if (Math.min(...v) > 0.995 || !d) continue;
    for (let y = Math.max(0, Math.floor(Math.min(...p.map(c => c[1])))); y <= Math.min(W - 1, Math.max(...p.map(c => c[1]))); y++) for (let x = Math.max(0, Math.floor(Math.min(...p.map(c => c[0])))); x <= Math.min(W - 1, Math.max(...p.map(c => c[0]))); x++) {
      const m = ((x - p[0][0]) * (p[2][1] - p[0][1]) - (y - p[0][1]) * (p[2][0] - p[0][0])) / d, n = ((y - p[0][1]) * (p[1][0] - p[0][0]) - (x - p[0][0]) * (p[1][1] - p[0][1])) / d;
      if (m >= -0.02 && n >= -0.02 && m + n <= 1.02) dark[y * W + x] = v[0] * (1 - m - n) + v[1] * m + v[2] * n;
    }
  }
  const face = g.getImageData(0, 0, W, W), f = face.data;
  for (let i = 0; i < dark.length; i++) {
    const k = clamp((dark[i] - 0.10) / 0.72);
    if (k >= 1) continue;
    f[i * 4] *= mix(0.50, 1, k ** 0.75); f[i * 4 + 1] *= mix(0.30, 1, k ** 0.95); f[i * 4 + 2] *= mix(0.26, 1, k);
  }
  g.putImageData(face, 0, 0);

  // ==== eyes: a soft shade over the lid, the line of the lashes, a pale wet edge below
  both(s => {
    const { upper, lower } = lids(s), end = upper[upper.length - 1], rise = p => p.map(([x, y], i) => [x, y + 0.0048 * Math.sin(Math.PI * clamp(i / (p.length - 1) * 0.86 + 0.10))]);
    area([...upper, ...rise(upper).reverse()], 'rgb(178,112,98)', 0.34, 0.9);
    area(band(rise(upper), () => 0.0012), 'rgb(140,82,72)', 0.42, 0.45);
    spot([end[0] + s * 0.0010, end[1] + 0.0035], 0.0090, 0.0060, 'rgb(172,104,92)', 0.34, s * 0.7);
    area(band(lower, () => 0.0010, 0), 'rgb(226,150,136)', 0.65, 0.18);
    area(band(lower.slice(14), t => 0.0005 + 0.0008 * t, 0), 'rgb(80,46,38)', 0.50, 0.28);
    const wing = [...upper.slice(5), [end[0] + s * 0.0009, end[1] + 0.0004], [end[0] + s * 0.0019, end[1] + 0.0012]];
    area(band(wing, t => (0.0015 * ramp(0, 0.45, t) + 0.0003) * (1 - 0.85 * ramp(0.90, 1, t)), 0.78), 'rgb(36,20,17)', 0.92, 0.18);
    spot([mark(s > 0 ? 42 : 39)[0], mark(s > 0 ? 42 : 39)[1]], 0.0024, 0.0020, 'rgb(222,130,118)', 0.6);
  });

  // ==== brows, hair by hair
  both(s => {
    const top = eye[1] + 0.0232;
    const line = smooth([[s * 0.0118, top - 0.0030], [s * 0.0205, top - 0.0008], [s * 0.0310, top + 0.0016], [s * 0.0405, top + 0.0018], [s * 0.0475, top - 0.0008], [s * 0.0535, top - 0.0048]], 10);
    const wide = t => mix(0.0046, 0.0056, ramp(0, 0.35, t)) * (1 - 0.80 * ramp(0.42, 1, t));
    area(band(line, t => wide(t) * 0.80), 'rgb(136,94,68)', 0.40, 0.95);
    area(band(line.slice(4), t => wide(t * 0.92 + 0.08) * 0.46, 0.45), 'rgb(112,74,52)', 0.36, 0.6);
    g.save(); g.lineCap = 'round';
    for (let i = 0; i < 520; i++) {
      const t = Math.pow(rnd(), 0.88), at = t * (line.length - 1), n = Math.min(line.length - 2, Math.floor(at)), p = [0, 1].map(k => mix(line[n][k], line[n + 1][k], at - n)), way = Math.atan2(line[n + 1][1] - line[n][1], (line[n + 1][0] - line[n][0]) * s);
      const w = wide(t), off = spread(0.52), root = [p[0] + s * Math.sin(-way) * off * w, p[1] + Math.cos(way) * off * w - w * 0.10];
      const lean = way + mix(1.25, 0.30, ramp(0, 0.30, t)) * (off < 0 ? 1 : 0.55) - (off > 0.15 && t > 0.3 ? 0.42 : 0) + spread(0.20), long = mix(0.0036, 0.0048, rnd()) * (1 - 0.35 * t), curl = -0.35 * (1 - t);
      const hair = [0, 0.35, 0.7, 1].map(k => to([root[0] + s * Math.cos(lean + curl * k) * long * k, root[1] + Math.sin(lean + curl * k) * long * k])).filter(Boolean);
      if (hair.length < 4) continue;
      g.strokeStyle = ['rgb(92,60,42)', 'rgb(118,80,56)', 'rgb(76,48,34)', 'rgb(140,98,70)'][i % 4]; g.globalAlpha = mix(0.30, 0.62, rnd()) * mix(0.55, 1, ramp(0, 0.14, t)); g.lineWidth = mix(0.10, 0.17, rnd()) * MM;
      g.beginPath(); g.moveTo(...hair[0]); g.bezierCurveTo(...hair[1], ...hair[2], ...hair[3]); g.stroke();
    }
    g.restore();
  });

  // ==== lips: rose, darker where they meet, light on the lower one, soft at the edge
  const pick = (...l) => l.map(mark), over = smooth(pick(48, 49, 50, 51, 52, 53, 54)), under = smooth(pick(48, 59, 58, 57, 56, 55, 54)), meet = smooth(pick(48, 60, 67, 66, 65, 64, 54)), whole = [...over, ...under.slice().reverse()];
  const lipMiddle = (mark(57)[1] + mark(66)[1]) / 2;
  area(whole, 'rgb(208,122,118)', 0.45, 0.9);
  area(whole, 'rgb(190,102,106)', 0.84, 0.36);
  area([...over, ...meet.slice().reverse()], 'rgb(164,76,84)', 0.26, 0.6);
  g.save(); path(whole, true); g.clip();
  for (let i = 0; i < 130; i++) {
    const t = rnd(), up = i % 2, k = t * (meet.length - 1), n = Math.min(meet.length - 2, Math.floor(k)), p = [0, 1].map(e => mix(meet[n][e], meet[n + 1][e], k - n)), x = p[0] * 1.10, q = to(p), r = to([x + spread(0.0008), p[1] + (up ? 1 : -1) * (0.0030 + 0.0045 * rnd())]);
    if (!q || !r) continue;
    g.strokeStyle = i % 3 ? 'rgb(152,58,64)' : 'rgb(232,146,140)'; g.globalAlpha = 0.16 + 0.14 * rnd(); g.lineWidth = 0.16 * MM; g.beginPath(); g.moveTo(...q); g.lineTo(...r); g.stroke();
  }
  g.restore();
  spot([0, lipMiddle], 0.0110, 0.0026, 'rgb(244,170,162)', 0.50);
  spot([0, mark(51)[1] - 0.0020], 0.0080, 0.0016, 'rgb(232,146,138)', 0.36);
  area(band(meet, t => 0.0006 + 0.0006 * Math.sin(Math.PI * t)), 'rgb(92,28,34)', 0.62, 0.30);
  both(s => spot([s * Math.abs(mark(54)[0]), mark(54)[1]], 0.0026, 0.0020, 'rgb(140,62,58)', 0.42));
  area(band(over.map(([x, y]) => [x, y + 0.0006]), () => 0.0007), 'rgb(250,214,196)', 0.30, 0.35);

  // ==== freckles, hardly there, and the grain of skin
  for (let i = 0; i < 70; i++) { const x = spread(0.044), y = nose[1] + 0.010 + spread(0.017) - Math.abs(x) * 0.10; spot([x, y], 0.0003 + rnd() * 0.0004, 0.0003 + rnd() * 0.0004, 'rgb(168,104,76)', 0.10 + rnd() * 0.15); }
  const skin = g.getImageData(0, 0, W, W), k = skin.data;
  const row = new Float32Array(W);
  for (let i = 0, before = 0; i < W * W; i++) {
    const x = i % W, pore = before * 0.35 + row[x] * 0.35 + (rnd() - 0.5), n = 1 + pore * 0.038;
    before = row[x] = pore;
    if (x < 0.219 * W && i > 0.781 * W * W) continue;
    k[i * 4] *= 1 + (n - 1) * 0.7; k[i * 4 + 1] *= n; k[i * 4 + 2] *= n;
  }
  g.putImageData(skin, 0, 0);

  // ==== the eye: hazel green, a dark ring round it, brighter below, clean white
  const [ex, ey, er] = [0.1101 * W, 0.8895 * W, 0.1070 * W], iris = er * 0.470, ring = (r0, r1, stops) => { const s = g.createRadialGradient(ex, ey, r0, ex, ey, r1); stops.forEach(([t, c]) => s.addColorStop(t, c)); return s; }, disc = (r, fill) => { g.fillStyle = fill; g.beginPath(); g.arc(ex, ey, r, 0, 7); g.fill(); };
  g.save();
  disc(er * 1.01, ring(iris * 0.9, er, [[0, 'rgb(236,230,224)'], [0.35, 'rgb(230,221,214)'], [0.7, 'rgb(214,192,184)'], [1, 'rgb(206,158,150)']]));
  for (let i = 0; i < 46; i++) { let t = rnd() * 6.283, r = er * (0.98 - rnd() * 0.08); g.strokeStyle = 'rgb(196,96,88)'; g.globalAlpha = 0.10 + rnd() * 0.12; g.lineWidth = 0.6 + rnd() * 1.1; g.beginPath(); g.moveTo(ex + Math.cos(t) * r, ey + Math.sin(t) * r); for (let j = 0; j < 7; j++) { t += spread(0.10); r -= er * 0.045; g.lineTo(ex + Math.cos(t) * r, ey + Math.sin(t) * r); } g.stroke(); }
  g.globalAlpha = 1; g.filter = `blur(${er * 0.012}px)`;
  disc(iris, 'rgb(44,44,34)');
  disc(iris * 0.93, ring(iris * 0.30, iris, [[0, 'rgb(138,92,48)'], [0.30, 'rgb(136,106,62)'], [0.62, 'rgb(98,106,76)'], [0.86, 'rgb(64,76,62)'], [1, 'rgb(34,38,34)']]));
  g.filter = 'none';
  for (let i = 0; i < 420; i++) { const t = rnd() * 6.283, r0 = iris * (0.36 + rnd() * 0.16), r1 = iris * (0.66 + rnd() * 0.26), low = 0.5 + 0.5 * Math.sin(t); g.strokeStyle = ['rgb(214,190,120)', 'rgb(58,54,34)', 'rgb(176,178,122)'][i % 3]; g.globalAlpha = (i % 3 === 1 ? 0.22 : 0.12 + 0.26 * low) * (0.5 + rnd() * 0.5); g.lineWidth = 1 + rnd() * 1.6; g.beginPath(); g.moveTo(ex + Math.cos(t) * r0, ey + Math.sin(t) * r0); g.lineTo(ex + Math.cos(t + spread(0.05)) * r1, ey + Math.sin(t + spread(0.05)) * r1); g.stroke(); }
  g.globalAlpha = 1;
  const glow = g.createRadialGradient(ex, ey + iris * 0.55, 0, ex, ey + iris * 0.55, iris * 0.62); glow.addColorStop(0, 'rgba(214,190,134,0.34)'); glow.addColorStop(1, 'rgba(226,206,140,0)'); g.fillStyle = glow; g.beginPath(); g.arc(ex, ey, iris * 0.90, 0, 7); g.fill();
  const lid = g.createLinearGradient(0, ey - iris, 0, ey + iris * 0.1); lid.addColorStop(0, 'rgba(14,10,8,0.62)'); lid.addColorStop(1, 'rgba(14,10,8,0)'); g.fillStyle = lid; g.beginPath(); g.arc(ex, ey, iris, 0, 7); g.fill();
  g.filter = `blur(${er * 0.010}px)`; disc(iris * 0.375, 'rgb(10,8,8)');
  g.filter = `blur(${er * 0.014}px)`; g.fillStyle = 'rgba(255,252,246,0.95)'; g.beginPath(); g.ellipse(ex - iris * 0.30, ey - iris * 0.36, iris * 0.135, iris * 0.165, 0.3, 0, 7); g.fill();
  g.fillStyle = 'rgba(255,248,236,0.34)'; g.beginPath(); g.ellipse(ex + iris * 0.34, ey + iris * 0.40, iris * 0.10, iris * 0.07, 0.6, 0, 7); g.fill();
  g.restore();
  return canvas;
}
if (typeof module !== 'undefined') module.exports = { paintLady };
