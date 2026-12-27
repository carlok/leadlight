'use strict';

/* Her own window: the narrow light she stepped out of. Her picture in it is made from the
 * figure herself, so whoever walks the hall is also who is missing from the glass.
 *
 *   HER_RAW_*    the figure seen from the front, flat: paint, folds, and which part it is
 *   HER_BAKE_FS  that picture cut into pieces of glass with lead between them
 *   HER_FS       the window: border, quarries, canopy, and her place, full or empty
 *   HER_GLSL     the same picture worn by the figure while she comes out of the wall */

const HER = { W: 1.1, H: 1.5, DOWN: 0.06 };            // the picture in metres, and how far it reaches below her feet
const PANE = { SKIN: 1, HAIR: 2, LINEN: 3, CLOTH: 4, FRONT: 5, GOLD: 6, JEWEL: 7 };

const HER_GLSL = `
uniform sampler2D tHerCol;     // rgb paint, a: takes the colour of her glass
uniform sampler2D tHerLead;    // r clear of lead, g inside her, b when it is set (0 hem, 1 crown), a random
vec2 herUv(vec2 p) { return (p + vec2(${(HER.W / 2).toFixed(3)}, ${HER.DOWN.toFixed(3)})) / vec2(${HER.W.toFixed(3)}, ${HER.H.toFixed(3)}); }
vec3 herPane(vec2 uv, vec3 glass) { vec4 c = texture2D(tHerCol, uv); c.rgb *= c.rgb; return mix(c.rgb, glass * c.r, c.a); }
`;

const HER_RAW_VS = `
#ifdef USE_SKINNING
#include <skinning_pars_vertex>
#endif
varying vec3 vN;
varying vec3 vL;
varying vec2 vUv;
void main() {
  mat4 pose = mat4(1.0);
#ifdef USE_SKINNING
  pose = bindMatrixInverse * (skinWeight.x * getBoneMatrix(skinIndex.x) + skinWeight.y * getBoneMatrix(skinIndex.y)
       + skinWeight.z * getBoneMatrix(skinIndex.z) + skinWeight.w * getBoneMatrix(skinIndex.w)) * bindMatrix;
#endif
  vL = position; vUv = uv;
  vN = mat3(modelMatrix) * (mat3(pose) * normal);
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * (pose * vec4(position, 1.0));
}`;

/* PAINT sets c, the colour as a glass painter would lay it on; for cloth only its strength counts.
 * It may also set pane, the kind of glass, where one material holds several. */
const HER_RAW_FS = PAINT => `
varying vec3 vN;
varying vec3 vL;
varying vec2 vUv;
uniform float uPane;
uniform vec3 uTone;
uniform sampler2D tColor;
${NOISE_GLSL}
${PAINT.helpers || ''}
void main() {
  vec3 c = uTone, N = normalize(vN);
  float pane = uPane;
  if (N.z < 0.0) N = -N;
  ${PAINT.main || ''}
  float fold = smoothstep(0.05, 0.95, dot(N, normalize(vec3(-0.45, 0.40, 0.80))));
  c *= mix(pane < 1.5 ? 0.80 : 0.42, 1.0, fold);
  gl_FragColor = vec4(clamp(c, 0.0, 1.0), pane / 15.0);
}`;

const HER_BAKE_FS = `
varying vec2 vUv;
uniform sampler2D tRaw;
uniform float uOut;
${NOISE_GLSL}
const vec2 SIZE = vec2(${HER.W.toFixed(3)}, ${HER.H.toFixed(3)});
vec4 raw(vec2 p) { return texture2D(tRaw, p / SIZE); }
/* Gold lies on the cloth as silver stain, without lead; the crown is cut out on its own */
float team(vec2 p) {
  float k = floor(raw(p).a * 15.0 + 0.5);
  return k > ${PANE.GOLD - 0.5} ? (p.y > ${(1.17 + HER.DOWN).toFixed(3)} ? 8.0 : 4.0) : k;
}
/* Voronoi: distance to the nearest border, and the point of the cell we are in */
vec3 cells(vec2 x) {
  vec2 n = floor(x), f = fract(x), mr = vec2(0.0), mg = vec2(0.0);
  float d = 9.0, e = 9.0;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 g = vec2(float(i), float(j)), r = g + 0.15 + 0.7 * hash22(n + g) - f;
    float q = dot(r, r);
    if (q < d) { d = q; mr = r; mg = g; }
  }
  for (int j = -2; j <= 2; j++) for (int i = -2; i <= 2; i++) {
    vec2 g = mg + vec2(float(i), float(j)), r = g + 0.15 + 0.7 * hash22(n + g) - f;
    if (dot(mr - r, mr - r) > 1e-5) e = min(e, dot(0.5 * (mr + r), normalize(r - mr)));
  }
  return vec3(e, x + mr);
}
void main() {
  vec2 p = vUv * SIZE;
  float me = team(p), edge = 1.0;
  for (int k = 1; k <= 4; k++) for (int i = 0; i < 12; i++) {
    float a = float(i) * 0.5236 + float(k) * 0.26, r = float(k) * 0.0030, it = team(p + vec2(cos(a), sin(a)) * r);
    if (it != me) edge = min(edge, it * me < 0.5 ? r * 0.55 : r);       // heavier lead round the whole of her
  }
  bool cloth = me > 3.5 && me < 5.5, hair = me > 1.5 && me < 2.5;
  vec2 scale = cloth ? vec2(9.0, 5.4) : vec2(13.0, 8.0), at = p;
  float rnd = hash21(vec2(me, 4.0));
  if (cloth || hair) {
    vec3 c = cells(p * scale + me * 3.7);
    edge = min(edge, c.x / scale.x);
    at = (c.yz - me * 3.7) / scale;
    rnd = hash21(floor(c.yz * 8.0) + me);
  } else at.y = me < 1.5 ? (p.y > 1.0 ? 1.16 : 0.76) : me > 7.5 ? 1.33 : 0.84;
  float clear = smoothstep(0.0032, 0.0062, edge);
  if (uOut > 0.5) {
    gl_FragColor = vec4(clear, step(0.5, me), clamp((at.y - ${HER.DOWN.toFixed(3)}) / 1.32 * 0.82 + rnd * 0.18, 0.02, 0.98), rnd);
    return;
  }
  vec4 c = raw(p);
  float streak = fbm(p * vec2(26.0, 9.0) + rnd * 20.0) - 0.5, k = floor(c.a * 15.0 + 0.5);
  if (cloth && k < ${PANE.GOLD - 0.5}) {
    float strength = mix(dot(raw(at).rgb, vec3(0.333)), dot(c.rgb, vec3(0.333)), 0.65);
    c = vec4(vec3(strength * (0.78 + 0.44 * rnd) + 0.10 * streak), 1.0);
  } else c = vec4(c.rgb * (1.0 + 0.25 * streak), k > ${PANE.JEWEL - 0.5} ? 1.0 : 0.0);
  gl_FragColor = clamp(c, 0.0, 1.0);
}`;

const HER_FS = `
varying vec3 vP;
${NOISE_GLSL}
${LIGHT_GLSL}
${HER_GLSL}
uniform vec4 uHerWin;          // middle, foot, half width, height to the springing
uniform float uHerTop;         // height from foot to point
uniform vec3 uGoalCol;         // the glass she must be made of to come home
uniform vec4 uHer;             // how much of her is back, light behind the glass, her place calling, seconds

float archAt(float x) { x = min(abs(x) / uHerWin.z, 1.0) + 0.55; return uHerWin.w + (uHerTop - uHerWin.w) * sqrt(max(2.4025 - x * x, 0.0)) / 1.4491; }

void main() {
  vec2 p = vP.xy - uHerWin.xy;
  float ax = abs(p.x), slope = (archAt(ax + 0.004) - archAt(ax)) / 0.004;
  float edge = min(uHerWin.z - ax, (archAt(ax) - p.y) / sqrt(1.0 + slope * slope));
  edge = min(edge, p.y);

  // Pale painted quarries, so that she is the only strong colour in it
  float lead, rnd, along = p.y < uHerWin.w ? p.y : uHerWin.w + ax * 1.6;
  vec3 tint;
  vec2 q = vec2(p.x / 0.150 + p.y / 0.215, p.x / 0.150 - p.y / 0.215), f = abs(fract(q) - 0.5);
  rnd = hash21(floor(q));
  lead = (0.5 - max(f.x, f.y)) * 0.120;
  vec2 o = fract(q) - 0.5;
  float r = length(o), leaf = abs(r - 0.17 - 0.07 * cos(atan(o.y, o.x) * 4.0));
  tint = mix(vec3(0.56, 0.60, 0.50), vec3(0.72, 0.68, 0.52), rnd) * (0.62 + 0.38 * smoothstep(0.012, 0.035, leaf));

  // A ring of gold behind her head
  vec2 h = p - vec2(0.012, 1.215);
  float hr = length(h), ha = fract(atan(h.y, h.x) / 6.28318 * 12.0);
  if (hr < 0.235) {
    lead = min(0.235 - hr, hr > 0.19 ? min(ha, 1.0 - ha) * hr * 0.52 : 9.0); lead = min(lead, abs(hr - 0.19));
    tint = hr > 0.19 ? vec3(0.95, 0.60, 0.15) : vec3(0.80, 0.58, 0.24) * (0.75 + 0.25 * smoothstep(0.2, 0.5, abs(ha - 0.5) * 2.0));
    rnd = hash21(vec2(floor(ha * 12.0), 7.0));
  }
  // The canopy over her: a trefoil arch under a gable, and a small rose above it
  float gable = 1.93 - ax * 0.95, opening = min(length(vec2(ax, p.y - 1.50)) - 0.235, length(vec2(ax - 0.27, p.y - 1.38)) - 0.17);
  if (p.y > 1.38 && opening > 0.0 && p.y < gable) {
    lead = min(min(opening, (gable - p.y) * 0.725), p.y - 1.38);
    float band = min((gable - p.y) * 0.725, 0.06);
    tint = mix(vec3(0.86, 0.72, 0.46), vec3(1.00, 0.66, 0.20), step(band, 0.030)) * (0.6 + 0.4 * smoothstep(0.002, 0.008, abs(band - 0.030)));
  } else if (p.y >= gable) {
    vec2 c = p - vec2(0.0, uHerTop - 0.46);
    float cr = length(c), a = atan(c.x, c.y) / 6.28318 * 6.0, petal = cr - 0.105 - 0.085 * abs(cos(a * 3.14159));
    if (cr < 0.225) {
      lead = min(0.225 - cr, abs(petal) * 0.8);
      if (cr < 0.05) { lead = min(lead, 0.05 - cr); tint = vec3(1.0, 0.62, 0.16); }
      else { lead = min(lead, cr - 0.05); tint = petal < 0.0 ? uGoalCol * 0.8 : vec3(0.70, 0.68, 0.54); }
    }
  }
  if (edge < 0.062) {                                                        // border of little panes
    float s = fract(along / 0.145);
    lead = min(abs(edge - 0.062), min(s, 1.0 - s) * 0.145);
    rnd = hash21(vec2(floor(along / 0.145), step(0.0, p.x)));
    tint = mod(floor(along / 0.145), 2.0) < 1.0 ? uGoalCol * 0.75 : vec3(0.92, 0.66, 0.26);
  }

  vec2 uv = herUv(p);
  bool near = uv.x > 0.0 && uv.x < 1.0 && uv.y < 1.0;
  vec4 her = near ? texture2D(tHerLead, uv) : vec4(1.0, 0.0, 0.0, 0.0);
  float clear = mix(smoothstep(0.0055, 0.0100, lead), her.r, step(0.5, her.g)), set = 1.0, flash = 0.0;
  if (near && her.g < 0.5) clear *= smoothstep(0.0, 0.8, her.r);
  if (her.g > 0.5) {
    float when = uHer.x * 1.10 - 0.05 - her.b;
    set = step(0.0, when);
    flash = set * exp(-max(when, 0.0) * 22.0) * step(uHer.x, 0.995);        // a piece rings as it goes in
    tint = herPane(uv, uGoalCol); rnd = her.a;
  }

  vec3 V = normalize(cameraPosition - vP), N = normalize(vec3((rnd - 0.5) * 0.16, (hash11(rnd * 91.0) - 0.5) * 0.16, 1.0));
  float streak = fbm(p * vec2(11.0, 4.0) + rnd * 20.0) - 0.5;
  float day = dot(uSunCol, vec3(0.333)) * 0.16;
  vec3 sheen = min(pointLights(vP, N, V, tint * 0.05, vec3(0.05), 0.30, 1.0, false), vec3(0.06)) + envRadiance(vP, reflect(-V, N), 0.25) * 0.05;
  vec3 lit = tint * uSkyLum * (0.8 + 0.5 * rnd + 0.5 * streak) * (0.045 * day + uHer.y * (her.g > 0.5 ? 1.25 : 0.17) + flash * 1.6);
  // Her empty place: no glass at all, with a thread of her colour along the lead that held her
  float rim = near && her.g > 0.5 ? 1.0 - smoothstep(0.10, 0.75, her.r) : 0.0;
  vec3 gone = vec3(0.0015) + uGoalCol * uSkyLum * (0.020 + rim * (0.10 + 0.55 * uHer.z));
  vec3 c = her.g > 0.5 && set < 0.5 ? gone * (0.25 + 0.75 * rim) : mix(vec3(0.003) + pointLights(vP, N, V, vec3(0.022), vec3(0.18), 0.5, 1.0, false), lit + sheen, clear);
  gl_FragColor = vec4(min(c, vec3(14.0)), 1.0);
}`;
