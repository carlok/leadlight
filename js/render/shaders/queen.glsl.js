'use strict';

/* The Queen: a modelled figure with painted textures. Her gown is painted dark red and
 * aubergine, but here only its weave is used: the colour comes from the glass she is made
 * of. Light falls on her exactly as on the sculpted girl (FIGURE_LIGHT_GLSL). */

const QUEEN = { SKIN: FIGURE.SKIN, HAIR: FIGURE.HAIR, LINEN: FIGURE.LINEN, VELVET: 10, DAMASK: 11, TRIM: 12, PROPS: 13 };

const QUEEN_VS = `
#include <skinning_pars_vertex>
attribute vec3 aShade;         // shading baked into the model's folds
attribute vec3 aStrand;        // hair: the way it runs
varying vec3 vP;
varying vec3 vN;
varying vec3 vL;
varying vec2 vUv;
varying vec3 vShade;
varying vec3 vStrand;
void main() {
  mat4 bones = skinWeight.x * getBoneMatrix(skinIndex.x) + skinWeight.y * getBoneMatrix(skinIndex.y)
             + skinWeight.z * getBoneMatrix(skinIndex.z) + skinWeight.w * getBoneMatrix(skinIndex.w);
  mat4 pose = bindMatrixInverse * bones * bindMatrix;
  vec4 wp = modelMatrix * (pose * vec4(position, 1.0));
  vP = wp.xyz; vL = position; vUv = uv; vShade = aShade;
  vN = transpose(inverse(mat3(modelMatrix))) * (mat3(pose) * normal);
  vStrand = mat3(modelMatrix) * (mat3(pose) * aStrand);
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

const QUEEN_FACE_GLSL = `
/* Distance to a line, and how far along it, for liner and brows */
vec2 stroke(vec2 p, vec2 a, vec2 b) { vec2 d = b - a; float k = clamp(dot(p - a, d) / dot(d, d), 0.0, 1.0); return vec2(length(p - a - d * k), k); }

/* Her face. The painted brows sit low and straight and the skin is freckled, so they are taken
 * out and drawn again from the position on the face, which stays sharp in any close-up. */
vec3 makeUp(vec3 paint, inout float gloss) {
  float u = abs(vUv.x - 0.4825), v = vUv.y, ax = abs(vL.x);
  if (v > 0.62 || u > 0.40) return paint;
  vec3 calm = texture2D(tColor, vUv, 3.0).rgb;
  paint = mix(paint, max(paint, calm), 0.75 * smoothstep(0.23, 0.27, v) * smoothstep(0.46, 0.41, v) * smoothstep(0.12, 0.17, u));

  float old = smoothstep(0.050, 0.075, u) * smoothstep(0.365, 0.345, u) * smoothstep(0.088, 0.100, v) * smoothstep(0.163, 0.152, v);
  paint = mix(paint, mix(texture2D(tColor, vec2(vUv.x, 0.086)).rgb, texture2D(tColor, vec2(vUv.x, 0.164)).rgb, smoothstep(0.09, 0.16, v)), old);

  // Brows: a soft start, an arch two thirds of the way out, a fine end
  float s = clamp((ax - 0.0118) / 0.0440, 0.0, 1.0), line = 1.5908 + 0.0088 * sin(2.05 * s) - 0.0066 * s * s * s;
  float thick = mix(0.00235, 0.0004, pow(s, 1.3)), off = (vL.y - line) / thick;
  float hairs = 0.62 + 0.38 * noise2(vec2(ax * 2600.0 - vL.y * 1500.0, vL.y * 700.0));
  float brow = smoothstep(1.35, 0.35, abs(off)) * hairs * smoothstep(0.0100, 0.0165, ax) * smoothstep(0.0565, 0.0535, ax);
  paint = mix(paint, vec3(0.27, 0.145, 0.095), 0.86 * brow);

  // Lids: a warm shade up to the crease, a dark line along the lashes that runs out in a point
  float across = smoothstep(0.075, 0.12, u) * smoothstep(0.31, 0.27, u);
  paint = mix(paint, paint * vec3(0.80, 0.60, 0.58), 0.60 * across * smoothstep(0.158, 0.178, v) * smoothstep(0.204, 0.196, v));
  float outer = smoothstep(0.09, 0.28, u);
  float liner = smoothstep(0.1905 - 0.006 * outer, 0.1955 - 0.004 * outer, v) * smoothstep(0.216, 0.204, v) * smoothstep(0.085, 0.105, u) * smoothstep(0.292, 0.280, u);
  vec2 w = stroke(vec2(ax, vL.y), vec2(0.0470, 1.5732), vec2(0.0535, 1.5772));
  liner = max(liner, smoothstep(1.0, 0.4, w.x / mix(0.0012, 0.0002, w.y)) * step(0.0, vL.z));
  paint = mix(paint, vec3(0.085, 0.040, 0.035), 0.92 * liner);

  // Lips: rose, with a shine along the lower one
  float lip = smoothstep(0.245, 0.315, paint.r - paint.g) * smoothstep(0.16, 0.145, u) * smoothstep(0.468, 0.480, v) * smoothstep(0.590, 0.575, v);
  paint = mix(paint, paint * vec3(1.06, 0.76, 0.80), lip * 0.85);
  gloss = lip;

  // Colour high on the cheeks
  vec2 c = (vec2(ax, vL.y) - vec2(0.047, 1.5455)) / vec2(0.017, 0.012);
  return mix(paint, paint * vec3(1.03, 0.74, 0.74), 0.26 * exp(-dot(c, c)));
}`;

/* The same figure as flat paint, for her picture in the window */
const QUEEN_PAINT = {
  helpers: `uniform int uKind;\n${QUEEN_FACE_GLSL}`,
  main: `
  c = texture2D(tColor, vUv).rgb;
  float gloss = 0.0;
  if (uKind == ${QUEEN.SKIN}) { if (!(vUv.x < 0.214 && vUv.y > 0.786)) c = makeUp(c, gloss); c *= 1.10; }
  else if (uKind == ${QUEEN.HAIR}) c *= 1.35;
  else if (uKind == ${QUEEN.VELVET}) c = vec3(0.60 + 0.30 * dot(c, vec3(0.333)) / 0.165);
  else if (uKind == ${QUEEN.DAMASK}) c = vec3(mix(0.50, 1.0, smoothstep(0.065, 0.125, c.g)));
  else c = pow(c, vec3(0.7)) * 1.15;`,
};

const QUEEN_FS = `
varying vec3 vP;
varying vec3 vStrand;
varying vec3 vN;
varying vec3 vL;
varying vec2 vUv;
varying vec3 vShade;
${NOISE_GLSL}
${LIGHT_GLSL}

uniform int uKind;
uniform vec3 uColor;          // the glass she is made of
uniform vec3 uGlow;           // light held inside it
uniform float uRough;
uniform float uBlink;         // 0 open, 1 shut
uniform sampler2D tColor;
uniform sampler2D tRelief;
uniform sampler2D tOrm;       // occlusion, roughness, metal
uniform vec2 uHas;            // relief, orm

${FIGURE_SHADE_GLSL}

vec3 linear(vec3 c) { return pow(c, vec3(2.2)); }

/* Relief without stored tangents: the directions of u and v come from the screen */
vec3 relief(vec3 N, vec3 P, vec3 n, float depth) {
  vec3 a = dFdx(P), b = dFdy(P);
  vec2 s = dFdx(vUv), t = dFdy(vUv);
  vec3 bp = cross(b, N), ap = cross(N, a);
  vec3 T = bp * s.x + ap * t.x, B = bp * s.y + ap * t.y;
  float k = inversesqrt(max(max(dot(T, T), dot(B, B)), 1e-20));
  return normalize(T * (n.x * k * depth) - B * (n.y * k * depth) + N * n.z);
}

${QUEEN_FACE_GLSL}

void main() {
  vec3 P = vP, N = normalize(vN), V = normalize(cameraPosition - P), T = vec3(0.0, 1.0, 0.0);
  if (dot(N, V) < 0.0) N = -N;
  vec3 G = N, paint = texture2D(tColor, vUv).rgb;
  vec2 orm = uHas.y > 0.5 ? texture2D(tOrm, vUv).gb : vec2(1.0, 0.0);
  float ao = mix(1.0, screenAO(), 0.8) * mix(1.0, vShade.g, 0.5);
  bool eye = uKind == ${QUEEN.SKIN} && vUv.x < 0.214 && vUv.y > 0.786;
  float gloss = 0.0;
  if (eye) paint = texture2D(tColor, vec2(0.110, 0.890) + (vUv - vec2(0.110, 0.890)) * vec2(0.80, 0.86)).rgb;     // a larger iris
  else if (uKind == ${QUEEN.SKIN} && vP.y > 0.0) paint = makeUp(paint, gloss);
  Mat m = Mat(linear(paint), max(uRough * orm.x, 0.08), orm.y, 0.0, vec3(0.0), 0.0);
  if (uHas.x > 0.5) N = relief(N, P, texture2D(tRelief, vUv).xyz * 2.0 - 1.0, uKind == ${QUEEN.VELVET} ? 1.7 : 1.0);

  if (uKind == ${QUEEN.SKIN}) {
    m.skin = eye ? 0.3 : 1.0;
    if (eye) {
      // Eyelids are not modelled as moving parts, so a blink is drawn over the ball
      float y = (vL.y - 1.5706) / 0.0118, lid = smoothstep(1.35 - 2.6 * uBlink, 1.15 - 2.6 * uBlink, y);
      float across = (abs(vL.x) - 0.0323) / 0.0190;
      m.alb *= mix(0.42, 1.0, smoothstep(1.0, 0.25, y));                 // shade under the upper lid
      vec3 shut = linear(vec3(0.86, 0.66, 0.55)) * mix(0.08, 1.0, smoothstep(-0.34, -0.14, y - 0.35 * across * across));   // skin, down to the lashes
      m.alb = mix(shut, m.alb, lid);
      m.rough = mix(0.55, 0.10, lid);
      m.skin = mix(1.0, 0.3, lid);
      m.metal = 0.0;
    } else {
      m.rough = mix(m.rough, 0.30, gloss); m.skin = mix(1.0, 0.5, gloss);
      vec2 pore = vec2(noise2(vL.xy * 900.0), noise2(vL.yx * 900.0 + 7.0)) - 0.5;
      N = normalize(N + vec3(pore, 0.0) * 0.035);
    }
  } else if (uKind == ${QUEEN.HAIR}) {
    T = dot(vStrand, vStrand) > 1e-6 ? normalize(vStrand) : T;
    m.alb *= 1.5;
  } else if (uKind == ${QUEEN.VELVET}) {
    float pile = dot(paint, vec3(0.333)) / 0.165;
    m.alb = uColor * (0.22 + 0.42 * pile) * mix(0.55, 1.0, vShade.g);
    m.sheen = 1.5;
    // Her colour is a rule of the game, so the cloth holds some of it in any light; most near
    // the floor, where it remembers being glass
    m.emit = uGlow * (0.16 + 0.34 * smoothstep(1.0, 0.0, vL.y)) * pile * mix(0.5, 1.0, vShade.g);
  } else if (uKind == ${QUEEN.DAMASK}) {
    float motif = smoothstep(0.065, 0.125, paint.g), weave = paint.r / 0.40;
    m.alb = uColor * mix(0.62, 1.55, motif) * (0.4 + 0.6 * weave);
    m.sheen = 0.9;
    m.emit = uGlow * (0.22 + 1.25 * motif);
  } else if (uKind == ${QUEEN.TRIM}) {
    float field = (1.0 - smoothstep(0.25, 0.6, orm.y)) * smoothstep(0.10, 0.22, paint.r - paint.g);
    m.alb = mix(m.alb, uColor * 0.8, field);                              // the red ground of the braid; its gold stays gold
    m.emit = uGlow * 0.25 * field;
    m.metal *= 0.55; m.alb *= 1.25;
  } else if (uKind == ${QUEEN.LINEN}) {
    m.sheen = 0.5;
  } else {
    float jewel = step(3.0, vUv.x * 8.0) * step(vUv.x * 8.0, 4.0);        // the ruby swatch
    m.alb = mix(m.alb, uColor, jewel);
    m.emit = uGlow * 0.7 * jewel;
    m.metal *= 0.5; m.alb *= 1.0 + 0.5 * orm.y;                           // gold with candles all round it, not in a dark room
  }
  m.alb *= clamp(vShade, 0.0, 1.0);                             // on the rim of a thin triangle it can be read from outside, far below nought

  gl_FragColor = vec4(clamp(lightHer(P, N, G, V, T, m, ao), vec3(0.0), vec3(12.0)), 1.0);
}`;
