#!/usr/bin/env node
'use strict';

/* Designs the face of the second lady and writes lady-face.json.
 *
 *   git clone --depth 1 https://github.com/USC-ICT/ICT-FaceKit
 *   node tools/design-lady-face.cjs ICT-FaceKit path/to/lady1.glb tools/lady-face.json
 *
 * ICT-FaceKit (MIT licence, USC Institute for Creative Technologies) is a face model learnt from
 * light-stage scans: one average head and 100 ways in which real heads differ from it.
 *   1. The model is fitted to the head lady1 came with, so each point of her skin knows its place on it.
 *   2. WISHES says how the new face should differ from a young average one. The most likely face
 *      that comes close to them is taken, so the result still looks like a person.
 *   3. What changed between the two faces is carried over to her own skin.
 * Both halves of the face are made equal at every step. It takes about a minute. */

const fs = require('fs'), path = require('path');
const { openLady, OTHER } = require('./read-lady.cjs');
const [, , kit, glb, out] = process.argv, folder = path.join(kit, 'FaceXModel');

/* Point, direction, millimetres. Points are the usual 68, on her left side: the other follows. */
const FEMALE = 1.0;                                         // the first way heads differ is mostly from man to woman
const WISHES = [
  [30, 'z', -3.0], [30, 'y', 0.6], [33, 'y', 0.6], [35, 'x', -2.2], [34, 'x', -0.9], [28, 'z', -1.0], [29, 'z', -2.2],                       // a smaller nose, a soft bridge
  [51, 'y', 1.4], [52, 'y', 1.4], [51, 'z', 1.2], [53, 'y', 0.6], [57, 'y', -1.4], [56, 'y', -1.4], [57, 'z', 1.4], [54, 'y', 1.2], [54, 'x', -1.4], // fuller lips
  [42, 'y', 0], [43, 'y', 1.8], [44, 'y', 2.0], [45, 'y', 2.0], [45, 'x', 0.8], [46, 'y', -0.5], [47, 'y', -0.6],                            // larger eyes, their outer corner higher
  [8, 'y', 0.6], [8, 'z', 0.2], [9, 'x', -2.6], [10, 'x', -4.4], [11, 'x', -5.2], [12, 'x', -4.6], [13, 'x', -2.8], [14, 'x', -1.0],          // a slimmer jaw
  [22, 'y', 0.4], [23, 'y', 1.2], [24, 'y', 1.8], [25, 'y', 2.0], [26, 'y', 1.6], [22, 'z', -1.0], [23, 'z', -1.2], [24, 'z', -1.0],          // higher brows, less ridge
];
const EXACT = 4e-7;                                         // smaller: closer to the wishes, less like the people of the scans

// ==== the model, in metres, both sides equal
const HEAD = 11248, WAYS = 100, SKIN = 9409, EYEBALL = [21451, 22220];
const points = text => { const o = []; for (const l of text.split('\n')) if (l[0] === 'v' && l[1] === ' ') o.push(...l.slice(2).trim().split(/\s+/).slice(0, 3).map(v => v * 0.01)); return Float32Array.from(o); };
const load = name => points(fs.readFileSync(path.join(folder, `${name}.obj`), 'latin1'));
const neutralText = fs.readFileSync(path.join(folder, 'generic_neutral_mesh.obj'), 'latin1'), raw = points(neutralText), COUNT = raw.length / 3, tris = [];
for (const l of neutralText.split('\n')) if (l.startsWith('f ')) { const c = l.slice(2).trim().split(/\s+/).map(s => parseInt(s, 10) - 1); for (let k = 2; k < c.length; k++) if (c[0] < HEAD && c[k - 1] < HEAD && c[k] < HEAD) tris.push(c[0], c[k - 1], c[k]); }
const T = Uint32Array.from(tris), LANDMARKS = JSON.parse(fs.readFileSync(path.join(folder, 'vertex_indices.json'))).idx_to_landmark_verts;

/* For each point, the one in the same place on the other side */
function mirrored(P, cell) {
  const n = P.length / 3, grid = new Map(), key = (x, y, z) => [x, y, z].map(v => Math.round(v / cell)).join(), twin = new Int32Array(n);
  for (let i = 0; i < n; i++) { const k = key(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(i); }
  for (let i = 0; i < n; i++) {
    const x = -P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2]; let gap = Infinity; twin[i] = i;
    for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let c = -1; c < 2; c++) for (const j of grid.get(key(x + a * cell, y + b * cell, z + c * cell)) || []) { const d = Math.hypot(P[j * 3] - x, P[j * 3 + 1] - y, P[j * 3 + 2] - z); if (d < gap) { gap = d; twin[i] = j; } }
  }
  return twin;
}
const twin = mirrored(raw, 0.01), even = (P, other = twin) => { const r = new Float32Array(P.length); for (let i = 0; i < P.length / 3; i++) for (let k = 0; k < 3; k++) r[i * 3 + k] = (P[i * 3 + k] + (k ? 1 : -1) * P[other[i] * 3 + k]) / 2; return r; };
const average = even(raw), ways = Array.from({ length: WAYS }, (_, m) => { const v = load(`identity${String(m).padStart(3, '0')}`); for (let i = 0; i < v.length; i++) v[i] -= raw[i]; return even(v); });
const faceOf = amounts => { const r = Float32Array.from(average); amounts.forEach((w, m) => { if (w) for (let i = 0; i < r.length; i++) r[i] += w * ways[m][i]; }); return r; };

// ==== small tools
function solve(A) {                                        // each row ends with its result
  const m = A.length, x = new Float64Array(m);
  for (let i = 0; i < m; i++) { let p = i; for (let r = i + 1; r < m; r++) if (Math.abs(A[r][i]) > Math.abs(A[p][i])) p = r; [A[i], A[p]] = [A[p], A[i]]; for (let r = i + 1; r < m; r++) { const f = A[r][i] / A[i][i]; if (f) for (let c = i; c <= m; c++) A[r][c] -= f * A[i][c]; } }
  for (let i = m - 1; i >= 0; i--) { let s = A[i][m]; for (let c = i + 1; c < m; c++) s -= A[i][c] * x[c]; x[i] = s / A[i][i]; }
  return x;
}
function normals(P, I, n) {
  const o = new Float32Array(n * 3);
  for (let i = 0; i < I.length; i += 3) { const [a, b, c] = [I[i] * 3, I[i + 1] * 3, I[i + 2] * 3], u = [0, 1, 2].map(k => P[b + k] - P[a + k]), v = [0, 1, 2].map(k => P[c + k] - P[a + k]), x = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; for (const q of [a, b, c]) for (let k = 0; k < 3; k++) o[q + k] += x[k]; }
  for (let i = 0; i < o.length; i += 3) { const l = Math.hypot(o[i], o[i + 1], o[i + 2]) || 1; for (let k = 0; k < 3; k++) o[i + k] /= l; }
  return o;
}
/* The nearest place on a surface that faces the same way: triangle, shares of its corners, place, distance */
function nearest(P, I, N, cell = 0.006) {
  const grid = new Map(), key = (x, y, z) => (x + 512) * 1048576 + (y + 512) * 1024 + z + 512, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  for (let i = 0; i < I.length; i += 3) { const lo = [0, 1, 2].map(k => Math.floor(Math.min(P[I[i] * 3 + k], P[I[i + 1] * 3 + k], P[I[i + 2] * 3 + k]) / cell)), hi = [0, 1, 2].map(k => Math.floor(Math.max(P[I[i] * 3 + k], P[I[i + 1] * 3 + k], P[I[i + 2] * 3 + k]) / cell)); for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) { const k = key(x, y, z); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(i); } }
  function shares(v, i) {
    const [A, B, C] = [I[i] * 3, I[i + 1] * 3, I[i + 2] * 3], ab = [0, 1, 2].map(k => P[B + k] - P[A + k]), ac = [0, 1, 2].map(k => P[C + k] - P[A + k]), ap = [0, 1, 2].map(k => v[k] - P[A + k]), d1 = dot(ab, ap), d2 = dot(ac, ap);
    if (d1 <= 0 && d2 <= 0) return [1, 0, 0];
    const bp = [0, 1, 2].map(k => v[k] - P[B + k]), d3 = dot(ab, bp), d4 = dot(ac, bp);
    if (d3 >= 0 && d4 <= d3) return [0, 1, 0];
    const vc = d1 * d4 - d3 * d2;
    if (vc <= 0 && d1 >= 0 && d3 <= 0) { const w = d1 / (d1 - d3); return [1 - w, w, 0]; }
    const cp = [0, 1, 2].map(k => v[k] - P[C + k]), d5 = dot(ab, cp), d6 = dot(ac, cp);
    if (d6 >= 0 && d5 <= d6) return [0, 0, 1];
    const vb = d5 * d2 - d1 * d6;
    if (vb <= 0 && d2 >= 0 && d6 <= 0) { const w = d2 / (d2 - d6); return [1 - w, 0, w]; }
    const va = d3 * d6 - d5 * d4;
    if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const w = (d4 - d3) / (d4 - d3 + d5 - d6); return [0, 1 - w, w]; }
    const q = 1 / (va + vb + vc);
    return [1 - vb * q - vc * q, vb * q, vc * q];
  }
  return (v, n, rings) => {
    let best = null; const c = v.map(x => Math.floor(x / cell)), seen = new Set();
    for (let r = 0; r <= rings && !(best && best.gap < r * cell); r++) for (let x = -r; x <= r; x++) for (let y = -r; y <= r; y++) for (let z = -r; z <= r; z++) {
      if (Math.max(Math.abs(x), Math.abs(y), Math.abs(z)) !== r) continue;
      for (const i of grid.get(key(c[0] + x, c[1] + y, c[2] + z)) || []) {
        if (seen.has(i)) continue;
        seen.add(i);
        if (n && [0, 1, 2].reduce((s, k) => s + n[k] * (N[I[i] * 3 + k] + N[I[i + 1] * 3 + k] + N[I[i + 2] * 3 + k]), 0) < 1.2) continue;
        const w = shares(v, i), at = [0, 1, 2].map(k => w[0] * P[I[i] * 3 + k] + w[1] * P[I[i + 1] * 3 + k] + w[2] * P[I[i + 2] * 3 + k]), gap = Math.hypot(at[0] - v[0], at[1] - v[1], at[2] - v[2]);
        if (!best || gap < best.gap) best = { i, w, at, gap };
      }
    }
    return best;
  };
}
/* Points in the same place as one, their neighbours, and the edges of openings as loops */
function woven(P, I) {
  const ids = new Map(), of = new Int32Array(P.length / 3), one = [], edge = new Map(), rim = new Map(), loops = [], seen = new Set();
  for (let i = 0; i < of.length; i++) { const k = [0, 1, 2].map(q => Math.round(P[i * 3 + q] * 1e5)).join(); if (!ids.has(k)) { ids.set(k, one.length); one.push(i); } of[i] = ids.get(k); }
  const near = one.map(() => new Set());
  for (let t = 0; t < I.length; t += 3) for (let q = 0; q < 3; q++) { const a = of[I[t + q]], b = of[I[t + (q + 1) % 3]]; if (a === b) continue; near[a].add(b); near[b].add(a); const k = Math.min(a, b) * 1e6 + Math.max(a, b); edge.set(k, (edge.get(k) || 0) + 1); }
  for (const [k, n] of edge) if (n === 1) for (const [a, b] of [[Math.floor(k / 1e6), k % 1e6], [k % 1e6, Math.floor(k / 1e6)]]) { if (!rim.has(a)) rim.set(a, []); rim.get(a).push(b); }
  for (const s of rim.keys()) { if (seen.has(s)) continue; const l = [s]; seen.add(s); for (let v = s; ;) { v = rim.get(v).find(n => !seen.has(n)); if (v === undefined) break; seen.add(v); l.push(v); } loops.push(l); }
  return { of, one, near: near.map(s => [...s]), rim, loops };
}

// ==== 1. fit the model to her head
const her = openLady(glb).head(), P = her.place, n = P.length / 3, NP = normals(P, her.index, n), onHer = nearest(P, her.index, NP), weave = woven(P, her.index), weaveT = woven(average.subarray(0, HEAD * 3), T);
const middle = (Q, l, one) => [0, 1, 2].map(k => l.reduce((s, v) => s + Q[one[v] * 3 + k], 0) / l.length), loopAt = (Q, w, test) => w.loops.find(l => test(middle(Q, l, w.one), l.length)).map(v => w.one[v]);
const isEye = (c, size) => c[0] > 0.02 && c[0] < 0.045 && c[2] > 0.06 && size > 30 && size < 80, pairs = [];
/* The two halves of a loop between its ends left and right, and places along them */
const halves = (Q, l) => { const x = l.map(v => Q[v * 3]), a = x.indexOf(Math.min(...x)), b = x.indexOf(Math.max(...x)), walk = (s, e) => { const r = []; for (let i = s; ; i = (i + 1) % l.length) { r.push(l[i]); if (i === e) return r; } }, u = walk(a, b), d = walk(b, a).reverse(), high = q => q.reduce((s, v) => s + Q[v * 3 + 1], 0) / q.length; return high(u) > high(d) ? [u, d] : [d, u]; };
const along = (Q, l) => { const c = [0]; for (let i = 1; i < l.length; i++) c.push(c[i - 1] + Math.hypot(...[0, 1, 2].map(k => Q[l[i] * 3 + k] - Q[l[i - 1] * 3 + k]))); return c; };
const placeAt = (Q, l, t) => { const c = along(Q, l), s = t * c[c.length - 1]; let i = 1; while (i < l.length - 1 && c[i] < s) i++; const f = (s - c[i - 1]) / ((c[i] - c[i - 1]) || 1); return [0, 1, 2].map(k => Q[l[i - 1] * 3 + k] * (1 - f) + Q[l[i] * 3 + k] * f); };
for (const [test, weight] of [[isEye, 8], [(c, size) => Math.abs(c[0]) < 0.003 && c[2] > 0.08 && size > 60, 3]]) {
  const hers = halves(P, loopAt(P, weave, test)), its = halves(average, loopAt(average, weaveT, test));
  its.forEach((half, side) => { const c = along(average, half); half.forEach((v, i) => { const at = placeAt(P, hers[side], c[i] / c[c.length - 1]); pairs.push({ v, at, weight }); if (test === isEye) pairs.push({ v: twin[v], at: [-at[0], at[1], at[2]], weight }); }); });
}
/* The line down the middle: root and tip of the nose, lips, chin */
function profile(Q, count, eyes) {
  const l = [], y = i => Q[i * 3 + 1], z = i => Q[i * 3 + 2], most = (from, to, way) => l.filter(i => y(i) > from && y(i) < to).reduce((b, i) => (b < 0 || way * z(i) > way * z(b) ? i : b), -1), r = {};
  for (let i = 0; i < count; i++) if (Math.abs(Q[i * 3]) < 0.0006 && z(i) > 0.055) l.push(i);
  r.root = most(eyes - 0.004, eyes + 0.014, -1); r.tip = most(eyes - 0.045, eyes - 0.015, 1); r.under = most(y(r.tip) - 0.024, y(r.tip) - 0.008, -1);
  r.upper = most(y(r.under) - 0.014, y(r.under) - 0.002, 1); r.lower = most(y(r.upper) - 0.020, y(r.upper) - 0.009, 1); r.dip = most(y(r.lower) - 0.018, y(r.lower) - 0.004, -1); r.chin = most(y(r.dip) - 0.020, y(r.dip) - 0.004, 1);
  return r;
}
const ball = (Q, from = EYEBALL[0], to = EYEBALL[1]) => { const c = [0, 0, 0]; for (let i = from; i <= to; i++) for (let k = 0; k < 3; k++) c[k] += Q[i * 3 + k] / (to - from + 1); return c; };
const HER_EYE = [0.0309, 1.5691, 0.0769], mine = profile(P, n, HER_EYE[1]), its = profile(average, HEAD, ball(average)[1]);
for (const k in mine) pairs.push({ v: its[k], at: [0, P[mine[k] * 3 + 1], P[mine[k] * 3 + 2]], weight: k === 'under' || k === 'dip' ? 6 : 10 });

let S = { s: 1, a: 0, y: 0, z: 0 }, amounts = new Float64Array(WAYS);
const put = (Q, v) => { const c = Math.cos(S.a) * S.s, s = Math.sin(S.a) * S.s, i = v * 3; return [S.s * Q[i], c * Q[i + 1] - s * Q[i + 2] + S.y, s * Q[i + 1] + c * Q[i + 2] + S.z]; };
const back = v => { const y = (v[1] - S.y) / S.s, z = (v[2] - S.z) / S.s, c = Math.cos(S.a), s = Math.sin(S.a); return [v[0] / S.s, c * y + s * z, c * z - s * y]; };
const turned = d => { const c = Math.cos(S.a) * S.s, s = Math.sin(S.a) * S.s; return [S.s * d[0], c * d[1] - s * d[2], s * d[1] + c * d[2]]; };
function setDown(list, Q) {                                // size, nod and place of the whole head
  for (let turn = 0; turn < 6; turn++) {
    const A = Array.from({ length: 4 }, () => new Float64Array(5)), c = Math.cos(S.a), s = Math.sin(S.a);
    for (const { v, at, weight } of list) {
      const [x, y, z] = [Q[v * 3], Q[v * 3 + 1], Q[v * 3 + 2]], now = put(Q, v), J = [[x, 0, 0, 0], [c * y - s * z, -S.s * (s * y + c * z), 1, 0], [s * y + c * z, S.s * (c * y - s * z), 0, 1]];
      for (let e = 0; e < 3; e++) for (let i = 0; i < 4; i++) { for (let j = 0; j < 4; j++) A[i][j] += weight * J[e][i] * J[e][j]; A[i][4] -= weight * J[e][i] * (now[e] - at[e]); }
    }
    const d = solve(A);
    S = { s: S.s + d[0], a: S.a + d[1], y: S.y + d[2], z: S.z + d[3] };
  }
}
/* The amounts that bring points where they are wanted; stiff keeps them small. want: [point, direction, distance, weight] */
function amountsFor(want, stiff) {
  const A = Array.from({ length: WAYS }, () => new Float64Array(WAYS + 1)), row = new Float64Array(WAYS);
  for (const [v, k, d, weight] of want) { for (let m = 0; m < WAYS; m++) row[m] = ways[m][v * 3 + k]; for (let i = 0; i < WAYS; i++) { const f = weight * row[i], a = A[i]; for (let j = i; j < WAYS; j++) a[j] += f * row[j]; a[WAYS] += f * d; } }
  for (let i = 0; i < WAYS; i++) { A[i][i] += stiff; for (let j = 0; j < i; j++) A[i][j] = A[j][i]; }
  return solve(A);
}
setDown(pairs, average);
for (let turn = 0; turn < 14; turn++) {
  const Q = faceOf(amounts), at = new Float32Array(HEAD * 3), list = pairs.slice(); let sum = 0;
  for (let v = 0; v < HEAD; v++) at.set(put(Q, v), v * 3);
  const N = normals(at, T, HEAD);
  for (let v = 0; v < SKIN; v += 2) { if (average[v * 3] < -5e-6) continue; const hit = onHer([...at.subarray(v * 3, v * 3 + 3)], N.subarray(v * 3, v * 3 + 3), 2); if (hit && hit.gap < 0.012) { list.push({ v, at: hit.at, weight: 0.35 }); sum += hit.gap; } }
  setDown(list, Q);
  amounts = amountsFor(list.flatMap(({ v, at: to, weight }) => back(to).map((t, k) => [v, k, t - average[v * 3 + k], weight])), turn < 6 ? 2e-3 : 4e-4);
  if (turn === 13) console.log(`the model lies ${(sum / (list.length - pairs.length) * 1000).toFixed(2)} mm from her skin, size ${S.s.toFixed(3)}`);
}
// The last bit is stretched like cloth until it lies on her skin
const old = faceOf(amounts), lain = new Float32Array(HEAD * 3), base = new Float32Array(HEAD * 3), off = new Float32Array(HEAD * 3), fixed = new Map(pairs.map(p => [p.v, p.at])), close = Array.from({ length: HEAD }, () => new Set());
for (let i = 0; i < T.length; i += 3) for (let k = 0; k < 3; k++) { close[T[i + k]].add(T[i + (k + 1) % 3]); close[T[i + (k + 1) % 3]].add(T[i + k]); }
const from = new Int32Array(HEAD + 1), list = Int32Array.from(close.flatMap((s, i) => { from[i + 1] = from[i] + s.size; return [...s]; }));
for (let v = 0; v < HEAD; v++) base.set(put(old, v), v * 3);
for (let turn = 0; turn < 12; turn++) {
  const want = new Float32Array(HEAD * 3), pull = new Float32Array(HEAD);
  for (let i = 0; i < lain.length; i++) lain[i] = base[i] + off[i];
  const N = normals(lain, T, HEAD);
  for (let v = 0; v < HEAD; v++) {
    const to = fixed.get(v), at = [...lain.subarray(v * 3, v * 3 + 3)], hit = !to && at[2] > 0.02 && at[1] > 1.44 ? onHer(at, N.subarray(v * 3, v * 3 + 3), 1) : null, goal = to || (hit && hit.gap < 0.008 && hit.at);
    if (goal) { for (let k = 0; k < 3; k++) want[v * 3 + k] = goal[k] - base[v * 3 + k]; pull[v] = to ? 6 : [0.25, 0.8, 2.5][Math.floor(turn / 4)]; }
  }
  for (let g = 0; g < 25; g++) for (let v = 0; v < HEAD; v++) { const a = from[v], b = from[v + 1]; if (a === b) continue; for (let k = 0; k < 3; k++) { let s = 0; for (let j = a; j < b; j++) s += off[list[j] * 3 + k]; off[v * 3 + k] = (s / (b - a) + pull[v] * want[v * 3 + k]) / (1 + pull[v]); } }
}
for (let i = 0; i < lain.length; i++) lain[i] = base[i] + off[i];

// ==== 2. the face she should have
const start = Array.from({ length: WAYS }, (_, m) => (m ? 0 : FEMALE)), added = amountsFor(WISHES.map(([i, k, d]) => [LANDMARKS[i], 'xyz'.indexOf(k), d / 1000, 1]), EXACT), wanted = start.map((v, m) => v + added[m]), young = faceOf(wanted);
console.log(`the new face is ${Math.sqrt(wanted.reduce((s, v) => s + v * v, 0) / WAYS).toFixed(2)} from the average one, at most ${Math.max(...wanted.map(Math.abs)).toFixed(2)} in one way (1 is usual)`);

// ==== 3. carry the difference over to her
const ramp = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); }, onModel = nearest(lain, T, normals(lain, T, HEAD)), { one, near, rim } = weave;
let change = new Float32Array(one.length * 3);
one.forEach((i, w) => {
  const at = [...P.subarray(i * 3, i * 3 + 3)], much = (1 - ramp(1.612, 1.645, at[1])) * ramp(1.440, 1.468, at[1]) * ramp(-0.005, 0.035, at[2]);     // nothing at hair, ears and neck
  const hit = much && (onModel(at, NP.subarray(i * 3, i * 3 + 3), 3) || onModel(at, null, 6));
  if (hit) turned([0, 1, 2].map(k => hit.w.reduce((s, share, q) => s + share * (young[T[hit.i + q] * 3 + k] - old[T[hit.i + q] * 3 + k]), 0))).forEach((v, k) => { change[w * 3 + k] = v * much; });
});
for (let turn = 0; turn < 14; turn++) {                    // no noise of the fit may stay in her skin
  const next = Float32Array.from(change);
  for (let i = 0; i < one.length; i++) { const l = rim.has(i) ? near[i].filter(u => rim.has(u)) : near[i]; if (l.length) for (let k = 0; k < 3; k++) next[i * 3 + k] = 0.5 * change[i * 3 + k] + 0.5 * l.reduce((s, u) => s + change[u * 3 + k], 0) / l.length; }
  change = next;
}
const places = new Float32Array(one.length * 3);
one.forEach((i, w) => places.set(P.subarray(i * 3, i * 3 + 3), w * 3));
change = even(change, mirrored(places, 0.002));

// Her eyeballs move so that they lie behind the new lids as they did behind the old ones
const lid = weave.loops.find(l => isEye(middle(P, l, one), l.length)), before = lid.map(v => Math.hypot(...[0, 1, 2].map(k => places[v * 3 + k] - HER_EYE[k]))), eye = HER_EYE.slice();
for (let turn = 0; turn < 40; turn++) {
  const A = [0, 1, 2].map(k => { const r = new Float64Array(4); r[k] = 0.5; return r; });
  lid.forEach((v, i) => { const e = [0, 1, 2].map(k => places[v * 3 + k] + change[v * 3 + k] - eye[k]), r = Math.hypot(...e); for (let a = 0; a < 3; a++) { for (let b = 0; b < 3; b++) A[a][b] += e[a] * e[b] / (r * r); A[a][3] += e[a] / r * (r - before[i]); } });
  solve(A).forEach((v, k) => { eye[k] += v; });
}
const marks = LANDMARKS.map(v => { let best = 0, gap = Infinity; for (let i = 0; i < n; i++) { const d = Math.hypot(P[i * 3] - lain[v * 3], P[i * 3 + 1] - lain[v * 3 + 1], P[i * 3 + 2] - lain[v * 3 + 2]); if (d < gap) { gap = d; best = i; } } return best; });
if (marks.length !== OTHER.length) throw new Error('68 marks expected');

const kept = one.map((_, w) => w).filter(w => places[w * 3 + 2] > -0.02 && places[w * 3 + 1] > 1.43), pack = f => Buffer.from(Int16Array.from(kept.flatMap(w => [0, 1, 2].map(k => Math.round(f(w * 3 + k, k))))).buffer).toString('base64');
fs.writeFileSync(out, JSON.stringify({
  about: 'How the skin of lady1 moves to her new face: points in 0.01 mm (heights from 1.4 m) and changes in 0.001 mm, 16 bits each; how far her eyeballs move; the 68 marks as points of her head. Written by design-lady-face.cjs with ICT-FaceKit (MIT licence, USC Institute for Creative Technologies).',
  points: pack((i, k) => (places[i] - (k === 1 ? 1.4 : 0)) * 1e5), change: pack(i => change[i] * 1e6), eye: eye.map((v, k) => +(v - HER_EYE[k]).toFixed(6)), marks,
}));
console.log(`${out}: ${kept.length} points, the largest change ${(Math.max(...change) * 1000).toFixed(1)} mm, eyes ${eye.map((v, k) => ((v - HER_EYE[k]) * 1000).toFixed(2)).join(' ')} mm`);
