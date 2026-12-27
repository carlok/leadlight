#!/usr/bin/env node
'use strict';

/* Shapes the second lady and stores her small.
 *
 *   node tools/pack-lady.cjs path/to/lady1.glb js/assets/lady.glb.js [how much of the new face, 1]
 *
 * The name out.glb instead of .js gives a plain GLB, for the bench. Points go into 16 bits, directions into 8; js/render/glb.js reads the result. Shapes such as
 * the blink are moved along with the face, and a closing lid still meets the other one.
 *   PICTURES_FROM   a folder whose pictures replace her own (lady-pictures.mjs makes them)
 *   SLIM_WITH       where the meshoptimizer package is (npm install meshoptimizer, MIT licence);
 *                   without it she keeps all her triangles */

const fs = require('fs'), path = require('path');
const { shapeLady, faceChange, EYE_CHANGE, AT_REST } = require('./lady-shape.js');
const { openLady, TYPES, SIZES } = require('./read-lady.cjs');
const [, , from, to, amount = '1'] = process.argv, pictures = process.env.PICTURES_FROM, slimWith = process.env.SLIM_WITH;
const { json, read, bytes } = openLady(from);

/* How many triangles each part may keep. What is not here keeps all of them. */
const FEWER = { props: 15000, hair: 11500, head: 14000, skin: 5600, velvet: 6000, damask: 3000 };

(async () => {
const slim = slimWith ? (await import(path.resolve(slimWith, 'index.js'))).MeshoptSimplifier : null;
if (slim) await slim.ready;

const chunks = [], views = [], accessors = [];
let length = 0;
function view(bytes) {
  const pad = (4 - length % 4) % 4;
  if (pad) { chunks.push(Buffer.alloc(pad)); length += pad; }
  views.push({ buffer: 0, byteOffset: length, byteLength: bytes.byteLength });
  chunks.push(Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength)); length += bytes.byteLength;
  return views.length - 1;
}
const typeOf = array => Number(Object.keys(TYPES).find(k => array instanceof TYPES[k]));
function store(array, type, extra = {}) {
  accessors.push({ bufferView: view(array), componentType: typeOf(array), count: array.length / SIZES[type], type, ...extra });
  return accessors.length - 1;
}
/* Numbers as 16 bits between the least and the greatest of each column */
function packed(array, type) {
  const n = SIZES[type], low = Array(n).fill(Infinity), high = Array(n).fill(-Infinity), out = new Uint16Array(array.length);
  array.forEach((v, i) => { low[i % n] = Math.min(low[i % n], v); high[i % n] = Math.max(high[i % n], v); });
  const span = high.map((h, c) => (h - low[c]) || 1);
  array.forEach((v, i) => { out[i] = Math.round((v - low[i % n]) / span[i % n] * 65535); });
  return store(out, type, { extras: { low, span } });
}
/* A shape, as only the points it moves */
function sparse(array) {
  const at = [];
  for (let i = 0; i < array.length / 3; i++) if (Math.hypot(array[i * 3], array[i * 3 + 1], array[i * 3 + 2]) > 2e-5) at.push(i);
  if (!at.length) at.push(0);
  accessors.push({ componentType: 5126, count: array.length / 3, type: 'VEC3', sparse: { count: at.length,
    indices: { bufferView: view(Uint16Array.from(at)), componentType: 5123 }, values: { bufferView: view(Float32Array.from(at.flatMap(i => [...array.subarray(i * 3, i * 3 + 3)]))) } } });
  return accessors.length - 1;
}

const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = v => { const l = Math.hypot(...v) || 1; return v.map(c => c / l); };
const onArm = json.skins[0].joints.map(j => /Arm|hand|sleeve|shoulder/.test(json.nodes[j].name));
const KEEP = ['eyeBlinkLeft', 'eyeBlinkRight', 'mouthSmile', 'browInnerUp'];

/* Fewer triangles. Points are only left out, never moved, so everything that belongs to them stays true. */
function fewer(I, place, extra, wide, weigh, locked, target) {
  if (!extra) return slim.simplify(Uint32Array.from(I), place, 3, target * 3, 0.02, ['Permissive'])[0];
  const [index] = slim.simplifyWithAttributes(Uint32Array.from(I), place, 3, extra, wide, weigh, locked, Math.min(I.length, target * 3), 0.02, ['LockBorder']);
  return index;
}
/* Gold and pearls came with hard edges everywhere, three points for each place. One is enough
 * where the surface bends gently: up to 70 degrees. */
function rounded(I, place, uv) {
  const first = new Map(), same = Array.from({ length: place.length / 3 }, (_, i) => { const k = [...place.subarray(i * 3, i * 3 + 3)].map(v => Math.round(v * 1e6)).concat([...uv.subarray(i * 2, i * 2 + 2)].map(v => Math.round(v * 4096))).join(); if (!first.has(k)) first.set(k, i); return first.get(k); });
  return Uint32Array.from(I, i => same[i]).filter((_, k, all) => { const t = k - k % 3; return all[t] !== all[t + 1] && all[t + 1] !== all[t + 2] && all[t] !== all[t + 2]; });
}
function edges(I, place) {
  const flat = [], round = new Map(), key = i => [0, 1, 2].map(k => Math.round(place[i * 3 + k] * 1e6)).join(), of = [], facing = [], index = new Uint32Array(I.length), made = new Map();
  for (let t = 0; t < I.length; t += 3) {
    const [a, b, c] = [0, 1, 2].map(k => [...place.subarray(I[t + k] * 3, I[t + k] * 3 + 3)]);
    flat.push(cross(b.map((v, k) => v - a[k]), c.map((v, k) => v - a[k])));
    for (let k = 0; k < 3; k++) { const q = key(I[t + k]); if (!round.has(q)) round.set(q, []); round.get(q).push(t / 3); }
  }
  for (let i = 0; i < I.length; i++) {
    const own = unit(flat[Math.floor(i / 3)]), n = unit(round.get(key(I[i])).reduce((s, t) => { const f = flat[t], l = Math.hypot(...f) || 1; return (f[0] * own[0] + f[1] * own[1] + f[2] * own[2]) / l > 0.34 ? s.map((v, k) => v + f[k]) : s; }, [0, 0, 0])), q = `${I[i]},${n.map(v => Math.round(v * 12))}`;
    if (!made.has(q)) { made.set(q, of.length); of.push(I[i]); facing.push(...n); }
    index[i] = made.get(q);
  }
  return { index, of, facing };
}

/* The direction of the surface at every point, one for points in the same place */
function surface(P, I) {
  const place = new Map(), at = new Int32Array(P.length / 3), sum = [];
  for (let i = 0; i < at.length; i++) {
    const key = [0, 1, 2].map(c => Math.round(P[i * 3 + c] * 1e6)).join();
    if (!place.has(key)) { place.set(key, sum.length); sum.push([0, 0, 0]); }
    at[i] = place.get(key);
  }
  const point = i => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]];
  for (let t = 0; t < I.length; t += 3) {
    const [a, b, c] = [point(I[t]), point(I[t + 1]), point(I[t + 2])], n = cross(b.map((v, k) => v - a[k]), c.map((v, k) => v - a[k]));
    for (let q = 0; q < 3; q++) n.forEach((v, k) => { sum[at[I[t + q]]][k] += v; });
  }
  return Array.from(at, i => unit(sum[i]));
}
/* Turns v by the same angle that takes direction a to direction b */
function turn(v, a, b) {
  const axis = cross(a, b), c = a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  if (c < -0.5) return v;
  const w = cross(axis, v), d = (axis[0] * v[0] + axis[1] * v[1] + axis[2] * v[2]) / (1 + c);
  return v.map((q, k) => q * c + w[k] + axis[k] * d);
}

for (const mesh of json.meshes) {
  const names = (mesh.extras && mesh.extras.targetNames) || [];
  for (const p of mesh.primitives) {
    const a = p.attributes, name = json.materials[p.material].name;
    const P = read(a.POSITION), N = read(a.NORMAL), U = read(a.TEXCOORD_0), J = read(a.JOINTS_0), W = read(a.WEIGHTS_0), C = a.COLOR_0 === undefined ? null : read(a.COLOR_0), I = read(p.indices);
    const shapes = (p.targets || []).map(t => read(t.POSITION).array), worn = Object.entries(AT_REST).map(([n, much]) => [shapes[names.indexOf(n)], much]).filter(([shape]) => shape);
    const before = new Float32Array(P.count * 3), place = new Float32Array(P.count * 3), facing = new Float32Array(P.count * 3), moves = KEEP.map(() => new Float32Array(P.count * 3));
    for (let i = 0; i < P.count; i++) {
      let arm = 0;
      for (let k = 0; k < 4; k++) if (onArm[J.array[i * 4 + k]]) arm += W.array[i * 4 + k] / W.most;
      const ball = name === 'skin' && U.array[i * 2] < 0.218 && U.array[i * 2 + 1] > 0.782, side = Math.sign(P.array[i * 3]) || 1;
      const moveFace = q => (ball ? EYE_CHANGE.map((v, c) => c ? v : v * side) : faceChange(q)).map(v => v * Number(amount));
      const own = [0, 1, 2].map(c => P.array[i * 3 + c]), change = moveFace(own), rest = own.map((v, c) => v + worn.reduce((sum, [shape, much]) => sum + shape[i * 3 + c] * much, 0));
      const shape = q => shapeLady(q, arm), at = rest.map((v, c) => v + change[c]), n = [0, 1, 2].map(c => N.array[i * 3 + c]), moved = shape(at), h = 5e-4;
      // The surface turns with the points: multiply by the cofactors of the change
      const [cx, cy, cz] = [0, 1, 2].map(c => { const q = at.slice(); q[c] += h; return shape(q).map((v, k) => (v - moved[k]) / h); });
      const [x, y, z] = [cross(cy, cz), cross(cz, cx), cross(cx, cy)];
      before.set(own, i * 3); place.set(moved, i * 3); facing.set(unit([0, 1, 2].map(k => x[k] * n[0] + y[k] * n[1] + z[k] * n[2])), i * 3);
      KEEP.forEach((want, m) => {
        const s = shapes[names.indexOf(want)];
        if (!s || Math.hypot(s[i * 3], s[i * 3 + 1], s[i * 3 + 2]) <= 1e-6) return;
        const left = 1 - (AT_REST[want] || 0), there = own.map((v, c) => v + s[i * 3 + c]), follow = /Blink/.test(want) ? moveFace(there) : change;       // a closed lid goes where the skin it lands on went
        moves[m].set(shape(rest.map((v, c) => v + s[i * 3 + c] * left + follow[c])).map((v, c) => v - moved[c]), i * 3);
      });
    }
    if (mesh.name === 'queen_head' && name === 'skin') {
      const was = surface(before, I.array), is = surface(place, I.array);
      for (let i = 0; i < P.count; i++) facing.set(unit(turn([0, 1, 2].map(c => N.array[i * 3 + c]), was[i], is[i])), i * 3);
    }
    const weights = new Uint8Array(W.count * 4);            // rounded so that each four still add up to one
    for (let i = 0; i < W.count; i++) {
      const q = [0, 1, 2, 3].map(k => Math.round(W.array[i * 4 + k] / W.most * 255));
      q[q.indexOf(Math.max(...q))] += 255 - q.reduce((s, v) => s + v, 0);
      weights.set(q, i * 4);
    }
    let index = Uint32Array.from(I.array), stay = Array.from({ length: P.count }, (_, i) => i), directions = facing;
    const part = mesh.name === 'queen_head' && name === 'skin' ? 'head' : name, uv = Float32Array.from(U.array, v => v / U.most);
    if (slim && FEWER[part]) {
      const metal = part === 'props', wide = 5, extra = new Float32Array(P.count * wide), locked = new Uint8Array(P.count);
      if (metal) index = rounded(index, place, uv);
      for (let i = 0; i < P.count; i++) {
        extra.set([...uv.subarray(i * 2, i * 2 + 2), ...facing.subarray(i * 3, i * 3 + 3)], i * wide);
        const eyes = part === 'skin' && uv[i * 2] < 0.218 && uv[i * 2 + 1] > 0.782, lids = moves.some(m => Math.hypot(m[i * 3], m[i * 3 + 1], m[i * 3 + 2]) > 4e-4);
        locked[i] = eyes || lids ? 1 : 0;
      }
      index = fewer(index, place, metal ? null : extra, wide, [1, 1, 0.35, 0.35, 0.35], locked, FEWER[part]);
      if (metal) { const e = edges(index, place); index = e.index; stay = e.of; directions = Float32Array.from(e.facing); }
      else {
        const at = new Map(); stay = [];
        index = index.map(i => { if (!at.has(i)) { at.set(i, stay.length); stay.push(i); } return at.get(i); });
        directions = Float32Array.from(stay.flatMap(i => [...facing.subarray(i * 3, i * 3 + 3)]));
      }
    }
    const only = (array, n) => { const out = new array.constructor(stay.length * n); stay.forEach((i, k) => { for (let c = 0; c < n; c++) out[k * n + c] = array[i * n + c]; }); return out; };
    p.attributes = {
      POSITION: packed(only(place, 3), 'VEC3'), NORMAL: store(Int8Array.from(directions, v => Math.round(v * 127)), 'VEC3', { normalized: true }), TEXCOORD_0: packed(only(uv, 2), 'VEC2'),
      JOINTS_0: store(only(Uint8Array.from(J.array), 4), 'VEC4'), WEIGHTS_0: store(only(weights, 4), 'VEC4', { normalized: true }),
    };
    if (C) p.attributes.COLOR_0 = store(only(Uint8Array.from({ length: C.count * 3 }, (_, i) => Math.round(C.array[Math.floor(i / 3) * C.size + i % 3] / C.most * 255)), 3), 'VEC3', { normalized: true });
    p.indices = store(stay.length < 65536 ? Uint16Array.from(index) : index, 'SCALAR');
    console.log(`${part.padEnd(8)} ${String(I.array.length / 3).padStart(6)} -> ${String(index.length / 3).padStart(6)} triangles, ${String(P.count).padStart(6)} -> ${String(stay.length).padStart(6)} points`);
    if (shapes.length) p.targets = moves.map(m => ({ POSITION: sparse(only(m, 3)) }));
  }
  if (names.length) { mesh.extras = { targetNames: KEEP }; delete mesh.weights; }
}

const binds = read(json.skins[0].inverseBindMatrices).array;
json.skins[0].joints.forEach((joint, k) => {              // her eyes turn round their new middle
  const node = json.nodes[joint], side = { eye_L: 1, eye_R: -1 }[node.name];
  if (side) EYE_CHANGE.map((v, c) => (c ? v : v * side) * Number(amount)).forEach((v, c) => { node.translation[c] += v; binds[k * 16 + 12 + c] -= v; });
});
json.skins[0].inverseBindMatrices = store(binds, 'MAT4');
const times = new Map();                                  // clips share their key times
json.animations.forEach(c => {
  c.channels = c.channels.filter(ch => ch.target.path !== 'weights');
  const used = [...new Set(c.channels.map(ch => ch.sampler))], samplers = used.map(i => c.samplers[i]);
  c.channels.forEach(ch => { ch.sampler = used.indexOf(ch.sampler); });
  c.samplers = samplers;
  samplers.forEach(s => {
    const t = read(s.input).array, k = t.join();
    if (!times.has(k)) times.set(k, store(t, 'SCALAR'));
    s.input = times.get(k);
    const v = read(s.output);
    s.output = v.size === 4 ? store(Int16Array.from(v.array, q => Math.round(q * 32767)), 'VEC4', { normalized: true }) : packed(v.array, 'VEC3');
  });
});
json.images.forEach(im => {
  const v = json.bufferViews[im.bufferView], other = pictures && path.join(pictures, `${im.name}.webp`);
  if (other && fs.existsSync(other)) { im.mimeType = 'image/webp'; im.bufferView = view(new Uint8Array(fs.readFileSync(other))); }
  else im.bufferView = view(new Uint8Array(bytes(v)));
});

json.accessors = accessors; json.bufferViews = views; json.buffers = [{ byteLength: length }];
let head = Buffer.from(JSON.stringify(json));
head = Buffer.concat([head, Buffer.alloc((4 - head.length % 4) % 4, 32)]);
const body = Buffer.concat([...chunks, Buffer.alloc((4 - length % 4) % 4)]), top = Buffer.alloc(20), mid = Buffer.alloc(8);
top.write('glTF', 0, 'latin1'); top.writeUInt32LE(2, 4); top.writeUInt32LE(28 + head.length + body.length, 8);
top.writeUInt32LE(head.length, 12); top.write('JSON', 16, 'latin1');
mid.writeUInt32LE(body.length, 0); mid.write('BIN\0', 4, 'latin1');
const glb = Buffer.concat([top, head, mid, body]);
fs.writeFileSync(to, /\.js$/.test(to) ? `'use strict';\n\n/* The Queen, a binary glTF file as text so that it also loads from file://.\n * Made by tools/pack-lady.cjs from the model as delivered. */\nconst LADY_GLB = '${glb.toString('base64')}';\n` : glb);
console.log(`${to}: ${((28 + head.length + body.length) / 1e6).toFixed(2)} MB, points ${json.meshes.flatMap(m => m.primitives).reduce((n, p) => n + accessors[p.attributes.POSITION].count, 0)}`);
})().catch(e => { console.error(e); process.exit(1); });
