#!/usr/bin/env node
'use strict';

/* Turns the Queen's model, as delivered, into js/assets/queen.glb.js.
 *
 *   node tools/pack-queen.cjs path/to/queen.glb js/assets/queen.glb.js
 *
 * On the way it reshapes her (queen-shape.js), works out which way every hair runs, and
 * stores points in 16 bits and directions in 8. js/render/glb.js reads the result. */

const fs = require('fs'), path = require('path');
const { shapeQueen } = require(path.join(__dirname, 'queen-shape.js'));
const [, , from, to] = process.argv;
const file = fs.readFileSync(from), jsonLength = file.readUInt32LE(12);
const json = JSON.parse(file.subarray(20, 20 + jsonLength)), start = 20 + jsonLength + 8;
const TYPES = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
const SIZES = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };

function read(i) {
  const a = json.accessors[i], v = json.bufferViews[a.bufferView], T = TYPES[a.componentType], n = SIZES[a.type], step = n * T.BYTES_PER_ELEMENT;
  const out = new Uint8Array(a.count * step), at = start + (v.byteOffset || 0) + (a.byteOffset || 0), stride = v.byteStride || step;
  for (let k = 0; k < a.count; k++) out.set(file.subarray(at + k * stride, at + k * stride + step), k * step);
  return { array: new T(out.buffer), size: n, count: a.count, most: a.normalized ? { 5121: 255, 5123: 65535 }[a.componentType] : 1 };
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
const direction = array => store(Int8Array.from(array, v => Math.round(v * 127)), 'VEC3', { normalized: true });

const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = v => { const l = Math.hypot(...v) || 1; return v.map(c => c / l); };
const onArm = json.skins[0].joints.map(j => /Arm|hand|sleeve|shoulder/.test(json.nodes[j].name));

json.meshes[0].primitives.forEach(p => {
  const a = p.attributes, name = json.materials[p.material].name;
  const P = read(a.POSITION), N = read(a.NORMAL), U = read(a.TEXCOORD_0), J = read(a.JOINTS_0), W = read(a.WEIGHTS_0), C = read(a.COLOR_0), I = read(p.indices);
  const place = new Float32Array(P.count * 3), facing = new Float32Array(P.count * 3);
  for (let i = 0; i < P.count; i++) {
    let arm = 0;
    for (let k = 0; k < 4; k++) if (onArm[J.array[i * 4 + k]]) arm += W.array[i * 4 + k] / W.most;
    const ball = name === 'skin' && U.array[i * 2] < 0.214 && U.array[i * 2 + 1] > 0.786;
    const at = [0, 1, 2].map(c => P.array[i * 3 + c]), n = [0, 1, 2].map(c => N.array[i * 3 + c]), moved = shapeQueen(at, arm, ball), h = 5e-4;
    // The surface turns with the points: multiply by the cofactors of the change
    const [cx, cy, cz] = [0, 1, 2].map(c => { const q = at.slice(); q[c] += h; return shapeQueen(q, arm, ball).map((v, k) => (v - moved[k]) / h); });
    const [x, y, z] = [cross(cy, cz), cross(cz, cx), cross(cx, cy)];
    place.set(moved, i * 3); facing.set(unit([0, 1, 2].map(k => x[k] * n[0] + y[k] * n[1] + z[k] * n[2])), i * 3);
  }

  const weights = new Uint8Array(W.count * 4);            // rounded so that each four still add up to one
  for (let i = 0; i < W.count; i++) {
    const q = [0, 1, 2, 3].map(k => Math.round(W.array[i * 4 + k] / W.most * 255));
    q[q.indexOf(Math.max(...q))] += 255 - q.reduce((s, v) => s + v, 0);
    weights.set(q, i * 4);
  }
  const shade = Uint8Array.from({ length: C.count * 3 }, (_, i) => Math.round(C.array[Math.floor(i / 3) * C.size + i % 3] / C.most * 255));
  const out = {
    POSITION: packed(place, 'VEC3'), NORMAL: direction(facing), TEXCOORD_0: packed(U.array, 'VEC2'),
    JOINTS_0: store(Uint8Array.from(J.array), 'VEC4'), WEIGHTS_0: store(weights, 'VEC4', { normalized: true }), COLOR_0: store(shade, 'VEC3', { normalized: true }),
  };

  if (name === 'hair') {
    // Along the hair is the way v grows. Averaged over neighbours that share a point in space,
    // so that the shine runs on from one facet to the next.
    const sum = new Map(), key = i => [0, 1, 2].map(c => Math.round(P.array[i * 3 + c] * 5000)).join();
    for (let t = 0; t < I.count; t += 3) {
      const v = [0, 1, 2].map(k => I.array[t + k]);
      const [p0, p1, p2] = v.map(i => [0, 1, 2].map(c => place[i * 3 + c])), [u0, u1, u2] = v.map(i => [U.array[i * 2], U.array[i * 2 + 1]]);
      const e1 = p1.map((c, k) => c - p0[k]), e2 = p2.map((c, k) => c - p0[k]);
      const s1 = u1[0] - u0[0], s2 = u2[0] - u0[0], t1 = u1[1] - u0[1], t2 = u2[1] - u0[1], det = s1 * t2 - s2 * t1;
      if (Math.abs(det) < 1e-12) continue;
      const strand = unit(e1.map((c, k) => (e2[k] * s1 - c * s2) * Math.sign(det))), area = Math.hypot(...cross(e1, e2));
      for (const i of v) {
        const q = sum.get(key(i)) || [0, 0, 0], turn = q[0] * strand[0] + q[1] * strand[1] + q[2] * strand[2] < 0 ? -1 : 1;
        sum.set(key(i), q.map((c, k) => c + strand[k] * area * turn));
      }
    }
    const strands = new Float32Array(P.count * 3);
    for (let i = 0; i < P.count; i++) strands.set(unit(sum.get(key(i)) || [0, 1, 0]), i * 3);
    out.TANGENT = direction(strands);
  }
  p.attributes = out;
  p.indices = store(P.count < 65536 ? Uint16Array.from(I.array) : I.array, 'SCALAR');
});

json.skins[0].inverseBindMatrices = store(read(json.skins[0].inverseBindMatrices).array, 'MAT4');
const times = new Map();                                  // clips share their key times
json.animations.forEach(c => c.samplers.forEach(s => {
  const t = read(s.input).array, k = t.join();
  if (!times.has(k)) times.set(k, store(t, 'SCALAR'));
  s.input = times.get(k);
  const v = read(s.output);
  s.output = v.size === 4 ? store(Int16Array.from(v.array, q => Math.round(q * 32767)), 'VEC4', { normalized: true }) : packed(v.array, 'VEC3');
}));
json.images.forEach(im => { const v = json.bufferViews[im.bufferView], at = start + (v.byteOffset || 0); im.bufferView = view(new Uint8Array(file.subarray(at, at + v.byteLength))); });

json.accessors = accessors; json.bufferViews = views; json.buffers = [{ byteLength: length }];
let head = Buffer.from(JSON.stringify(json));
head = Buffer.concat([head, Buffer.alloc((4 - head.length % 4) % 4, 32)]);
const body = Buffer.concat([...chunks, Buffer.alloc((4 - length % 4) % 4)]), top = Buffer.alloc(20), mid = Buffer.alloc(8);
top.write('glTF', 0, 'latin1'); top.writeUInt32LE(2, 4); top.writeUInt32LE(28 + head.length + body.length, 8);
top.writeUInt32LE(head.length, 12); top.write('JSON', 16, 'latin1');
mid.writeUInt32LE(body.length, 0); mid.write('BIN\0', 4, 'latin1');
const glb = Buffer.concat([top, head, mid, body]);
fs.writeFileSync(to, `'use strict';\n\n/* The Queen, a binary glTF file as text so that it also loads from file://.\n * Made by tools/pack-queen.cjs from the model as delivered. */\nconst QUEEN_GLB = '${glb.toString('base64')}';\n`);
console.log(`${file.length} bytes -> ${glb.length} (${fs.statSync(to).size} as text)`);
