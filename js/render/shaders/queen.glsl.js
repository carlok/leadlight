'use strict';

/* The Queen: a modelled figure with painted textures. Her gown is painted dark red and
 * aubergine, but here only its weave is used: the colour comes from the glass she is made
 * of. Light falls on her exactly as on the sculpted girl (FIGURE_LIGHT_GLSL). */

const QUEEN = { SKIN: FIGURE.SKIN, HAIR: FIGURE.HAIR, LINEN: FIGURE.LINEN, VELVET: 10, DAMASK: 11, TRIM: 12, PROPS: 13 };

const QUEEN_VS = `
#include <skinning_pars_vertex>
attribute vec3 aShade;         // shading baked into the model's folds
varying vec3 vP;
varying vec3 vN;
varying vec3 vL;
varying vec2 vUv;
varying vec3 vShade;
void main() {
  mat4 bones = skinWeight.x * getBoneMatrix(skinIndex.x) + skinWeight.y * getBoneMatrix(skinIndex.y)
             + skinWeight.z * getBoneMatrix(skinIndex.z) + skinWeight.w * getBoneMatrix(skinIndex.w);
  mat4 pose = bindMatrixInverse * bones * bindMatrix;
  vec4 wp = modelMatrix * (pose * vec4(position, 1.0));
  vP = wp.xyz; vL = position; vUv = uv; vShade = aShade;
  vN = transpose(inverse(mat3(modelMatrix))) * (mat3(pose) * normal);
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

const QUEEN_FS = `
varying vec3 vP;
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

void main() {
  vec3 P = vP, N = normalize(vN), V = normalize(cameraPosition - P), T = vec3(0.0, 1.0, 0.0);
  if (dot(N, V) < 0.0) N = -N;
  vec3 G = N, paint = texture2D(tColor, vUv).rgb;
  vec2 orm = uHas.y > 0.5 ? texture2D(tOrm, vUv).gb : vec2(1.0, 0.0);
  float ao = mix(1.0, screenAO(), 0.8) * mix(1.0, vShade.g, 0.5);
  if (uKind == ${QUEEN.SKIN}) {
    // The mesh is coarse at the temples and would bend the thin ends of the brows, so they fade
    // into the skin just below them. Only what is darker than that skin changes.
    float side = min(vUv.x, 1.0 - vUv.x);
    vec3 bare = texture2D(tColor, vec2(vUv.x, 0.158)).rgb;
    float tail = smoothstep(0.265, 0.225, side) * smoothstep(0.138, 0.150, side) * smoothstep(0.088, 0.102, vUv.y) * smoothstep(0.157, 0.150, vUv.y);
    paint = mix(paint, bare, tail * smoothstep(0.01, 0.06, dot(bare - paint, vec3(0.333))));
  }
  Mat m = Mat(linear(paint), max(uRough * orm.x, 0.08), orm.y, 0.0, vec3(0.0), 0.0);
  if (uHas.x > 0.5) N = relief(N, P, texture2D(tRelief, vUv).xyz * 2.0 - 1.0, uKind == ${QUEEN.VELVET} ? 1.7 : 1.0);

  if (uKind == ${QUEEN.SKIN}) {
    bool eye = vUv.x < 0.214 && vUv.y > 0.786;
    m.skin = eye ? 0.3 : 1.0;
    if (eye) {
      // Eyelids are not modelled as moving parts, so a blink is drawn over the ball
      float y = (vL.y - 1.5700) / 0.0105, lid = smoothstep(1.35 - 2.6 * uBlink, 1.15 - 2.6 * uBlink, y);
      float across = (abs(vL.x) - 0.0323) / 0.0171;
      m.alb *= mix(0.42, 1.0, smoothstep(1.0, 0.25, y));                 // shade under the upper lid
      vec3 shut = linear(vec3(0.86, 0.66, 0.55)) * mix(0.08, 1.0, smoothstep(-0.34, -0.14, y - 0.35 * across * across));   // skin, down to the lashes
      m.alb = mix(shut, m.alb, lid);
      m.rough = mix(0.55, 0.10, lid);
      m.skin = mix(1.0, 0.3, lid);
      m.metal = 0.0;
    } else {
      vec2 pore = vec2(noise2(vL.xy * 900.0), noise2(vL.yx * 900.0 + 7.0)) - 0.5;
      N = normalize(N + vec3(pore, 0.0) * 0.05);
    }
  } else if (uKind == ${QUEEN.HAIR}) {
    vec3 a = dFdx(P), b = dFdy(P);
    vec2 s = dFdx(vUv), t = dFdy(vUv);
    T = (b * s.x - a * t.x) * sign(s.x * t.y - t.x * s.y);                // the way v grows, u standing still: along the hair
    T = dot(T, T) > 1e-16 ? normalize(T) : vec3(0.0, 1.0, 0.0);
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
  m.alb *= vShade;

  gl_FragColor = vec4(min(lightHer(P, N, G, V, T, m, ao), vec3(24.0)), 1.0);
}`;
