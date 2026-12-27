'use strict';

/* Reads the second lady's file for the other tools: numbers of any accessor, her head, her pictures. */
const fs = require('fs');
const TYPES = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
const SIZES = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };

function openLady(from) {
  const file = fs.readFileSync(from), jsonLength = file.readUInt32LE(12), json = JSON.parse(file.subarray(20, 20 + jsonLength)), start = 20 + jsonLength + 8;
  const bytes = v => file.subarray(start + (v.byteOffset || 0), start + (v.byteOffset || 0) + v.byteLength);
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
  /* The skin of her head: points, places in the picture, triangles, and her shapes by name */
  function head() {
    const mesh = json.meshes.find(m => m.name === 'queen_head'), p = mesh.primitives.find(q => json.materials[q.material].name === 'skin');
    return {
      place: read(p.attributes.POSITION).array, uv: read(p.attributes.TEXCOORD_0).array, index: read(p.indices).array,
      shapes: Object.fromEntries(mesh.extras.targetNames.map((name, i) => [name, read(p.targets[i].POSITION).array])),
    };
  }
  return { json, read, head, bytes };
}

/* The other side's number of each of the 68 points of a face */
const OTHER = [...Array.from({ length: 17 }, (_, i) => 16 - i), ...Array.from({ length: 10 }, (_, i) => 26 - i), 27, 28, 29, 30, 35, 34, 33, 32, 31, 45, 44, 43, 42, 47, 46, 39, 38, 37, 36, 41, 40, 54, 53, 52, 51, 50, 49, 48, 59, 58, 57, 56, 55, 64, 63, 62, 61, 60, 67, 66, 65];

module.exports = { openLady, TYPES, SIZES, OTHER };
