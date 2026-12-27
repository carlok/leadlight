'use strict';

/* The face of the second lady (lady1.glb), softened from the model as it was delivered: a
 * smaller nose, a slightly slimmer jaw, larger eyes, higher brows and slightly fuller lips. Her body gets the same waist, hips and bust as the Queen's.
 *
 * shapeLady() moves one point of the resting pose; pack-lady.cjs bakes the result. Skin,
 * lashes, hair and jewels all go through the same rule, so nothing comes apart.
 * Units are metres in the model's own space: y up, the face looks along +z. */

const { shapeBody, ramp, bell } = require('./queen-shape.js');

const EYE = { x: 0.0309, y: 1.5698, z: 0.0736 }, MOUTH = 1.5050, NOSE_Z = 0.0935;

/* ball: this point belongs to an eyeball. k: how much of all this, 0 none to 1. */
function shapeLady(point, arm, ball, k = 1) {
  let [x, y, z] = shapeBody(point, arm);
  if (y < 1.415) return [x, y, z];
  const side = Math.sign(x) || 1, front = ramp(0.00, 0.045, z), ax0 = Math.abs(x), inFace = 1 - ramp(0.066, 0.084, ax0);

  // Neck: slimmer, most of all under the jaw
  const neck = ramp(1.418, 1.442, y) * (1 - ramp(1.462, 1.488, y)) * (1 - ramp(0.058, 0.080, ax0)) * k;
  x *= 1 - 0.10 * neck;
  z = -0.004 + (z + 0.004) * (1 - 0.08 * neck);

  // Jaw and chin: a little narrower towards the chin, the chin itself a little higher
  const jaw = ramp(1.548, 1.490, y) * ramp(1.448, 1.474, y) * inFace * ramp(-0.035, 0.015, z) * k;
  const chin = ramp(1.500, 1.476, y) * ramp(1.448, 1.466, y) * front * k;
  x *= 1 - 0.095 * jaw - 0.05 * chin;
  y += 0.0026 * bell(y - 1.468, 0.019) * front * (1 - ramp(0.045, 0.07, ax0)) * k;

  // Cheeks a touch fuller
  z += 0.0014 * bell(Math.abs(x) - 0.038, 0.014) * bell(y - 1.540, 0.015) * front * k;

  // Nose: the whole of it smaller, not squeezed. It shrinks towards the face it stands on, and
  // the skin beside it stretches to follow.
  const ax = Math.abs(x), on = (1 - ramp(0.017, 0.036, ax)) * ramp(1.512, 1.528, y) * (1 - ramp(1.552, 1.590, y)) * ramp(0.060, 0.085, z) * k;
  const out = z - NOSE_Z, stands = (out + Math.hypot(out, 0.003)) / 2, tip = bell(y - 1.5375, 0.0110) * ramp(0.098, 0.116, z) * (1 - ramp(0.010, 0.024, ax)) * k;
  x *= 1 - 0.20 * on - 0.06 * tip;
  z -= 0.21 * on * stands + 0.0009 * bell(y - 1.5575, 0.0095) * bell(x, 0.011) * front * k;
  y += 0.0024 * bell(y - 1.5330, 0.0150) * on * ramp(0.090, 0.104, z);

  // Lips: slightly fuller, growing from the line where they meet
  const lips = (1 - ramp(0.022, 0.034, Math.abs(x))) * bell(y - MOUTH, 0.0125) * ramp(0.070, 0.090, z) * k;
  y = MOUTH + (y - MOUTH) * (1 + (y > MOUTH ? 0.13 : 0.08) * lips);
  z += 0.0007 * (bell(y - 1.5105, 0.0045) + bell(y - 1.4990, 0.0050)) * bell(x, 0.016) * ramp(0.085, 0.098, z) * k;

  // Brows: higher, with a soft arch, and a little thinner
  const brow = bell(y - 1.5915, 0.0100) * ramp(0.004, 0.012, Math.abs(x)) * (1 - ramp(0.052, 0.066, Math.abs(x))) * ramp(0.055, 0.080, z) * k;
  y = 1.5920 + (y - 1.5920) * (1 - 0.13 * brow) + brow * (0.0014 + 0.0010 * bell(Math.abs(x) - 0.038, 0.013));

  // Eyes: lids, lashes and ball grow round the same centre
  const dx = Math.abs(x) - EYE.x, dy = y - EYE.y, r = Math.hypot(dx, dy * 1.15), eye = (ball ? 1 : (1 - ramp(0.0170, 0.0340, r)) * ramp(0.030, 0.055, z)) * k;
  if (eye > 0) {
    x = side * (EYE.x + dx * (1 + 0.10 * eye));
    y = EYE.y + dy * (1 + (ball ? 0.10 : 0.135) * eye) + (ball ? 0 : 0.0005 * eye * ramp(0.002, 0.016, dx));
    z = EYE.z + (z - EYE.z) * (1 + (z > EYE.z ? 0.10 : 0) * eye);
  }
  return [x, y, z];
}

module.exports = { shapeLady };
