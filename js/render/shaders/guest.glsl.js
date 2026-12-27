'use strict';

/* Surfaces for a figure from outside the game. Nothing here knows her face: the textures are
 * shown as they were painted. Only her gown is changed, because its colour is a rule of the game. */

const GUEST = { SKIN: FIGURE.SKIN, HAIR: FIGURE.HAIR, EYE: FIGURE.EYE, PLAIN: FIGURE.LINEN, GOWN: 20, WHOLE: 21, METAL: 22 };

const GUEST_VS = `
#ifdef USE_SKINNING
#include <skinning_pars_vertex>
#endif
#include <morphtarget_pars_vertex>
attribute vec3 aShade;
varying vec3 vP;
varying vec3 vN;
varying vec2 vUv;
varying vec3 vShade;
void main() {
  mat4 pose = mat4(1.0);
  vec3 transformed = position;   // the name Three.js expects
#include <morphtarget_vertex>
#ifdef USE_SKINNING
  pose = bindMatrixInverse * (skinWeight.x * getBoneMatrix(skinIndex.x) + skinWeight.y * getBoneMatrix(skinIndex.y)
       + skinWeight.z * getBoneMatrix(skinIndex.z) + skinWeight.w * getBoneMatrix(skinIndex.w)) * bindMatrix;
#endif
  vec4 wp = modelMatrix * (pose * vec4(transformed, 1.0));
  vP = wp.xyz; vUv = uv; vShade = aShade;
  vN = transpose(inverse(mat3(modelMatrix))) * (mat3(pose) * normal);
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

/* How much of the gown is at this point: its paint has the gown's hue, lighter or darker.
 * Gold thread, skin and hair have another hue and keep their own colour. */
const GOWN_GLSL = `
uniform vec3 uCloth;           // the usual colour of her gown, as painted
uniform vec2 uHue;             // how far a hue may be from it: surely gown, surely not
float gownAt(vec3 c) {
  vec3 a = c / max(c.r + c.g + c.b, 0.02), b = uCloth / max(uCloth.r + uCloth.g + uCloth.b, 0.02);
  return 1.0 - smoothstep(uHue.x, uHue.y, distance(a, b));
}
float strengthOf(vec3 c) { return clamp(dot(c, vec3(0.30, 0.59, 0.11)) / max(dot(uCloth, vec3(0.30, 0.59, 0.11)), 0.02), 0.0, 2.5); }`;

const GUEST_FS = `
varying vec3 vP;
varying vec3 vN;
varying vec2 vUv;
varying vec3 vShade;
${NOISE_GLSL}
${LIGHT_GLSL}

uniform int uKind;
uniform vec3 uColor;
uniform vec3 uGlow;
uniform vec4 uBase;           // colour and opacity the file gives
uniform vec2 uPbr;            // roughness, metal
uniform vec3 uHas;            // relief and its depth, roughness map
uniform float uCut;           // less opaque than this is a hole; above 1, every opacity counts
uniform sampler2D tColor;
uniform sampler2D tRelief;
uniform sampler2D tOrm;

${FIGURE_SHADE_GLSL}
${GOWN_GLSL}

vec3 linear(vec3 c) { return pow(c, vec3(2.2)); }

void main() {
  vec4 tex = texture2D(tColor, vUv);
  float solid = uCut < 0.0 ? 1.0 : uCut > 1.0 ? clamp(tex.a * uBase.a * 1.15 + (ign(gl_FragCoord.xy) - 0.5) * 0.22 - 0.06, 0.0, 1.0) : clamp((tex.a * uBase.a - uCut) / max(fwidth(tex.a), 0.02) + 0.5, 0.0, 1.0);
  if (solid <= 0.0) discard;
  vec3 P = vP, N = normalize(vN), V = normalize(cameraPosition - P);
  vec3 a = dFdx(P), b = dFdy(P), flat3 = cross(a, b);
  if (dot(N, flat3) * dot(flat3, V) < 0.0) N = -N;               // the side of the surface we look at
  N = normalize(N + V * max(0.04 - dot(N, V), 0.0));
  vec3 G = N, bp = cross(b, N), ap = cross(N, a);
  vec2 s = dFdx(vUv), t = dFdy(vUv);
  vec3 U = bp * s.x + ap * t.x, W = bp * s.y + ap * t.y, T = dot(W, W) > 1e-16 ? normalize(W) : vec3(0.0, 1.0, 0.0);
  if (uHas.x > 0.5) {
    vec3 n = texture2D(tRelief, vUv).xyz * 2.0 - 1.0;
    float k = inversesqrt(max(max(dot(U, U), dot(W, W)), 1e-20)) * uHas.y;
    N = normalize(U * (n.x * k) - W * (n.y * k) + N * n.z);
  }
  vec2 orm = uHas.z > 0.5 ? texture2D(tOrm, vUv).gb : vec2(1.0);
  float ao = mix(1.0, screenAO(), 0.8);
  Mat m = Mat(linear(tex.rgb) * uBase.rgb, clamp(uPbr.x * orm.x, 0.08, 1.0), clamp(uPbr.y * orm.y, 0.0, 1.0), 0.0, vec3(0.0), 0.0);

  if (uKind == ${GUEST.SKIN}) { m.skin = 1.0; m.metal = 0.0; m.rough = max(m.rough, 0.38); }
  else if (uKind == ${GUEST.EYE}) { m.skin = 0.3; m.metal = 0.0; m.rough = min(m.rough, 0.14); }
  else if (uKind == ${GUEST.HAIR}) m.alb *= 1.3;
  else if (uKind == ${GUEST.GOWN} || uKind == ${GUEST.WHOLE}) {
    float gown = gownAt(tex.rgb), pile = strengthOf(tex.rgb);
    m.alb = mix(m.alb, uColor * (0.20 + 0.50 * pile), gown);
    m.metal *= 1.0 - gown;
    m.sheen = gown;
    m.skin = uKind == ${GUEST.WHOLE} ? 0.7 * (1.0 - gown) * step(0.18, tex.r - tex.b) : 0.0;
    m.emit = uGlow * (0.16 + 0.34 * smoothstep(0.85, 0.0, vP.y)) * pile * gown;
  } else m.metal *= 0.6;
  m.alb *= clamp(vShade, 0.0, 1.0);                             // on the rim of a thin triangle it can be read from outside, far below nought
  gl_FragColor = vec4(clamp(lightHer(P, N, G, V, T, m, ao), vec3(0.0), vec3(12.0)), solid);
}`;

/* The same as flat paint, for her picture in the window */
const GUEST_PAINT = {
  helpers: `uniform int uKind;\nuniform float uCut;\n${GOWN_GLSL}`,
  main: `
  vec4 tex = texture2D(tColor, vUv);
  if (tex.a < uCut) discard;
  c = tex.rgb * uTone;
  if (uKind == ${GUEST.GOWN} || uKind == ${GUEST.WHOLE}) {
    if (gownAt(tex.rgb) > 0.5) { pane = ${PANE.CLOTH}.0; c = vec3(0.45 + 0.35 * strengthOf(tex.rgb)); }
    else if (uKind == ${GUEST.GOWN}) pane = ${PANE.GOLD}.0;
    else if (dot(tex.rgb, vec3(0.333)) < 0.33) { pane = ${PANE.HAIR}.0; c *= 1.35; }
  } else if (uKind == ${GUEST.HAIR}) c *= 1.35;`,
};
