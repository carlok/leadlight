'use strict';

/* Screen-space passes: ambient occlusion, light shafts, bloom, final grade. */

const DEPTH_GLSL = `
uniform sampler2D tDepth;
uniform mat4 uInvProj;
vec3 viewPos(vec2 uv) {
  vec4 p = uInvProj * vec4(vec3(uv, texture2D(tDepth, uv).r) * 2.0 - 1.0, 1.0);
  return p.xyz / p.w;
}
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }`;

const AO_FS = `
varying vec2 vUv;
${DEPTH_GLSL}
uniform sampler2D tNormal;
uniform mat4 uProj;
void main() {
  if (texture2D(tDepth, vUv).r >= 1.0) { gl_FragColor = vec4(1.0); return; }
  vec3 P = viewPos(vUv), N = normalize(texture2D(tNormal, vUv).xyz * 2.0 - 1.0);
  float a0 = ign(gl_FragCoord.xy) * 6.2831, occ = 0.0;
  vec3 T = normalize(cross(N, abs(N.y) < 0.9 ? vec3(0, 1, 0) : vec3(1, 0, 0))), B = cross(N, T);
  const int S = 16;
  for (int i = 0; i < S; i++) {
    float f = (float(i) + 0.5) / float(S), th = a0 + float(i) * 2.39996;
    float r = sqrt(f), radius = mix(0.12, 0.95, fract(f * 7.0 + a0));
    vec3 q = P + (T * cos(th) * r + B * sin(th) * r + N * sqrt(1.0 - f) ) * radius * mix(0.3, 1.0, f) + N * 0.015;
    vec4 c = uProj * vec4(q, 1.0);
    vec2 s = c.xy / c.w * 0.5 + 0.5;
    float z = viewPos(s).z;
    occ += step(q.z + 0.02, z) * smoothstep(1.0, 0.0, abs(P.z - z) / 1.6);
  }
  float ao = 1.0 - occ / float(S);
  gl_FragColor = vec4(ao * ao, 0.0, 0.0, 1.0);
}`;

/* Depth-aware 5x5 blur, used for occlusion and shafts. */
const BLUR_FS = `
varying vec2 vUv;
${DEPTH_GLSL}
uniform sampler2D tSrc;
uniform vec2 uStep;
void main() {
  float z0 = viewPos(vUv).z, wSum = 0.0;
  vec4 c = vec4(0.0);
  for (int i = -4; i <= 4; i++) {
    vec2 uv = vUv + uStep * float(i);
    float w = exp(-float(i * i) * 0.11) * exp(-abs(viewPos(uv).z - z0) * 2.2 / (1.0 - z0 * 0.06));
    c += texture2D(tSrc, uv) * w; wSum += w;
  }
  gl_FragColor = c / wSum;
}`;

/* March each view ray through the nave and gather coloured light off the dust.
 * The colour at every step comes from the same windows as the floor. */
const SHAFTS_FS = `
varying vec2 vUv;
${NOISE_GLSL}
${LIGHT_GLSL}
uniform sampler2D tDepth;
uniform mat4 uInvProj;
uniform mat4 uCamWorld;
uniform float uDensity;
void main() {
  vec4 v = uInvProj * vec4(vec3(vUv, texture2D(tDepth, vUv).r) * 2.0 - 1.0, 1.0);
  vec3 end = (uCamWorld * vec4(v.xyz / v.w, 1.0)).xyz, ro = cameraPosition, rd = end - ro;
  float tMax = length(rd); rd /= tMax;
  // Only the box the beams can reach
  vec3 a = (vec3(-8.0, -0.32, 0.0) - ro) / rd, b = (vec3(8.0, 5.8, 13.0) - ro) / rd;
  vec3 lo = min(a, b), hi = max(a, b);
  float t0 = max(max(lo.x, lo.y), max(lo.z, 0.0)), t1 = min(min(hi.x, hi.y), min(hi.z, tMax));
  // Haze behind a hanging screen is seen through its glass
  vec3 screen = vec3(1.0);
  if (uHasPanel1 > 0.5 && ro.z > uPanel1Y && rd.z < 0.0) {
    vec3 X = ro + rd * ((uPanel1Y - ro.z) / rd.z);
    screen = textureLod(tTrans1, vec2(X.x + 8.0, X.y) / vec2(16.0, 6.0), 0.5).rgb * 0.94 + 0.06;
  }
  // Standing inside a beam, its haze would paint the dark floor in colours she cannot
  // stand on. So from her own height the air is thin, and thinnest over the floor.
  float thin = uNearFade > 0.5 ? mix(0.06, 0.42, smoothstep(0.05, 1.2, end.y)) : 1.0;
  vec3 sum = vec3(0.0);
  if (t1 > t0) {
    const int S = 30;
    float dt = (t1 - t0) / float(S), j = ign(gl_FragCoord.xy);
    for (int i = 0; i < S; i++) {
      vec3 P = ro + rd * (t0 + (float(i) + j) * dt);
      vec3 bits = airBits(P, 1.0 + P.z * 0.28);
      if (bits.r + bits.g + bits.b < 0.004) continue;
      vec3 q = P * 0.16 + vec3(uSun.w * 0.006, -uSun.w * 0.004, uSun.w * 0.003);
      float smoke = texture2D(tStone, q.xy + q.z * 0.6).r * 0.6 + texture2D(tStone, q.zy * 1.7 + q.x * 0.9).r * 0.4;
      vec2 uz = vec2(P.x + 8.0 + P.z * uSun.x, P.y + P.z * uSun.y) / vec2(16.0, 6.0);
      vec4 g = textureLod(tGlass0, uz, 3.2 + P.z * 0.25);   // panes streak the beam
      float clear = uNearFade > 0.5 ? smoothstep(0.6, 5.0, t0 + (float(i) + j) * dt) : 1.0;
      sum += clear * bitsToColor(bits) * (0.35 + 1.3 * smoke * smoke) * (0.35 + 1.1 * g.r * g.g) * dt * (P.z < uPanel1Y ? screen : vec3(1.0));
    }
    float mu = dot(rd, sunDir()), gg = 0.42;             // forward scattering
    sum *= thin * uSunCol * uDensity * (1.0 - gg * gg) / pow(1.0 + gg * gg - 2.0 * gg * mu, 1.5);
  }
  gl_FragColor = vec4(sum, 1.0);
}`;

/* A real lens keeps one distance sharp. Used by the tale and the title only. */
const LENS_FS = `
varying vec2 vUv;
${DEPTH_GLSL}
uniform sampler2D tScene;
uniform float uFocus;
uniform float uAperture;
uniform vec2 uTexel;
float blurAt(vec2 uv) { float z = -viewPos(uv).z; return clamp(abs(1.0 / uFocus - 1.0 / z) * uAperture, 0.0, 1.0) * (z < uFocus ? 0.75 : 1.0); }
void main() {
  float c0 = blurAt(vUv), a0 = ign(gl_FragCoord.xy) * 6.2831, w = 1.0;
  vec3 sum = min(texture2D(tScene, vUv).rgb, vec3(12.0));
  for (int i = 1; i < 44; i++) {
    float r = sqrt(float(i) / 44.0), th = a0 + float(i) * 2.39996;
    vec2 uv = vUv + vec2(cos(th), sin(th)) * r * uTexel * 22.0;
    float c = blurAt(uv), k = smoothstep(r - 0.12, r + 0.05, max(c, min(c0, c + 0.25)));
    sum += min(texture2D(tScene, uv).rgb, vec3(12.0)) * k; w += k;
  }
  gl_FragColor = vec4(sum / w, c0);
}`;

const DOWN_FS = `
varying vec2 vUv;
uniform sampler2D tSrc;
uniform vec2 uTexel;
uniform float uFirst;
vec3 s(vec2 o) {
  vec3 c = texture2D(tSrc, vUv + o * uTexel).rgb;
  return uFirst > 0.5 ? c / (1.0 + max(c.r, max(c.g, c.b)) * 0.12) : c;   // tame fireflies
}
void main() {
  vec3 c = s(vec2(0)) * 0.125;
  c += (s(vec2(-1, -1)) + s(vec2(1, -1)) + s(vec2(-1, 1)) + s(vec2(1, 1))) * 0.125;
  c += (s(vec2(-2, 0)) + s(vec2(2, 0)) + s(vec2(0, -2)) + s(vec2(0, 2))) * 0.0625;
  c += (s(vec2(-2, -2)) + s(vec2(2, -2)) + s(vec2(-2, 2)) + s(vec2(2, 2))) * 0.03125;
  gl_FragColor = vec4(c, 1.0);
}`;

const UP_FS = `
varying vec2 vUv;
uniform sampler2D tSrc;
uniform vec2 uTexel;
uniform float uGain;
void main() {
  vec3 c = texture2D(tSrc, vUv).rgb * 4.0;
  c += (texture2D(tSrc, vUv + uTexel * vec2(-1, 0)).rgb + texture2D(tSrc, vUv + uTexel * vec2(1, 0)).rgb
      + texture2D(tSrc, vUv + uTexel * vec2(0, -1)).rgb + texture2D(tSrc, vUv + uTexel * vec2(0, 1)).rgb) * 2.0;
  c += texture2D(tSrc, vUv + uTexel * vec2(-1, -1)).rgb + texture2D(tSrc, vUv + uTexel * vec2(1, -1)).rgb
     + texture2D(tSrc, vUv + uTexel * vec2(-1, 1)).rgb + texture2D(tSrc, vUv + uTexel * vec2(1, 1)).rgb;
  gl_FragColor = vec4(c / 16.0 * uGain, 1.0);
}`;

const GRADE_FS = `
varying vec2 vUv;
uniform sampler2D tScene;
uniform sampler2D tShafts;
uniform sampler2D tBloom;
uniform float uExposure;
uniform float uBloom;
uniform float uGrain;
uniform float uTime;
uniform vec2 uRes;
uniform sampler2D tLens;
uniform float uLens;
uniform vec4 uCrack;        // colour, amount

// ACES filmic curve (Stephen Hill's fit)
vec3 aces(vec3 c) {
  const mat3 A = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777);
  const mat3 B = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602);
  c = mix(c, A * c, 0.30);          // little crosstalk: stained glass must stay saturated
  c = (c * (c + 0.0245786) - 0.000090537) / (c * (0.983729 * c + 0.4329510) + 0.238081);
  return clamp(mix(c * 1.12, B * c, 0.30), 0.0, 1.0);
}
void main() {
  vec2 q = vUv - 0.5;
  vec3 c = texture2D(tScene, vUv).rgb;
  if (uLens > 0.5) { 
    vec4 l = vec4(0.0);
    for (int i = 0; i < 9; i++) l += texture2D(tLens, vUv + (vec2(mod(float(i), 3.0), floor(float(i) / 3.0)) - 1.0) * 2.6 / uRes);
    l /= 9.0; l.a = min(l.a, texture2D(tLens, vUv).a * 1.2);          // never smear the background over her edge
    c = mix(c, l.rgb, smoothstep(0.06, 0.26, l.a)); }
  // The air is drawn small; a wide tap hides its steps along her outline
  vec3 air = texture2D(tShafts, vUv).rgb * 0.2;
  for (int i = 0; i < 8; i++) { float a = float(i) * 0.7854 + 0.3; air += texture2D(tShafts, vUv + vec2(cos(a), sin(a)) * 4.6 / uRes).rgb * 0.1; }
  c += air;
  c = mix(c, texture2D(tBloom, vUv).rgb, uBloom);
  c *= uExposure * (1.0 - 0.62 * smoothstep(0.18, 0.62, dot(q, q) * 1.15));
  if (uCrack.w > 0.0) {
    // Through her own eyes: the edges of sight craze like glass about to go
    vec2 p = q * vec2(uRes.x / uRes.y, 1.0) * 7.0, g = floor(p), f = fract(p);
    float d1 = 9.0, d2 = 9.0;
    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
      vec2 o = vec2(float(i), float(j)), n = g + o;
      vec2 r = o + fract(sin(vec2(dot(n, vec2(127.1, 311.7)), dot(n, vec2(269.5, 183.3)))) * 43758.5453) - f;
      float d = dot(r, r);
      if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
    }
    float reach = smoothstep(0.62 - 0.50 * uCrack.w, 0.80, length(q) * 1.35);
    float line = smoothstep(0.055, 0.0, sqrt(d2) - sqrt(d1)) * reach;
    c = mix(c, c * 0.45 + uCrack.rgb * 0.10, reach * uCrack.w * 0.8) + (uCrack.rgb + vec3(0.25, 0.12, 0.05)) * line * uCrack.w * 1.3;
  }
  c = aces(c);
  c = mix(c * 12.92, 1.055 * pow(max(c, vec3(1e-5)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
  vec2 n = floor(vUv * uRes) + fract(uTime * 13.7) * 311.0;
  float g = fract(sin(dot(n, vec2(12.9898, 78.233))) * 43758.5453) + fract(sin(dot(n, vec2(39.346, 11.135))) * 24634.6345) - 1.0;
  c += g * uGrain * (1.0 - 0.6 * dot(c, vec3(0.33)));
  gl_FragColor = vec4(c, 1.0);
}`;
