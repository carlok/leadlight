'use strict';

/* The girl's body, piece by piece. Sizes are world units: she stands 1.30 tall.
 * The head is modelled in units of its own height (0.2) and scaled down. */

const HEAD = 0.2;
const EYE = { x: 0.142, y: 0.0, z: 0.244, r: 0.077 };
const EYE_HEIGHT = 1.20;

function headSdf(x, y, z) {
  const a = Math.abs(x);
  let d = ell(a, y, z, 0, 0.115, -0.07, 0.326, 0.385, 0.405);                  // cranium
  d = join(d, ell(a, y, z, 0, 0.13, 0.09, 0.258, 0.27, 0.290), 0.09);          // forehead
  d = join(d, ell(a, y, z, 0, -0.08, 0.09, 0.246, 0.31, 0.268), 0.08);         // middle of the face
  d = join(d, limb(a, y, z, 0.158, -0.200, 0.01, 0.036, -0.388, 0.252, 0.080, 0.056), 0.11);   // jaw
  d = join(d, ell(a, y, z, 0, -0.398, 0.284, 0.050, 0.048, 0.056), 0.06);      // chin
  d = join(d, ell(a, y, z, 0.168, -0.092, 0.214, 0.084, 0.064, 0.076), 0.09);  // cheekbone
  d = join(d, ell(a, y, z, 0.112, -0.200, 0.228, 0.104, 0.112, 0.084), 0.09);  // cheek
  d = join(d, ell(a, y, z, 0.120, 0.105, 0.262, 0.110, 0.030, 0.070), 0.06);   // brow
  d = carve(d, ell(a, y, z, 0.142, 0.026, 0.350, 0.088, 0.042, 0.054), 0.045);  // eye socket
  d = carve(d, ell(a, y, z, EYE.x, EYE.y, EYE.z + 0.02, 0.072, 0.040, 0.085), 0.012);
  // Nose: bridge, tip, wings
  d = join(d, limb(a, y, z, 0, 0.050, 0.336, 0, -0.128, 0.404, 0.019, 0.026), 0.042);
  d = join(d, ell(a, y, z, 0, -0.140, 0.415, 0.028, 0.025, 0.029), 0.022);
  d = join(d, ell(a, y, z, 0.031, -0.156, 0.386, 0.018, 0.017, 0.026), 0.017);
  // Mouth
  d = join(d, ell(a, y, z, 0, -0.264, 0.270, 0.100, 0.094, 0.090), 0.07);
  d = join(d, ell(a, y, z, 0.022, -0.262, 0.350, 0.044, 0.016, 0.027), 0.016);
  d = join(d, ell(a, y, z, 0, -0.296, 0.347, 0.043, 0.020, 0.032), 0.013);
  d = carve(d, ell(a, y, z, 0, -0.338, 0.384, 0.056, 0.013, 0.028), 0.035);
  d = carve(d, ell(a, y, z, 0, -0.216, 0.400, 0.009, 0.024, 0.021), 0.018);    // groove above the lip
  // Ear, mostly under the hair
  let e = ell(a, y, z, 0.318, -0.045, -0.035, 0.026, 0.098, 0.056);
  e = carve(e, ell(a, y, z, 0.346, -0.030, -0.020, 0.018, 0.062, 0.034), 0.014);
  return join(d, e, 0.02);
}

function torsoSdf(x, y, z) {
  const a = Math.abs(x);
  let d = ell(a, y, z, 0, 0.950, -0.004, 0.103, 0.115, 0.066);                 // ribs
  d = join(d, ell(a, y, z, 0.040, 0.928, 0.026, 0.048, 0.050, 0.040), 0.045);
  d = join(d, ell(a, y, z, 0, 0.815, 0.000, 0.080, 0.110, 0.058), 0.05);       // waist
  d = join(d, ell(a, y, z, 0, 0.700, -0.006, 0.108, 0.090, 0.080), 0.06);      // hips
  d = join(d, limb(a, y, z, 0.012, 1.036, -0.016, 0.116, 1.000, -0.012, 0.027, 0.034), 0.040);  // shoulders
  d = join(d, limb(a, y, z, 0.016, 1.022, 0.020, 0.090, 1.026, 0.012, 0.008, 0.008), 0.020);    // collarbone
  return join(d, limb(a, y, z, 0, 1.00, -0.014, 0, 1.125, 0.002, 0.0295, 0.0258), 0.036);        // neck
}

/* A right hand hanging from the wrist: fingers down, palm facing -x. */
function handSdf(x, y, z) {
  let d = ell(x, y, z, 0, -0.031, 0.001, 0.0100, 0.036, 0.0200);
  d = join(d, limb(x, y, z, 0, 0.022, 0, 0, -0.008, 0, 0.0140, 0.0125), 0.014);
  for (let i = 0; i < 4; i++) {
    const w = 0.0155 - i * 0.0101, len = [0.046, 0.052, 0.048, 0.037][i], y0 = -0.056 + [0, -0.002, 0, 0.005][i];
    const c = 0.22 + i * 0.07;           // each finger curls a little more than the last
    const x1 = -Math.sin(c) * len * 0.45, y1 = y0 - Math.cos(c) * len * 0.45;
    const x2 = x1 - Math.sin(c * 2.3) * len * 0.33, y2 = y1 - Math.cos(c * 2.3) * len * 0.33;
    const x3 = x2 - Math.sin(c * 3.2) * len * 0.22, y3 = y2 - Math.cos(c * 3.2) * len * 0.22;
    let f = limb(x, y, z, 0, y0 + 0.012, w * 0.92, x1, y1, w, 0.0062, 0.0055);
    f = Math.min(f, limb(x, y, z, x1, y1, w, x2, y2, w * 1.02, 0.0055, 0.0049));
    f = Math.min(f, limb(x, y, z, x2, y2, w * 1.02, x3, y3, w * 1.02, 0.0049, 0.0040));
    d = join(d, f, 0.005);
  }
  let t = limb(x, y, z, -0.002, -0.014, 0.012, -0.009, -0.036, 0.0255, 0.0085, 0.0070);
  t = Math.min(t, limb(x, y, z, -0.009, -0.036, 0.0255, -0.013, -0.057, 0.0260, 0.0070, 0.0050));
  return join(d, t, 0.007);
}

/* One eyelid: part of a sphere just outside the eyeball, cut along the lash line.
 * open runs from 0 (shut) to 1. */
function shapeLid(grid, upper, open, side) {
  const R = EYE.r * (upper ? 1.075 : 1.028), half = 1.06, slant = 0.095;
  for (let j = 0; j <= grid.rows; j++) for (let i = 0; i <= grid.cols; i++) {
    const u = i / grid.cols * 2 - 1, v = j / grid.rows, bow = Math.pow(Math.max(0, Math.cos(u * Math.PI / 2)), upper ? 0.72 : 0.85);
    const rim = upper ? (-0.20 + 0.72 * open) * bow : -0.27 * bow;
    const far = upper ? 1.35 : -1.25;
    const lift = rim + (far - rim) * Math.max(0, v - 0.08) / 0.92, turn = u * half * (1 - 0.10 * v);
    const r = R * (j === 0 ? 0.945 : 1);
    let x = Math.sin(turn) * Math.cos(lift), y = Math.sin(lift);
    const z = Math.cos(turn) * Math.cos(lift), c = Math.cos(slant), s = Math.sin(slant);
    [x, y] = [x * c - y * s, x * s + y * c];             // outer corner a touch higher
    const k = upper ? i : grid.cols - i;
    grid.set(side > 0 ? k : grid.cols - k, j, side * x * r, y * r, z * r);
  }
  return grid.finish();
}

/* Lashes: little tapering blades along the rim. */
function shapeLashes(geometry, open, side) {
  const p = geometry.attributes.position, R = EYE.r * 1.085, n = p.count / 3;
  for (let i = 0; i < n; i++) {
    const u = (i + 0.5) / n * 2 - 1, bow = Math.pow(Math.max(0, Math.cos(u * Math.PI / 2)), 0.72);
    const lift = (-0.20 + 0.72 * open) * bow, len = 0.021 * (0.45 + 0.55 * (u + 1) / 2) * (0.80 + 0.30 * Math.sin(i * 2.4)), wide = 0.0021;
    const at = (turn, up, r) => {
      const x = Math.sin(turn) * Math.cos(up), y = Math.sin(up), c = Math.cos(0.095), s = Math.sin(0.095);
      return [side * (x * c - y * s) * r, (x * s + y * c) * r, Math.cos(turn) * Math.cos(up) * r];
    };
    const t = u * 1.06, a = at(t - wide / R, lift, R), b = at(t + wide / R, lift, R), c = at(t + u * 0.10 + 0.05, lift + 0.05 + 0.14 * open, R + len);
    p.setXYZ(i * 3, ...a); p.setXYZ(i * 3 + 1, ...b); p.setXYZ(i * 3 + 2, ...c);
  }
  p.needsUpdate = true;
}

/* Long hair, parted in the middle: about four hundred locks. Each starts on the
 * parting, is combed over the skull and falls behind the shoulder, or in front of it. */
function hairGeometry() {
  const rnd = seeded(4211), SEG = 34, SIDES = 5;
  const pos = [], nor = [], uv = [], aux = [], index = [];
  const C = [0, 0.115, -0.07], R = [0.332, 0.392, 0.412];
  const norm = v => { const l = Math.hypot(...v) || 1; return v.map(q => q / l); };
  const mix = (a, b, t) => a.map((q, i) => q + (b[i] - q) * t);
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

  const lock = (s, t, layer, width, stray) => {
    const pitch = (40 + 119 * Math.pow(t, 0.92)) * Math.PI / 180;
    const from = norm([s * (0.012 + 0.03 * rnd()), Math.sin(pitch), Math.cos(pitch)]);
    const phi = (69 + 108 * t + (rnd() - 0.5) * 9) * Math.PI / 180;
    const to = norm([s * Math.sin(phi), -0.16 - 0.10 * rnd(), Math.cos(phi)]);
    const angle = Math.acos(Math.min(1, from.reduce((q, v, i) => q + v * to[i], 0)));
    const key = [];
    for (let i = 0; i <= 6; i++) {
      const q = i / 6, w0 = Math.sin((1 - q) * angle) / Math.sin(angle), w1 = Math.sin(q * angle) / Math.sin(angle);
      const puff = 1.018 + 0.085 * layer + 0.045 * Math.sin(Math.PI * Math.min(1, q * 1.15)) + stray * rnd() * 0.05;
      key.push(new THREE.Vector3(...[0, 1, 2].map(k => C[k] + (from[k] * w0 + to[k] * w1) * R[k] * puff)));
    }
    // From the ear down it hangs free, clear of neck, shoulders and back
    const e = key[6], ahead = t < 0.17, back = Math.max(0, (t - 0.17) / 0.83), out = 0.03 + 0.10 * layer;
    const width_ = Math.abs(e.x);
    const fall = ahead
      ? [[0.335 + out * 0.4, -0.42, 0.07 + out], [0.375, -0.80, 0.17 + out], [0.400, -1.10, 0.27 + out], [0.375, -1.50, 0.36 + out], [0.350, -1.95 - 0.35 * rnd(), 0.33 + out]]
      : [[width_ * 1.02 + 0.02, -0.42, Math.min(e.z, -0.02) - 0.08 * back], [width_ * 0.95 + 0.06, -0.80, -0.30 - 0.10 * back - out], [width_ * 0.92 + 0.07, -1.15, -0.44 - 0.05 * back - out], [width_ * 0.88 + 0.06, -1.60, -0.47 - 0.04 * back - out], [width_ * 0.80 + 0.05, -2.05 - 0.45 * rnd(), -0.45 - out]];
    const jx = (rnd() - 0.5) * 0.07, jz = (rnd() - 0.5) * 0.05;
    fall.forEach(([x, y, z], i) => key.push(new THREE.Vector3(s * (x + jx * i / 4), y, z + jz * i / 4)));

    const curve = new THREE.CatmullRomCurve3(key), base = pos.length / 3, id = rnd();
    const wave = t * 5.0 + rnd() * 0.7 + (ahead ? 2.0 : 0), freq = 6.2 + rnd() * 1.6, amp = 0.030 + 0.030 * rnd() + stray * 0.02;
    const pts = [];
    for (let j = 0; j <= SEG; j++) {
      const q = j / SEG, p = curve.getPoint(q), loose = Math.max(0, -p.y - 0.05), g = Math.min(1, loose * 1.1);
      pts.push([p.x + s * amp * g * Math.sin(p.y * freq + wave), p.y, p.z + amp * g * Math.cos(p.y * freq * 0.94 + wave * 1.3)]);
    }
    // Comb out the bend where the skull ends and the fall begins
    for (let pass = 0; pass < 46; pass++) for (let j = 2; j < SEG; j++) {
      const near = 0.5 * Math.exp(-(((pts[j][1] + 0.34) / 0.30) ** 2));
      for (let k = 0; k < 3; k++) pts[j][k] += ((pts[j - 1][k] + pts[j + 1][k]) / 2 - pts[j][k]) * near;
    }
    for (let j = 0; j <= SEG; j++) {
      const q = j / SEG, p = pts[j], T = norm([0, 1, 2].map(k => pts[Math.min(SEG, j + 1)][k] - pts[Math.max(0, j - 1)][k]));
      let O = p[1] > -0.25 ? [0, 1, 2].map(k => (p[k] - C[k]) / R[k]) : [p[0], 0, p[2] + 0.06];
      O = norm(O);
      const B = norm(cross(T, O)); O = cross(B, T);
      const w = width * Math.min(1, 0.45 + q * 4) * Math.pow(Math.max(0.03, 1 - q ** 3.2), 0.8);
      for (let c = 0; c <= SIDES; c++) {
        const a = c / SIDES * Math.PI * 2, x = Math.sin(a) * w, y = -Math.cos(a) * w * 0.42;
        const n = norm([0, 1, 2].map(k => B[k] * Math.sin(a) * 0.55 - O[k] * Math.cos(a) * 0.6 + O[k] * 0.55));
        for (let k = 0; k < 3; k++) { pos.push(p[k] + B[k] * x + O[k] * y); nor.push(n[k]); }
        uv.push(id, c / SIDES); aux.push(...T, q);
        if (j < SEG && c < SIDES) {
          const k = base + j * (SIDES + 1) + c, m = k + SIDES + 1;
          index.push(k, m, k + 1, k + 1, m, m + 1);
        }
      }
    }
  };
  for (const s of [-1, 1]) {
    for (let i = 0; i < 84; i++) lock(s, (i + rnd()) / 84, 0, 0.040, 0);         // a full layer against the skull
    for (let i = 0; i < 150; i++) lock(s, (i + rnd()) / 150, 0.30 + 0.60 * rnd(), 0.015 + 0.014 * rnd(), 0);
    for (let i = 0; i < 26; i++) lock(s, rnd(), 1.0, 0.0045, 1);                 // loose hairs catch the light
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('aAux', new THREE.Float32BufferAttribute(aux, 4));
  g.setIndex(index);
  return g;
}

/* The gown from the waist down. Recut every frame round her legs. */
const GOWN_CUT = new THREE.CatmullRomCurve3([       // height, half width, half depth
  [0.812, 0.0825, 0.0610], [0.765, 0.0990, 0.0760], [0.700, 0.1150, 0.0920], [0.600, 0.1290, 0.1100],
  [0.450, 0.1510, 0.1370], [0.280, 0.1830, 0.1730], [0.120, 0.2200, 0.2130], [0.010, 0.2520, 0.2480],
].map(v => new THREE.Vector3(...v)));

class Gown {
  constructor() {
    this.grid = new ClothGrid(132, 38, true);
    this.cut = Array.from({ length: 39 }, (_, j) => GOWN_CUT.getPoint(Math.pow(j / 38, 0.92)));
    this.folds = Array.from({ length: 133 }, (_, i) => {
      const a = i / 132 * Math.PI * 2, s = a * 13 + 1.5 * Math.sin(a * 2 + 0.7) + 0.8 * Math.sin(a * 5 + 2.0);
      return { a, sin: Math.sin(a), cos: Math.cos(a), s };
    });
  }

  /* lag: how far the hem trails (x, z); twist: how far it is behind her turn; legs: foot offsets along z */
  drape(lag, twist, legs, time) {
    const { grid, cut, folds } = this;
    for (let j = 0; j < cut.length; j++) {
      const { x: y, y: rx, z: rz } = cut[j], v = j / (cut.length - 1), low = v * v;
      const deep = 0.0012 + 0.0330 * Math.pow(Math.max(0, v - 0.04) / 0.96, 1.05);
      const reach = Math.max(0, 1 - y / 0.62), turn = twist * low;
      const ct = Math.cos(turn), st = Math.sin(turn);
      for (let i = 0; i < folds.length; i++) {
        const f = folds[i], w = f.s + v * 1.1 * Math.sin(f.a * 3 + 1) + Math.sin(time * 1.3 + f.a * 2) * 0.10 * v;
        const fold = Math.sin(w) + 0.38 * Math.sin(2 * w + 0.9) + 0.20 * Math.sin(f.a * 29 + v * 3);
        let x = f.sin * rx, z = f.cos * rz;
        const r = Math.hypot(x, z);
        let need = r;
        for (const [lx, lz] of legs) {                       // knees and shins push the cloth out
          const px = lx, pz = lz * reach + 0.012, along = (px * x + pz * z) / r, off = Math.abs(px * z - pz * x) / r;
          const press = along + Math.sqrt(Math.max(0, 0.0045 - off * off));
          if (off < 0.067) need = Math.max(need, press + 0.012);
        }
        const k = ((r + need) * 0.5 + Math.abs(need - r) * 0.5 + fold * deep) / r;
        x *= k; z *= k;
        if (z < 0) z *= 1 + 0.34 * low * v;                  // a short train
        const hem = v === 1 ? 0.004 * Math.max(0, fold) : 0;
        grid.set(i, j, x * ct + z * st + lag.x * low, y + hem + (f.cos > 0 ? 0.016 * low * f.cos : 0), -x * st + z * ct + lag.z * low);
      }
    }
    grid.finish();
  }
}

/* A wide hanging sleeve from the elbow, in the forearm's own space. */
function sleeveGeometry(bend) {
  const g = new ClothGrid(44, 20, true), down = [0, -Math.cos(bend), -Math.sin(bend)];
  for (let j = 0; j <= g.rows; j++) for (let i = 0; i <= g.cols; i++) {
    const v = j / g.rows, a = i / g.cols * Math.PI * 2;
    const r = 0.0305 + 0.032 * v ** 1.6, x = Math.sin(a), z = Math.cos(a);
    const under = Math.max(0, -z), hang = 0.215 * v ** 1.7 * under ** 1.4;
    const ripple = 1 + 0.10 * v * Math.sin(a * 7 + v * 2) * (0.4 + under);
    g.set(i, j,
      x * r * ripple * (1 - 0.35 * under * v),
      0.012 - 0.128 * v + down[1] * hang * 0.80,
      z * r * ripple + down[2] * hang - 0.010 * v);
  }
  return g.finish().geometry;
}

/* lathe() from the bottom up, so the smooth side faces out */
const turned = (pts, seg) => lathe([...pts].reverse(), seg);

const roundTube = (pts, r, seg = 24, sides = 8) => tubeThrough(pts.map(v => new THREE.Vector3(...v)), r, seg, sides);
