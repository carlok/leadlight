'use strict';

/* The Queen's figure and face, adjusted from the model as it was delivered: a waist, hips and
 * bust under the gown, a slim neck, a finer jaw, larger eyes, fuller lips and a hint of a smile.
 *
 * shapeQueen() moves one point of the resting pose. The same rule moves every layer of cloth,
 * so nothing that lay over something else ends up under it. pack-queen.mjs bakes the result
 * into js/assets/queen.glb.js; nothing here runs in the game.
 *
 * Units are metres in the model's own space: y up, the face looks along +z. */

const ramp = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const bell = (d, s) => Math.exp(-(d * d) / (s * s));

/* A smooth line through [height, value] pairs */
function along(keys, y) {
  if (y <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) if (y < keys[i][0]) return keys[i - 1][1] + (keys[i][1] - keys[i - 1][1]) * ramp(keys[i - 1][0], keys[i][0], y);
  return keys[keys.length - 1][1];
}

const FIGURE_KEYS = {
  wide: [[0.00, 1.10], [0.55, 1.05], [0.90, 1.13], [0.97, 1.08], [1.085, 0.79], [1.20, 0.93], [1.31, 0.955], [1.42, 0.93], [1.46, 1]],
  deep: [[0.00, 1.06], [0.55, 1.03], [0.88, 1.12], [0.97, 1.06], [1.085, 0.84], [1.20, 0.97], [1.32, 0.98], [1.46, 1]],
  bow:  [[0.60, 0], [0.88, -0.010], [1.085, 0.008], [1.25, 0.007], [1.40, -0.003], [1.48, 0]],       // the small of the back
};

const EYE_AT = { x: 0.0315, y: 1.5692, z: 0.072 };

/* Waist, hips and bust. arm: how far this point follows the arm bones, 0 to 1. */
function shapeBody([x, y, z], arm) {
  const side = Math.sign(x), t = 1 - arm;
  if (y < 1.48) {
    x *= 1 + (along(FIGURE_KEYS.wide, y) - 1) * t;
    z = -0.01 + (z + 0.01) * (1 + (along(FIGURE_KEYS.deep, y) - 1) * t) + along(FIGURE_KEYS.bow, y) * t;
    z += 0.024 * bell(Math.abs(x) - 0.062, 0.046) * bell(y - 1.243, 0.052) * ramp(0.01, 0.07, z) * t;
    z -= 0.006 * bell(x, 0.030) * bell(y - 1.235, 0.040) * ramp(0.05, 0.09, z) * t;
    z -= 0.010 * bell(y - 0.90, 0.075) * ramp(-0.02, -0.08, z) * t;
    x -= side * 0.012 * arm;
  }
  return [x, y, z];
}

/* ball: this point belongs to an eyeball */
function shapeQueen(point, arm, ball) {
  let [x, y, z] = shapeBody(point, arm);
  const side = Math.sign(x);
  if (y < 1.40) return [x, y, z];

  // Neck
  const neck = ramp(1.422, 1.445, y) * (1 - ramp(1.468, 1.492, y)) * (1 - ramp(0.060, 0.085, Math.abs(x)));
  x *= 1 - 0.22 * neck;
  z = -0.004 + (z + 0.004) * (1 - 0.17 * neck);
  if (y < 1.455) return [x, y, z];

  // Jaw and chin draw in to a soft point; the hair beside them stays where it is
  let ax = Math.abs(x);
  const face = (1 - ramp(0.070, 0.092, ax)) * ramp(-0.05, 0.0, z);
  const jaw = ramp(1.560, 1.496, y) * ramp(1.462, 1.484, y), chin = ramp(1.508, 1.484, y) * ramp(1.462, 1.480, y);
  x *= 1 - (0.17 * jaw + 0.12 * chin) * face;
  y += 0.0035 * bell(y - 1.480, 0.012) * ramp(0.03, 0.06, z);
  ax = Math.abs(x);
  x += side * 0.0022 * bell(ax - 0.053, 0.013) * bell(y - 1.553, 0.013) * ramp(0.01, 0.05, z);

  // Nose: narrower, with a lighter tip
  const nose = bell(x, 0.017) * ramp(1.518, 1.528, y) * (1 - ramp(1.560, 1.585, y)) * ramp(0.078, 0.092, z);
  x *= 1 - 0.27 * nose;
  y += 0.0016 * bell(x, 0.012) * bell(y - 1.536, 0.008) * ramp(0.085, 0.10, z);
  z -= 0.0018 * bell(x, 0.013) * bell(y - 1.538, 0.010) * ramp(0.085, 0.10, z);

  // Lips
  const lips = bell(x, 0.026) * bell(y - 1.5068, 0.0115) * ramp(0.055, 0.078, z);
  y = 1.5068 + (y - 1.5068) * (1 + 0.08 * lips);
  x *= 1 + 0.10 * bell(x, 0.030) * bell(y - 1.5068, 0.0125) * ramp(0.055, 0.078, z);
  z += (0.0010 * bell(y - 1.5010, 0.0046)) * bell(x, 0.014) * ramp(0.07, 0.085, z);
  y += 0.0042 * bell(Math.abs(x) - 0.0240, 0.0100) * bell(y - 1.5090, 0.0085) * ramp(0.055, 0.075, z);

  // Eyes: larger and a little lifted at the outer corner. Lids and ball grow round the same centre.
  const dx = Math.abs(x) - EYE_AT.x, dy = y - EYE_AT.y, r = Math.hypot(dx, dy * 1.15);
  const eye = (1 - ramp(0.0175, 0.034, r)) * ramp(0.02, 0.05, z);
  if (eye > 0) {
    const s = Math.sign(x) || 1;
    x = s * (EYE_AT.x + dx * (1 + (ball ? 0.15 : 0.14) * eye));
    y = EYE_AT.y + dy * (1 + (ball ? 0.15 : 0.20) * eye) + (ball ? 0 : 0.0021 * eye * ramp(0.002, 0.016, dx));
    z = EYE_AT.z + (z - EYE_AT.z) * (1 + (z > EYE_AT.z ? 0.15 : 0) * eye);
  }
  return [x, y, z];
}

if (typeof module !== 'undefined') module.exports = { shapeQueen, shapeBody, ramp, bell };
