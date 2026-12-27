#!/usr/bin/env node
'use strict';

/* Shapes the second lady and stores her small.
 *
 *   node tools/pack-lady.cjs path/to/lady1.glb out.glb [how much of the new face, 1]
 *
 * Points go into 16 bits, directions into 8; js/render/glb.js reads the result. Shapes such as
 * the blink are moved along with the face. Pictures listed in PICTURES_FROM replace her own. */

const fs = require('fs'), path = require('path');
const { shapeLady } = require('./lady-shape.js');
const [, , from, to, much = '1'] = process.argv, AT_REST = { mouthSmile: 0.20, browInnerUp: 0.16 };          // how much of these shapes she always wears
const pictures = process.env.PICTURES_FROM;                   // a folder with files named after her pictures
const file = fs.readFileSync(from), jsonLength = file.readUInt32LE(12);
const json = JSON.parse(file.subarray(20, 20 + jsonLength)), start = 20 + jsonLength + 8;
const TYPES = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
const SIZES = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };

function plain(a, T, n) {
  const v = json.bufferViews[a.bufferView], step = n * T.BYTES_PER_ELEMENT, stride = v.byteStride || step, at = start + (v.byteOffset || 0) + (a.byteOffset || 0), out = new Uint8Array(a.count * step);
  for (let k = 0; k < a.count; k++) out.set(file.subarray(at + k * stride, at + k * stride + step), k * step);
  return new T(out.buffer);
}
function read(i) {
  const a = json.accessors[i], T = TYPES[a.componentType], n = SIZES[a.type], s = a.sparse, array = a.bufferView === undefined ? new T(a.count * n) : plain(a, T, n);
  if (s) {
    const at = plain({ ...s.indices, count: s.count }, TYPES[s.indices.componentType], 1), values = plain({ ...s.values, count: s.count }, T, n);
    at.forEach((p, k) => { for (let c = 0; c < n; c++) array[p * n + c] = values[k * n + c]; });
  }
  return { array, size: n, count: a.count, most: a.normalized ? { 5121: 255, 5123: 65535 }[a.componentType] : 1 };
}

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

for (const mesh of json.meshes) {
  const names = (mesh.extras && mesh.extras.targetNames) || [];
  for (const p of mesh.primitives) {
    const a = p.attributes, name = json.materials[p.material].name;
    const P = read(a.POSITION), N = read(a.NORMAL), U = read(a.TEXCOORD_0), J = read(a.JOINTS_0), W = read(a.WEIGHTS_0), C = a.COLOR_0 === undefined ? null : read(a.COLOR_0), I = read(p.indices);
    const shapes = (p.targets || []).map(t => read(t.POSITION).array), worn = Object.entries(AT_REST).map(([n, much]) => [shapes[names.indexOf(n)], much]).filter(([shape]) => shape);
    const place = new Float32Array(P.count * 3), facing = new Float32Array(P.count * 3), moves = KEEP.map(() => new Float32Array(P.count * 3));
    for (let i = 0; i < P.count; i++) {
      let arm = 0;
      for (let k = 0; k < 4; k++) if (onArm[J.array[i * 4 + k]]) arm += W.array[i * 4 + k] / W.most;
      const ball = name === 'skin' && U.array[i * 2] < 0.218 && U.array[i * 2 + 1] > 0.782, shape = q => shapeLady(q, arm, ball, Number(much));
      const at = [0, 1, 2].map(c => P.array[i * 3 + c] + worn.reduce((sum, [shape, much]) => sum + shape[i * 3 + c] * much, 0)), n = [0, 1, 2].map(c => N.array[i * 3 + c]), moved = shape(at), h = 5e-4;
      // The surface turns with the points: multiply by the cofactors of the change
      const [cx, cy, cz] = [0, 1, 2].map(c => { const q = at.slice(); q[c] += h; return shape(q).map((v, k) => (v - moved[k]) / h); });
      const [x, y, z] = [cross(cy, cz), cross(cz, cx), cross(cx, cy)];
      place.set(moved, i * 3); facing.set(unit([0, 1, 2].map(k => x[k] * n[0] + y[k] * n[1] + z[k] * n[2])), i * 3);
      KEEP.forEach((want, m) => {
        const s = shapes[names.indexOf(want)];
        if (s && Math.hypot(s[i * 3], s[i * 3 + 1], s[i * 3 + 2]) > 1e-6) moves[m].set(shape(at.map((v, c) => v + s[i * 3 + c])).map((v, c) => v - moved[c]), i * 3);
      });
    }
    const weights = new Uint8Array(W.count * 4);            // rounded so that each four still add up to one
    for (let i = 0; i < W.count; i++) {
      const q = [0, 1, 2, 3].map(k => Math.round(W.array[i * 4 + k] / W.most * 255));
      q[q.indexOf(Math.max(...q))] += 255 - q.reduce((s, v) => s + v, 0);
      weights.set(q, i * 4);
    }
    p.attributes = {
      POSITION: packed(place, 'VEC3'), NORMAL: store(Int8Array.from(facing, v => Math.round(v * 127)), 'VEC3', { normalized: true }), TEXCOORD_0: packed(Float32Array.from(U.array, v => v / U.most), 'VEC2'),
      JOINTS_0: store(Uint8Array.from(J.array), 'VEC4'), WEIGHTS_0: store(weights, 'VEC4', { normalized: true }),
    };
    if (C) p.attributes.COLOR_0 = store(Uint8Array.from({ length: C.count * 3 }, (_, i) => Math.round(C.array[Math.floor(i / 3) * C.size + i % 3] / C.most * 255)), 'VEC3', { normalized: true });
    p.indices = store(P.count < 65536 ? Uint16Array.from(I.array) : I.array, 'SCALAR');
    if (shapes.length) p.targets = moves.map(m => ({ POSITION: sparse(m) }));
  }
  if (names.length) { mesh.extras = { targetNames: KEEP }; delete mesh.weights; }
}

json.skins[0].inverseBindMatrices = store(read(json.skins[0].inverseBindMatrices).array, 'MAT4');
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
  const v = json.bufferViews[im.bufferView], at = start + (v.byteOffset || 0), other = pictures && path.join(pictures, `${im.name}.webp`);
  if (other && fs.existsSync(other)) { im.mimeType = 'image/webp'; im.bufferView = view(new Uint8Array(fs.readFileSync(other))); }
  else im.bufferView = view(new Uint8Array(file.subarray(at, at + v.byteLength)));
});

json.accessors = accessors; json.bufferViews = views; json.buffers = [{ byteLength: length }];
let head = Buffer.from(JSON.stringify(json));
head = Buffer.concat([head, Buffer.alloc((4 - head.length % 4) % 4, 32)]);
const body = Buffer.concat([...chunks, Buffer.alloc((4 - length % 4) % 4)]), top = Buffer.alloc(20), mid = Buffer.alloc(8);
top.write('glTF', 0, 'latin1'); top.writeUInt32LE(2, 4); top.writeUInt32LE(28 + head.length + body.length, 8);
top.writeUInt32LE(head.length, 12); top.write('JSON', 16, 'latin1');
mid.writeUInt32LE(body.length, 0); mid.write('BIN\0', 4, 'latin1');
fs.writeFileSync(to, Buffer.concat([top, head, mid, body]));
console.log(`${to}: ${((28 + head.length + body.length) / 1e6).toFixed(2)} MB, points ${json.meshes.flatMap(m => m.primitives).reduce((n, p) => n + accessors[p.attributes.POSITION].count, 0)}`);
