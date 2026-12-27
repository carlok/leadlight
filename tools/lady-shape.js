'use strict';

/* The face and body of the second lady (lady1.glb).
 *
 * Her face was designed with ICT-FaceKit, a model learnt from scans of real heads, and fitted to
 * her own head, so her skin, her pictures and her blink stay as they were made. lady-face.json
 * holds the result: a few thousand points of her skin and how far each of them moves. Lashes,
 * hair and jewels follow the skin nearest to them. Her body gets the waist, hips and bust of the
 * Queen, and a slimmer neck.
 *
 * Units are metres in the model's own space: y up, the face looks along +z. */

const { shapeBody, ramp } = require('./queen-shape.js');
const face = require('./lady-face.json');

const numbers = (text, unit) => { const b = Buffer.from(text, 'base64'); return Float32Array.from(new Int16Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)), v => v * unit); };
const POINTS = numbers(face.points, 1e-5), CHANGE = numbers(face.change, 1e-6), CELL = 0.008, NEAREST = 8, REACH = 0.030;
const cells = new Map(), cellOf = v => Math.floor(v / CELL);
for (let i = 0; i < POINTS.length; i += 3) {
  POINTS[i + 1] += 1.4;
  const key = [0, 1, 2].map(k => cellOf(POINTS[i + k])).join();
  if (!cells.has(key)) cells.set(key, []);
  cells.get(key).push(i);
}

const known = new Map();
/* How far the face moves at a point: as its nearest skin does, less and less away from it */
function faceChange(point) {
  if (point[1] < 1.42 || point[2] < -0.05) return [0, 0, 0];
  const key = point.map(v => Math.round(v * 1e6)).join();
  if (!known.has(key)) known.set(key, change(point));
  return known.get(key);
}
function change([x, y, z]) {
  const [a, b, c] = [x, y, z].map(cellOf);
  let near = [];
  for (let ring = 0; ring <= 4 && near.length < NEAREST; ring++) {
    near = [];
    for (let i = a - ring - 1; i <= a + ring + 1; i++) for (let j = b - ring - 1; j <= b + ring + 1; j++) for (let k = c - ring - 1; k <= c + ring + 1; k++) {
      for (const p of cells.get(`${i},${j},${k}`) || []) near.push([Math.hypot(POINTS[p] - x, POINTS[p + 1] - y, POINTS[p + 2] - z), p]);
    }
  }
  if (!near.length) return [0, 0, 0];
  near = near.sort((p, q) => p[0] - q[0]).slice(0, NEAREST);
  const fade = 1 - ramp(0.012, REACH, near[0][0]), sum = [0, 0, 0];
  let total = 0;
  for (const [far, p] of near) {
    const weight = 1 / (far * far + 4e-10) ** 2;
    total += weight;
    for (let k = 0; k < 3; k++) sum[k] += weight * CHANGE[p + k];
  }
  return sum.map(v => v / total * fade);
}

/* Body, neck and ears. The neck is slimmer, most of all under the jaw; the ears lie closer. */
function shapeLady(point, arm) {
  let [x, y, z] = shapeBody(point, arm);
  const neck = ramp(1.418, 1.442, y) * (1 - ramp(1.462, 1.488, y)) * (1 - ramp(0.058, 0.080, Math.abs(x)));
  const ear = ramp(1.500, 1.530, y) * (1 - ramp(1.590, 1.615, y)) * ramp(-0.035, -0.015, z) * (1 - ramp(0.030, 0.045, z)), out = Math.max(0, Math.abs(x) - 0.0640);
  x -= Math.sign(x) * ear * 0.42 * Math.min(out, 0.016);
  return [x * (1 - 0.14 * neck), y, -0.004 + (z + 0.004) * (1 - 0.09 * neck)];
}

/* How much of these shapes she always wears: a hint of a smile, lids that do not stare */
const AT_REST = { mouthSmile: 0.20, browInnerUp: 0.16, eyeBlinkLeft: 0.09, eyeBlinkRight: 0.09 };

module.exports = { shapeLady, faceChange, EYE_CHANGE: face.eye, MARKS: face.marks, AT_REST };
