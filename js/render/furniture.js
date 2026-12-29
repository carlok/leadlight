'use strict';

/* The furniture of the hall, turned and joined from a few plain shapes. She stands 1.30 tall, so a
 * table is 0.60 high here. Each piece is made round its own middle, front towards +z, and must stay
 * inside the footprint that js/game/furniture.js gives it. */

/* A pen that draws one piece at its place in the hall */
function pieceAt(b, x, y, z, turn = 0) {
  const at = new THREE.Vector3(x, y, z), about = new THREE.Vector3(0, 1, 0);
  const add = (material, geometry, px = 0, py = 0, pz = 0, rx = 0, ry = 0, rz = 0, s = 1) => {
    const local = new THREE.Matrix4().compose(new THREE.Vector3(px, py, pz), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(s, s, s));
    b.add(material, (geometry.index ? geometry.toNonIndexed() : geometry.clone()).applyMatrix4(local), x, y, z, 0, turn);
  };
  add.point = (px, py, pz) => new THREE.Vector3(px, py, pz).applyAxisAngle(about, turn).add(at).toArray();
  return add;
}
const V3s = pts => pts.map(p => new THREE.Vector3(...p));

/* A candlestick with its candle; the flame is drawn with the others of the level */
function candlestick(add, M, wicks, x, y, z, high, seed) {
  add(M.brass, lathe([[0.0001, 0], [0.050, 0], [0.050, 0.008], [0.018, 0.020], [0.010, 0.034], [0.010, high * 0.45], [0.018, high * 0.50], [0.010, high * 0.55], [0.009, high - 0.012], [0.028, high - 0.004], [0.028, high], [0.0001, high]], 16), x, y, z);
  const wax = 0.075 + 0.03 * ((seed * 0.618) % 1);
  add(M.wax, candleGeometry(0.0125, wax, seed + 60), x, y + high, z);
  wicks.push([...add.point(x, y + high + wax + 0.010, z), 0.023]);
}

/* A cloth over a table: flat on top, hanging in soft folds past both ends */
function runner(long, wide, drop, out = 0.012) {
  const g = new THREE.PlaneGeometry(1, 1, 56, 14), p = g.attributes.position, all = long + 2 * drop;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) * all, v = p.getY(i) * wide, over = Math.max(0, Math.abs(u) - long / 2), side = Math.sign(u);
    const fold = Math.min(1, over / drop) * 0.012 * Math.sin(v / wide * 19 + side);
    p.setXYZ(i, side * Math.min(Math.abs(u), long / 2 + out) + side * fold, -Math.max(0, over - out), -v * (1 - 0.05 * Math.min(1, over / drop)));
  }
  g.computeVertexNormals();
  return g;
}

const GOBLET = [[0.0001, 0], [0.024, 0], [0.024, 0.004], [0.006, 0.012], [0.005, 0.034], [0.012, 0.040], [0.023, 0.058], [0.025, 0.082], [0.022, 0.082], [0.019, 0.058], [0.0001, 0.046]];
const JUG = [[0.0001, 0], [0.036, 0], [0.040, 0.008], [0.054, 0.050], [0.050, 0.090], [0.027, 0.128], [0.026, 0.150], [0.034, 0.168], [0.030, 0.168], [0.021, 0.148], [0.0001, 0.140]];
const BOWL = [[0.0001, 0], [0.030, 0], [0.032, 0.008], [0.066, 0.030], [0.080, 0.050], [0.075, 0.050], [0.060, 0.032], [0.0001, 0.014]];
const PLATE = [[0.0001, 0], [0.045, 0], [0.066, 0.008], [0.064, 0.011], [0.043, 0.005], [0.0001, 0.005]];

const PIECES = {
  /* A trestle table laid for supper. long and wide are half its sides. */
  table(add, M, wicks, seed, [long, wide] = FURNITURE.table.half) {
    const H = 0.60, w = wide - 0.01, plank = 2 * w / 3;
    for (let i = -1; i <= 1; i++) add(M.oak, chamferBox(2 * long - 0.02 - 0.02 * Math.abs(i), 0.034, plank - 0.004, 0.006), 0.004 * i, H - 0.017, i * plank);
    const feet = long > 1.2 ? [-0.74, 0, 0.74] : [-0.66, 0.66];
    for (const f of feet) {
      const x = f * long;
      add(M.oak, chamferBox(0.060, 0.050, 2 * w - 0.10, 0.010), x, H - 0.060, 0);
      add(M.oak, chamferBox(0.075, 0.045, 2 * w - 0.04, 0.012), x, 0.0225, 0);
      for (const s of [-1, 1]) add(M.oak, chamferBox(0.048, 0.52, 0.062, 0.010), x, 0.295, s * w * 0.43, s * 0.23);
      add(M.oak, chamferBox(0.040, 0.060, w * 1.0, 0.010), x, 0.25, 0);
    }
    const reach = feet[feet.length - 1] * long;
    add(M.oak, chamferBox(2 * reach + 0.20, 0.060, 0.032, 0.008), 0, 0.25, 0);
    for (const s of [-1, 1]) add(M.oak, chamferBox(0.018, 0.10, 0.018, 0.003), s * (reach + 0.045), 0.25, 0);

    add(M.linen, runner(2 * long - 0.01, w * 0.86, 0.15), 0, H + 0.004, 0);
    for (const s of [-1, 1]) for (const e of [0.085, 0.105]) add(M.gold, new THREE.PlaneGeometry(w * 0.84, 0.007), s * (long + 0.021), H - e, 0, 0, s * Math.PI / 2);
    const on = H + 0.006, n = Math.max(1, Math.round(long / 0.95));
    for (let i = 0; i < n; i++) {
      const c = (i - (n - 1) / 2) * 1.8 * long / n + (n > 1 ? 0.05 * ((i * 7 + seed) % 3 - 1) : 0);
      candlestick(add, M, wicks, c + 0.05, on, -0.03, 0.17, seed * 5 + i);
      candlestick(add, M, wicks, c - 0.10, on, 0.05, 0.12, seed * 5 + i + 9);
      add(M.pewter, lathe(JUG, 20), c - 0.40, on, -0.08);
      add(M.pewter, tubeThrough(V3s([[-0.028, 0.150, 0], [-0.070, 0.145, 0], [-0.078, 0.095, 0], [-0.050, 0.055, 0]]), 0.0055, 14, 6), c - 0.40, on, -0.08);
      add(M.pewter, lathe(BOWL, 22), c + 0.36, on, -0.06);
      for (let k = 0; k < 6; k++) {
        const a = k / 5 * Math.PI * 2, r = k < 5 ? 0.038 : 0;
        add(M.apple, new THREE.SphereGeometry(0.024, 12, 9), c + 0.36 + Math.cos(a) * r, on + (k < 5 ? 0.046 : 0.074), -0.06 + Math.sin(a) * r);
      }
      for (const [px, pz, bread] of [[-0.24, 0.17, 1], [0.24, 0.17, 0], [-0.62, 0.13, 0], [0.60, 0.13, 1]]) {
        if (Math.abs(px) > long / n - 0.12) continue;
        const z = pz * w / 0.33;
        add(M.pewter, lathe(PLATE, 22), c + px, on, z);
        add(M.pewter, lathe(GOBLET, 16), c + px + 0.10, on, z - 0.055);
        if (bread) for (const [bx, s] of [[-0.018, 1], [0.030, 0.8]]) { const loaf = new THREE.SphereGeometry(0.030, 14, 10); loaf.scale(1.15, 0.72, 0.85); add(M.bread, loaf, c + px + bx, on + 0.022, z + bx * 0.4, 0, 0.6, 0, s); }
      }
    }
  },

  /* A lady's chair: carved back with a pointed head, open arms, velvet to sit on */
  armchair(add, M) {
    const X = 0.262, back = -0.250, front = 0.250;
    for (const s of [-1, 1]) {
      add(M.oak, chamferBox(0.046, 0.93, 0.046, 0.009), s * X, 0.465, back);
      add(M.oak, chamferBox(0.046, 0.52, 0.046, 0.009), s * X, 0.260, front);
      add(M.gold, lathe([[0.0001, 0], [0.020, 0], [0.020, 0.008], [0.010, 0.016], [0.021, 0.034], [0.018, 0.050], [0.0001, 0.066]], 14), s * X, 0.93, back);
      add(M.oak, tubeThrough(V3s([[0, 0.60, back], [0, 0.585, -0.10], [0, 0.545, 0.10], [0, 0.548, 0.225], [0, 0.520, 0.268]]), 0.024, 22, 8), s * X, 0, 0);
      add(M.oak, new THREE.CylinderGeometry(0.030, 0.030, 0.052, 16), s * X, 0.522, 0.255, 0, 0, Math.PI / 2);
      add(M.oak, chamferBox(0.026, 0.17, 0.46, 0.006), s * X, 0.225, 0);
      add(M.oak, chamferBox(0.034, 0.030, 0.46, 0.008), s * X, 0.035, 0);
    }
    for (const z of [back, front]) add(M.oak, chamferBox(0.48, 0.17, 0.026, 0.006), 0, 0.225, z);
    add(M.oak, chamferBox(0.55, 0.034, 0.53, 0.010), 0, 0.322, 0);
    // A little arcade under the seat
    for (let i = 0; i < 4; i++) {
      const c = -0.177 + i * 0.118, arch = [];
      for (let k = -6; k <= 6; k++) arch.push([c + 0.045 * k / 6, 0.215 + 0.060 * pointedArch(Math.abs(k / 6)), 0]);
      add(M.oak, tubeThrough(V3s([[c - 0.045, 0.155, 0], ...arch, [c + 0.045, 0.155, 0]]), 0.0065, 26, 6), 0, 0, front + 0.014);
    }
    // The back, with an arch and a quatrefoil
    const head = archOutline(0.238, 0.34, 0.78, 1.02, 12);
    add(M.oak, new THREE.ExtrudeGeometry(new THREE.Shape(head.map(p => new THREE.Vector2(...p))), { depth: 0.022, bevelEnabled: true, bevelThickness: 0.005, bevelSize: 0.005, bevelSegments: 1 }), 0, 0, back - 0.012);
    add(M.oak, mouldingRing(head, -0.030, 0.004, 0.022, 0.006), 0, 0, back + 0.012);
    for (let i = 0; i < 4; i++) { const a = (i + 0.5) / 4 * Math.PI * 2; add(M.gold, new THREE.TorusGeometry(0.026, 0.0055, 8, 22), Math.cos(a) * 0.027, 0.865 + Math.sin(a) * 0.027, back + 0.020); }
    const pad = (w, h, d) => { const g = new THREE.SphereGeometry(1, 30, 20), p = g.attributes.position, sq = (v, k) => Math.sign(v) * Math.pow(Math.abs(v), k); for (let i = 0; i < p.count; i++) p.setXYZ(i, sq(p.getX(i), 0.42) * w / 2, sq(p.getY(i), 0.80) * h / 2, sq(p.getZ(i), 0.42) * d / 2); g.computeVertexNormals(); return g; };
    add(M.velvet, pad(0.47, 0.085, 0.45), 0, 0.378, 0.010);
    add(M.velvet, pad(0.38, 0.36, 0.055), 0, 0.605, back + 0.030, -0.03);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(M.gold, new THREE.SphereGeometry(0.011, 10, 8), sx * 0.222, 0.378, 0.010 + sz * 0.212);
  },

  /* A chest for linen: a rounded lid, iron straps, a lock */
  chest(add, M) {
    const L = 0.435, D = 0.225, y0 = 0.045, y1 = 0.285, rise = 0.095;
    const lid = (l, r, grow) => {
      const s = new THREE.Shape();
      s.moveTo(-D - grow, 0);
      for (let i = 0; i <= 18; i++) { const a = Math.PI * (1 - i / 18); s.lineTo(Math.cos(a) * (D + grow), 0.022 + Math.sin(a) * (r + grow)); }
      s.lineTo(D + grow, 0);
      const g = new THREE.ExtrudeGeometry(s, { depth: l, bevelEnabled: false, curveSegments: 1 });
      g.translate(0, 0, -l / 2); g.rotateY(Math.PI / 2);
      return g;
    };
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(M.oak, chamferBox(0.075, 0.06, 0.075, 0.010), sx * (L - 0.05), 0.03, sz * (D - 0.05));
    for (let i = 0; i < 3; i++) for (const sz of [-1, 1]) add(M.oak, chamferBox(2 * L, 0.078, 0.030, 0.007), 0, y0 + 0.040 + i * 0.080, sz * (D - 0.015));
    for (const sx of [-1, 1]) add(M.oak, chamferBox(0.030, y1 - y0, 2 * D - 0.03, 0.007), sx * (L - 0.015), (y0 + y1) / 2, 0);
    add(M.oak, chamferBox(2 * L - 0.04, 0.02, 2 * D - 0.04, 0.004), 0, y0 + 0.01, 0);
    add(M.oak, lid(2 * L + 0.02, rise, 0.004), 0, y1 + 0.004, 0);
    for (const x of [-0.30, 0, 0.30]) {
      add(M.iron, lid(0.042, rise, 0.011), x, y1 + 0.004, 0);
      for (const sz of [-1, 1]) {
        add(M.iron, chamferBox(0.042, y1 - y0, 0.008, 0.002), x, (y0 + y1) / 2, sz * (D + 0.003));
        for (const y of [0.085, 0.165, 0.245]) add(M.iron, new THREE.SphereGeometry(0.0085, 8, 6), x, y, sz * (D + 0.008));
      }
      for (let k = 1; k < 6; k++) { const a = Math.PI * k / 6; add(M.iron, new THREE.SphereGeometry(0.0085, 8, 6), x, y1 + 0.026 + Math.sin(a) * (rise + 0.012), Math.cos(a) * (D + 0.012)); }
    }
    add(M.brass, chamferBox(0.090, 0.100, 0.010, 0.003), 0, 0.235, D + 0.010);
    add(M.wick, chamferBox(0.010, 0.026, 0.004, 0.001), 0, 0.222, D + 0.016);
    add(M.brass, new THREE.TorusGeometry(0.024, 0.0055, 8, 20), 0, 0.272, D + 0.018);
    for (const sx of [-1, 1]) { add(M.iron, new THREE.TorusGeometry(0.042, 0.0065, 8, 22, Math.PI), sx * (L + 0.010), 0.185, 0, Math.PI, Math.PI / 2); add(M.iron, chamferBox(0.008, 0.028, 0.110, 0.002), sx * (L + 0.003), 0.190, 0); }
  },

  /* A small round table with a game of chess left standing */
  chess(add, M) {
    const H = 0.52, sq = 0.050, on = H + 0.013;
    add(M.oak, lathe([[0.0001, H - 0.034], [0.285, H - 0.034], [0.318, H - 0.022], [0.324, H - 0.008], [0.314, H], [0.0001, H]], 48));
    add(M.oak, lathe([[0.075, 0.10], [0.060, 0.13], [0.034, 0.16], [0.030, 0.24], [0.050, 0.28], [0.055, 0.31], [0.034, 0.35], [0.028, 0.43], [0.060, 0.470], [0.120, H - 0.034]], 24));
    for (let i = 0; i < 3; i++) {
      const a = i / 3 * Math.PI * 2 + 0.5, c = Math.cos(a), s = Math.sin(a);
      add(M.oak, tubeThrough(V3s([[c * 0.03, 0.150, s * 0.03], [c * 0.13, 0.135, s * 0.13], [c * 0.21, 0.050, s * 0.21], [c * 0.275, 0.028, s * 0.275]]), 0.026, 20, 8));
      add(M.oak, new THREE.SphereGeometry(0.030, 14, 10), c * 0.275, 0.030, s * 0.275);
    }
    add(M.wick, chamferBox(sq * 8 + 0.034, 0.012, sq * 8 + 0.034, 0.003), 0, H + 0.006, 0);
    for (let i = 0; i < 8; i++) for (let k = i % 2; k < 8; k += 2) add(M.linen, new THREE.PlaneGeometry(sq * 0.98, sq * 0.98), (i - 3.5) * sq, on, (k - 3.5) * sq, -Math.PI / 2);
    const man = (h, r, top) => lathe([[0.0001, 0], [r, 0], [r, h * 0.10], [r * 0.52, h * 0.24], [r * 0.38, h * 0.62], [r * 0.66, h * 0.68], [r * 0.40, h * 0.74], [r * top, h * 0.86], [r * top * 0.7, h * 0.97], [0.0001, h]], 10);
    const pawn = man(0.036, 0.014, 0.62), piece = man(0.054, 0.016, 0.66), royal = man(0.074, 0.018, 0.80);
    const game = [[0, 0, 1], [1, 2, 1], [3, 0, 2], [4, 0, 2], [6, 0, 1], [7, 0, 1], [0, 1, 0], [1, 1, 0], [2, 3, 0], [4, 3, 0], [5, 1, 0], [7, 2, 0]];
    for (const [side, m] of [[1, M.linen], [-1, M.wick]]) for (const [x, z, kind] of game) add(m, [pawn, piece, royal][kind], ((side > 0 ? x : 7 - (x * 3 + 1) % 8) - 3.5) * sq, on + 0.001, side * (3.5 - z) * sq);
  },

  /* A gothic harp, the instrument of the music */
  harp(add, M) {
    const at = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k), low = [0.120, 0.075], high = [-0.255, 0.850];
    add(M.oak, chamferBox(0.34, 0.040, 0.30, 0.012), 0.03, 0.020, 0);
    add(M.oak, chamferBox(0.20, 0.050, 0.15, 0.014), 0.09, 0.060, 0);
    // The sound box: a wedge, wide at the foot
    const long = Math.hypot(high[0] - low[0], high[1] - low[1]), tilt = Math.atan2(low[0] - high[0], high[1] - low[1]);
    const box = new THREE.CylinderGeometry(0.040, 0.092, long, 18, 1), bp = box.attributes.position;
    for (let i = 0; i < bp.count; i++) bp.setX(i, bp.getX(i) > 0 ? bp.getX(i) * 0.25 : bp.getX(i) * 0.9);     // flat where the strings start
    box.computeVertexNormals();
    add(M.oak, box, (low[0] + high[0]) / 2 - 0.02, (low[1] + high[1]) / 2, 0, 0, 0, tilt);
    const neck = new THREE.CatmullRomCurve3(V3s([[-0.262, 0.870, 0], [-0.180, 0.905, 0], [-0.060, 0.850, 0], [0.070, 0.835, 0], [0.190, 0.930, 0], [0.285, 1.020, 0]]));
    add(M.oak, new THREE.TubeGeometry(neck, 40, 0.026, 10, false));
    add(M.oak, tubeThrough(V3s([[0.150, 0.080, 0], [0.235, 0.30, 0], [0.280, 0.60, 0], [0.292, 0.86, 0], [0.285, 1.015, 0]]), 0.024, 36, 10));
    for (const [x, y, r] of [[0.292, 1.030, 0.036], [-0.265, 0.872, 0.031]]) add(M.gold, new THREE.SphereGeometry(r, 16, 12), x, y, 0);
    for (const y of [0.34, 0.60, 0.86]) add(M.gold, new THREE.TorusGeometry(0.026, 0.006, 8, 20), 0.150 + 0.142 * Math.sin(Math.min(1, y / 0.86) * Math.PI / 2), y, 0, Math.PI / 2);
    for (let i = 0; i < 17; i++) {
      const k = (i + 0.7) / 17.5, top = neck.getPoint(0.10 + 0.76 * k), foot = at(high, low, 0.10 + 0.84 * k), dx = top.x - foot[0], dy = top.y - foot[1];
      add(M.brass, new THREE.CylinderGeometry(0.0016, 0.0016, Math.hypot(dx, dy), 4), (top.x + foot[0]) / 2, (top.y + foot[1]) / 2, 0, 0, 0, -Math.atan2(dx, dy));
      add(M.brass, new THREE.SphereGeometry(0.0055, 8, 6), top.x, top.y, 0.026);
    }
  },

  stool(add, M) {
    add(M.oak, lathe([[0.0001, 0.285], [0.150, 0.285], [0.163, 0.296], [0.163, 0.310], [0.152, 0.318], [0.0001, 0.318]], 30));
    add(M.velvet, lathe([[0.146, 0.316], [0.152, 0.330], [0.138, 0.350], [0.080, 0.362], [0.0001, 0.365]], 30));
    for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2; add(M.oak, tubeThrough(V3s([[Math.cos(a) * 0.095, 0.290, Math.sin(a) * 0.095], [Math.cos(a) * 0.118, 0.15, Math.sin(a) * 0.118], [Math.cos(a) * 0.145, 0.0, Math.sin(a) * 0.145]]), 0.016, 8, 8)); }
  },

  /* A long bench, for the tables down the hall */
  bench(add, M, wicks, seed, [long, wide]) {
    add(M.oak, chamferBox(2 * long, 0.036, 2 * wide, 0.009), 0, 0.342, 0);
    for (const x of [-0.8, 0, 0.8]) for (const s of [-1, 1]) add(M.oak, chamferBox(0.050, 0.34, 0.042, 0.008), x * long, 0.165, s * wide * 0.62, s * -0.16);
    add(M.oak, chamferBox(1.6 * long, 0.040, 0.026, 0.006), 0, 0.17, 0);
  },
};

/* A wide hearth against the west wall, where the hall has always been warmest */
const HEARTH = { x: -7.28, y: NAVE.low, z: NAVE.z0 + NAVE.bay * 3.5 };
function buildHearth(b, M, wicks) {
  const add = pieceAt(b, -NAVE.half - 0.34, HEARTH.y, HEARTH.z, Math.PI / 2);        // +z now points into the hall
  const wide = 0.86, deep = 1.02, lintel = 1.36;
  add(M.dressed, chamferBox(2.5, 0.09, 1.55, 0.02), 0, 0.045, 0.76);
  add(M.wick, chamferBox(2 * wide + 0.1, 1.5, 0.16, 0.01), 0, 0.80, 0.40);
  for (const s of [-1, 1]) {
    add(M.dressed, chamferBox(0.26, lintel, deep - 0.30, 0.03), s * (wide + 0.13), lintel / 2 + 0.05, (deep - 0.30) / 2 + 0.02);
    add(M.dressed, lathe([[0.115, 0], [0.115, 0.06], [0.085, 0.10], [0.095, 0.13], [0.066, 0.17], [0.066, 0.98], [0.080, 1.00], [0.068, 1.03], [0.115, 1.13], [0.115, 1.17]], 18), s * (wide + 0.13), 0.09, deep - 0.13);
    add(M.dressed, chamferBox(0.30, 0.14, 0.42, 0.025), s * (wide + 0.13), lintel - 0.03, deep - 0.20);
  }
  add(M.dressed, chamferBox(2.42, 0.30, 0.98, 0.035), 0, lintel + 0.19, deep / 2 + 0.05);
  add(M.dressed, chamferBox(2.58, 0.07, 1.10, 0.02), 0, lintel + 0.37, deep / 2 + 0.05);
  // Three shields on the lintel, and the hood that narrows up to the wall
  for (const x of [-0.72, 0, 0.72]) {
    const s = new THREE.Shape(); s.moveTo(-0.085, 0.10); s.lineTo(0.085, 0.10); s.quadraticCurveTo(0.09, -0.05, 0, -0.12); s.quadraticCurveTo(-0.09, -0.05, -0.085, 0.10);
    add(x ? M.velvet : M.gold, new THREE.ExtrudeGeometry(s, { depth: 0.016, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.006, bevelSegments: 1 }), x, lintel + 0.195, deep + 0.045);
  }
  const hood = new THREE.CylinderGeometry(0.5, 1, 2.6, 4, 6).toNonIndexed(), p = hood.attributes.position;
  hood.rotateY(Math.PI / 4);
  for (let i = 0; i < p.count; i++) { const k = p.getY(i) / 2.6 + 0.5; p.setXYZ(i, p.getX(i) * Math.SQRT2 * 1.17, p.getY(i), (p.getZ(i) * Math.SQRT2 + (1 - 0.5 * k)) * 0.53); }
  hood.computeVertexNormals();
  add(M.ashlar, hood, 0, lintel + 0.40 + 1.3, 0);
  add(M.dressed, chamferBox(1.30, 0.09, 0.66, 0.02), 0, lintel + 3.03, 0.30);
  // Fire dogs, logs and flames
  for (const s of [-1, 1]) {
    add(M.iron, lathe([[0.05, 0], [0.05, 0.02], [0.018, 0.05], [0.014, 0.36], [0.032, 0.39], [0.032, 0.43], [0.0001, 0.46]], 12), s * 0.46, 0.09, 0.80);
    add(M.iron, chamferBox(0.03, 0.03, 0.50, 0.006), s * 0.46, 0.21, 0.58);
  }
  for (const [x, y, z, a, r] of [[0, 0.27, 0.68, 0.06, 0.075], [0.03, 0.27, 0.50, -0.09, 0.080], [-0.04, 0.39, 0.59, 0.16, 0.066]]) add(M.char, new THREE.CylinderGeometry(r, r * 1.06, 1.12, 11), x, y, z, 0, a, Math.PI / 2);
  const rnd = seeded(77);
  for (let i = 0; i < 26; i++) add(M.ember, new THREE.IcosahedronGeometry(0.022 + 0.030 * rnd(), 0), (rnd() - 0.5) * 0.92, 0.10 + 0.10 * rnd(), 0.50 + 0.26 * rnd(), rnd() * 3, rnd() * 3);
  for (let i = 0; i < 22; i++) {
    const x = (rnd() + rnd() - 1) * 0.46, k = 1 - Math.abs(x) * 1.7;
    wicks.push([...add.point(x, 0.20 + 0.22 * rnd(), 0.52 + 0.18 * rnd()), 0.045 + 0.10 * k * (0.35 + 0.65 * rnd())]);
  }
}

/* The hall below the steps: long tables with their benches, an aisle between them, and the hearth */
function furnishHall(b, M, wicks) {
  for (const side of [-1, 1]) for (let i = 0; i < 3; i++) {
    const z = 13.6 + i * 3.15, x = side * 3.7, half = [1.36, 0.36];
    PIECES.table(pieceAt(b, x, NAVE.low, z, side * Math.PI / 2), M, wicks, i * 2 + side + 3, half);
    for (const s of [-1, 1]) PIECES.bench(pieceAt(b, x + s * 0.66, NAVE.low, z, Math.PI / 2), M, wicks, 0, [1.25, 0.13]);
    PIECES.armchair(pieceAt(b, side * 6.2, NAVE.low, z + 1.5, -side * Math.PI / 2), M);
  }
  buildHearth(b, M, wicks);
}

function furnishLevel(b, M, wicks, things) {
  things.forEach((t, i) => PIECES[t.kind](pieceAt(b, t.x - 8, 0, t.y, (t.turn || 0) * Math.PI / 180), M, wicks, i + 1));
}
