'use strict';

/* Skin, eyes, hair and cloth. The features are painted here from the position
 * on the sculpture, which stays sharp however close the camera comes. */

const FIGURE = { FACE: 0, SKIN: 1, EYE: 2, HAIR: 3, GOWN: 4, SLEEVE: 5, LINEN: 6, TORSO: 7, LID: 8 };

/* How light falls on her, shared by the sculpted girl and the modelled Queen.
 * Needs NOISE_GLSL, LIGHT_GLSL and uKind above it. */
const FIGURE_SHADE_GLSL = `
${HER_GLSL}
uniform vec4 uGlassy;          // where the window has her feet, how much of her is still glass, light in it
uniform vec3 uHerCol;

/* Coming out of the wall she is still made of the window: the same panes and the same lead,
 * turning to cloth and skin piece by piece, her face first. */
vec3 asGlass(vec3 lit, vec3 P) {
  if (uGlassy.z <= 0.0) return lit;
  vec2 uv = herUv(P.xy - uGlassy.xy);
  vec4 l = texture2D(tHerLead, uv);
  float k = smoothstep(0.0, 0.10, uGlassy.z * 1.12 - (1.0 - l.b)), turn = k * (1.0 - k) * 4.0;
  vec3 pane = herPane(uv, uHerCol) * uSkyLum * (0.65 + 0.5 * l.a) * uGlassy.w;
  return mix(lit, mix(lit * 0.10, pane + lit * 0.22, mix(1.0, l.r, l.g)), k) + pane * turn * 0.5;
}

struct Mat { vec3 alb; float rough; float metal; float skin; vec3 emit; float sheen; };

/* One light on her. Skin lets some of it round the corner, red travelling furthest. */
vec3 shade(vec3 N, vec3 V, vec3 L, vec3 E, Mat m, vec3 T) {
  float nl = dot(N, L);
  if (uKind == ${FIGURE.HAIR}) {
    // Kajiya-Kay: a hair is a thread, so it shines in a band across its length
    float id = clamp(vUv.x, 0.0, 1.0);
    vec3 H = normalize(L + V), t1 = normalize(T + N * (0.10 + 0.10 * (id - 0.5))), t2 = normalize(T - N * (0.12 + 0.14 * id));
    float a = dot(t1, H), b = dot(t2, H), c = dot(T, L);
    float s1 = pow(max(1.0 - a * a, 0.0), 70.0), s2 = pow(max(1.0 - b * b, 0.0), 14.0);
    float wrap = clamp(nl * 0.62 + 0.38, 0.0, 1.0), through = pow(max(dot(-V, L), 0.0), 5.0);
    vec3 d = m.alb * sqrt(max(1.0 - c * c, 0.0)) * wrap * 0.9;
    return E * (d + wrap * (vec3(0.10, 0.085, 0.07) * s1 + m.alb * 0.75 * s2) + m.alb * through * 0.9);
  }
  vec3 c = direct(N, V, L, E, m.alb * (1.0 - m.metal), mix(vec3(0.035), m.alb, m.metal), m.rough);
  if (m.skin > 0.0) {
    vec3 w = vec3(0.42, 0.20, 0.13), soft = clamp((nl + w) / ((1.0 + w) * (1.0 + w)), 0.0, 1.0);
    c += m.alb * E * max(soft - max(nl, 0.0), 0.0) * m.skin;
  }
  if (m.sheen > 0.0) {
    float rim = pow(1.0 - max(dot(N, V), 0.0), 3.0);
    c += E * clamp(nl * 0.6 + 0.4, 0.0, 1.0) * (m.alb + 0.02) * rim * m.sheen;
  }
  return c;
}

/* The warning before she breaks: heat along her edges. */
uniform vec3 uDanger;
vec3 uEmber(Mat m, vec3 N, vec3 V) {
  float rim = pow(1.0 - max(dot(N, V), 0.0), 1.6);
  return uDanger * (0.12 + 0.88 * rim) * (uKind == ${FIGURE.EYE} ? 0.0 : 1.0);
}

/* Everything that shines on her, added up. G is the surface, N the surface with its relief. */
vec3 lightHer(vec3 P, vec3 N, vec3 G, vec3 V, vec3 T, Mat m, float ao) {
  // Tight curves would sparkle: where the normal turns fast, spread the highlight out
  vec3 bend = fwidth(G);
  float tight = dot(bend, bend);
  m.rough = sqrt(m.rough * m.rough + min(tight * 0.8, 0.35));
  m.sheen /= 1.0 + tight * 14.0;

  vec3 lit = vec3(0.0), L = sunDir();
  float path = max(P.z, 0.0);
  vec3 bits = airBits(P + G * 0.01, 0.4 + path * 0.28);
  if (max(bits.r, max(bits.g, bits.b)) > 0.002) lit += shade(N, V, L, bitsToColor(bits) * uSunCol * figureShadow(P + G * 0.018), m, T);

  // Candles. Light 0 is her own glow and must not light her from below. A chandelier is a
  // ring of flames, not a point, so its light comes round to the side we are looking from.
  for (int i = 1; i < ${MAX_LIGHTS}; i++) {
    if (i >= uLightCount) break;
    vec4 lp = uLightPos[i];
    vec3 d = lp.xyz - P;
    float d2 = dot(d, d);
    if (d2 > uLightReach[i]) continue;
    float att = (1.0 - d2 / uLightReach[i]) / (d2 + 0.03);
    vec3 l = d / sqrt(d2);
    if (lp.w > 0.0) {
      if (d.y <= 0.0) continue;
      float rad = lp.w * d.y / lp.y;
      att *= smoothstep(rad * 1.15, rad * 0.75, length(d.xz)) * 0.30;
      l = normalize(l + normalize(vec3(V.x, 0.12, V.z)) * 0.85);
    }
    lit += shade(N, V, l, uLightCol[i] * att, m, T) * mix(1.0, ao, 0.6);
  }

  vec3 F0 = mix(vec3(0.035), m.alb, m.metal), dif = m.alb * (1.0 - m.metal);
  lit += (m.skin > 0.0 ? vec3(1.18, 0.98, 0.86) : vec3(1.0)) * indirect(P, normalize(mix(N, G, 0.4)), V, dif * 1.35, F0, uKind == ${FIGURE.HAIR} ? 0.95 : mix(m.rough, 0.85, step(0.5, m.skin)), ao);
  if (m.sheen > 0.0) lit += m.alb * pow(1.0 - max(dot(N, V), 0.0), 3.0) * (uAmbUp + uAmbDown) * m.sheen * ao;
  lit += m.emit + uEmber(m, N, V);
  return asGlass(lit, P);
}`;

const FIGURE_VS = `
attribute vec4 aAux;           // hair only: direction of growth, distance from the root
uniform vec4 uSway;            // hair only: how far the tips trail behind, in local units
uniform float uHeadTurn;       // hair only: below the jaw it stays with the shoulders
varying vec3 vP;
varying vec3 vN;
varying vec3 vL;
varying vec2 vUv;
varying vec4 vAux;
void main() {
  vec3 q = position;
  float k = uSway.w * smoothstep(0.25, 1.0, aAux.w);
  q += uSway.xyz * k * k;
  float hang = -uHeadTurn * smoothstep(-0.10, -0.85, q.y) * uSway.w, hc = cos(hang), hs = sin(hang);
  q.z += 0.09;
  q.xz = vec2(q.x * hc + q.z * hs, q.z * hc - q.x * hs);
  q.z -= 0.09;
  vec4 wp = modelMatrix * vec4(q, 1.0);
  vP = wp.xyz; vL = position; vUv = uv;
  vN = transpose(inverse(mat3(modelMatrix))) * normal;
  vAux = vec4(mat3(modelMatrix) * aAux.xyz, aAux.w);
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

const FIGURE_FS = `
varying vec3 vP;
varying vec3 vN;
varying vec3 vL;
varying vec2 vUv;
varying vec4 vAux;
${NOISE_GLSL}
${LIGHT_GLSL}

uniform int uKind;
uniform vec3 uColor;          // cloth, or iris
uniform vec3 uSkin;
uniform vec3 uHairCol;
uniform vec3 uGlow;           // light held inside the glass of her
uniform float uRough;

const vec3 GOLD = vec3(0.88, 0.60, 0.23);

${FIGURE_SHADE_GLSL}
float arc(float x, float a, float b) { return clamp((x - a) / (b - a), 0.0, 1.0); }

/* Head space: the eye line is y = 0, crown +0.5, chin -0.5, the face looks along +z. */
void paintFace(inout Mat m, vec3 h, inout float ao) {
  float ax = abs(h.x), front = smoothstep(0.05, 0.22, h.z);
  float mottled = noise2(h.xy * 26.0 + h.z * 9.0);
  m.alb *= 0.965 + 0.07 * mottled;

  // Blood under the skin: cheeks, the tip of the nose, chin, lids, ears
  vec2 c = (vec2(ax, h.y) - vec2(0.170, -0.110)) / vec2(0.105, 0.075);
  float warm = 0.62 * exp(-dot(c, c));
  warm += 0.30 * exp(-dot(h.xy - vec2(0.0, -0.145), h.xy - vec2(0.0, -0.145)) / 0.0016);
  warm += 0.20 * exp(-dot(h.xy - vec2(0.0, -0.41), h.xy - vec2(0.0, -0.41)) / 0.004);
  warm += 0.55 * smoothstep(0.305, 0.345, ax) * smoothstep(0.12, 0.0, abs(h.y + 0.03));
  m.alb = mix(m.alb, m.alb * vec3(1.02, 0.60, 0.56), warm * front + 0.35 * smoothstep(0.30, 0.34, ax));
  vec2 s = (vec2(ax, h.y) - vec2(0.146, 0.040)) / vec2(0.085, 0.036);
  m.alb = mix(m.alb, m.alb * vec3(0.80, 0.60, 0.56), 0.42 * exp(-dot(s, s)) * front);

  // A few freckles over the nose and cheeks
  vec2 fr = h.xy * 62.0, fc = floor(fr), fo = fract(fr) - 0.5 - 0.55 * (vec2(hash21(fc), hash21(fc + 17.0)) - 0.5);
  float dot2 = smoothstep(0.17, 0.05, length(fo)) * step(0.62, hash21(fc + 5.0)) * (0.4 + 0.6 * hash21(fc + 9.0));
  vec2 fz = (vec2(ax, h.y) - vec2(0.105, -0.085)) / vec2(0.115, 0.058);
  m.alb = mix(m.alb, m.alb * vec3(0.80, 0.60, 0.46), dot2 * exp(-dot(fz, fz)) * front * 0.55);

  // Nostrils
  vec2 n = (vec2(ax, h.y) - vec2(0.0185, -0.1735)) / vec2(0.0105, 0.0055);
  m.alb *= 1.0 - 0.80 * exp(-dot(n, n)) * front;

  // Lips: a cupid's bow above, a full curve below, a darker line between
  const float W = 0.080;
  float u = ax / W;
  if (u < 1.15 && h.z > 0.2) {
    float bow = -0.2440 - 0.0060 * exp(-ax * ax / 0.00016) + 0.0025 * exp(-(ax - 0.022) * (ax - 0.022) / 0.0002);
    float top = mix(bow, -0.2625, pow(min(u, 1.0), 1.7)), low = mix(-0.3160, -0.2650, pow(min(u, 1.0), 2.3));
    float line = -0.2775 - 0.0030 * exp(-ax * ax / 0.0005) + 0.0135 * u * u;
    float in_ = smoothstep(0.0055, -0.0015, h.y - top) * smoothstep(-0.0065, 0.0015, h.y - low) * smoothstep(1.02, 0.90, u);
    float crease = noise2(vec2(h.x * 260.0, h.y * 24.0));
    vec3 lip = vec3(0.49, 0.140, 0.130) * (0.86 + 0.24 * crease) * (h.y > line ? 0.86 : 1.06);
    m.alb = mix(m.alb, lip, in_ * 0.88);
    m.rough = mix(m.rough, 0.30, in_);
    m.alb *= 1.0 - 0.72 * exp(-pow((h.y - line) / 0.0034, 2.0)) * smoothstep(1.06, 0.92, u);
  }

  // Brows, drawn hair by hair
  float b = arc(ax, 0.056, 0.236), by = 0.092 + 0.036 * sin(pow(b, 0.85) * 2.30) - 0.006 * b;
  float half_ = mix(0.0138, 0.0046, pow(b, 1.3)) * smoothstep(0.0, 0.10, b);
  float stroke = noise2(vec2(ax * 240.0 - h.y * 190.0 * (1.0 - b), h.y * 60.0 + ax * 40.0));
  float brow = smoothstep(half_ * 1.25, half_ * 0.35, abs(h.y - by)) * step(0.054, ax) * step(ax, 0.240) * front;
  m.alb = mix(m.alb, uHairCol * 0.42, brow * (0.66 + 0.26 * stroke));

  // Scalp under the hair
  float line_ = 0.292 - 2.3 * ax * ax;
  float wisp = noise2(vec2(ax * 90.0, h.y * 9.0)) * 0.030;           // the hairline breaks up into single hairs
  float scalp = max(smoothstep(-0.030, 0.030, h.y - line_ + wisp - 0.015), smoothstep(0.02, -0.03, h.z - 0.02) * smoothstep(-0.30, -0.24, h.y));
  if (ax > 0.28 && h.y < 0.10 && h.y > -0.16 && h.z > -0.10) scalp = 0.0;    // ears stay skin
  m.alb = mix(m.alb, uHairCol * 0.35, scalp);
  m.skin *= 1.0 - scalp;
}

void main() {
  vec3 P = vP, N = normalize(vN), V = normalize(cameraPosition - P), T = vec3(0.0);
  bool back = dot(N, V) < 0.0;
  if (back) N = -N;
  vec3 G = N;
  float ao = mix(1.0, screenAO(), 0.8);
  Mat m = Mat(uSkin, uRough, 0.0, 0.0, vec3(0.0), 0.0);

  if (uKind == ${FIGURE.FACE}) {
    m.skin = 1.0;
    paintFace(m, vL, ao);
    vec2 pore = vec2(noise2(vL.xy * 210.0), noise2(vL.yx * 210.0 + 7.0)) - 0.5;
    N = normalize(N + vec3(pore, 0.0) * 0.05);
  } else if (uKind == ${FIGURE.SKIN}) {
    m.skin = 1.0;
    m.alb *= 0.96 + 0.08 * noise2(vL.xy * 160.0);
    m.alb = mix(m.alb, m.alb * vec3(1.0, 0.68, 0.62), smoothstep(-0.085, -0.120, vL.y) * 0.6);   // fingertips
  } else if (uKind == ${FIGURE.LID}) {
    // Lids: vUv.y is 0 on the rim. The shadow gathers there, with a wet pink edge inside.
    m.skin = 1.0;
    m.alb = mix(m.alb, m.alb * vec3(0.66, 0.44, 0.40), exp(-vUv.y * 5.0) * 0.85);
    m.alb *= mix(0.16, 1.0, smoothstep(0.02, 0.13, vUv.y));
    m.rough = 0.42;
  } else if (uKind == ${FIGURE.EYE}) {
    vec3 d = normalize(vL);
    float r = acos(clamp(d.z, -1.0, 1.0)), a = atan(d.y, d.x);
    float fibre = noise2(vec2(a * 14.0, r * 9.0)) * 0.6 + noise2(vec2(a * 34.0, r * 16.0)) * 0.4;
    vec3 iris = mix(uColor * 1.35, uColor * 0.55, smoothstep(0.16, 0.40, r)) * (0.55 + 0.95 * fibre);
    iris = mix(iris, vec3(0.36, 0.20, 0.07), 0.55 * smoothstep(0.27, 0.17, r + 0.05 * fibre));
    iris *= mix(1.0, 0.16, smoothstep(0.375, 0.470, r));
    vec3 white = mix(vec3(0.66, 0.62, 0.585), vec3(0.62, 0.36, 0.32), smoothstep(0.62, 1.05, r));
    m.alb = mix(iris, white, smoothstep(0.455, 0.500, r));
    m.alb = mix(m.alb, vec3(0.004), smoothstep(0.205, 0.175, r));
    m.alb *= mix(0.34, 1.0, smoothstep(0.44, 0.05, d.y));             // the upper lid shades the ball
    m.rough = 0.10; m.skin = 0.35;
    // The bright point that makes an eye look alive
    float spark = smoothstep(0.085, 0.045, length(d.xy - vec2(-0.105, 0.150))) + 0.35 * smoothstep(0.06, 0.02, length(d.xy - vec2(0.12, -0.13)));
    m.emit = vec3(1.0, 0.95, 0.86) * spark * (0.30 + 2.0 * dot(uAmbUp, vec3(1.0)));
  } else if (uKind == ${FIGURE.HAIR}) {
    T = normalize(vAux.xyz);
    float id = vUv.x, s = vAux.w;
    float thread = noise2(vec2(id * 900.0 + vUv.y * 30.0, s * 1.6)) * 0.6 + noise2(vec2(id * 400.0 + vUv.y * 70.0, s * 2.5)) * 0.4;
    m.alb = uHairCol * (0.80 + 0.36 * hash11(id * 531.7)) * (0.60 + 0.80 * thread) * mix(0.62, 1.22, smoothstep(0.0, 0.85, s));
    ao *= mix(0.42, 1.0, smoothstep(0.0, 0.85, sin(vUv.y * 3.14159)));   // darker down between the locks
    N = normalize(N + cross(T, N) * (thread - 0.5) * 0.9);
  } else {
    // Cloth. u runs round the body, v from the waist to the hem.
    vec2 q = vUv;
    bool lining = back && uKind == ${FIGURE.SLEEVE};
    float gold = 0.0, bare = 0.0;
    m.alb = lining || uKind == ${FIGURE.LINEN} ? vec3(0.62, 0.55, 0.44) : uColor;
    m.sheen = lining || uKind == ${FIGURE.LINEN} ? 0.5 : 1.5;
    m.rough = 0.58;
    vec2 th = uKind == ${FIGURE.TORSO} ? vL.xy * 900.0 : q * vec2(1500.0, 900.0);
    float weave = noise2(th) * 0.5 + noise2(th * vec2(0.25, 1.0)) * 0.5;
    m.alb *= 0.80 + 0.40 * weave;

    if (uKind == ${FIGURE.GOWN}) {
      float arcLen = q.x * 34.0, hem = q.y;
      // Embroidered band above the hem: lozenges between two cords
      float band = smoothstep(0.868, 0.874, hem) * smoothstep(0.984, 0.978, hem);
      vec2 g = vec2(fract(arcLen) - 0.5, (hem - 0.926) / 0.040);
      float loz = abs(abs(g.x) * 1.7 + abs(g.y) * 0.72 - 0.52), dot_ = length(g * vec2(1.0, 0.55)) - 0.13;
      float cord = min(abs(hem - 0.877), abs(hem - 0.975));
      gold = band * max(smoothstep(0.11, 0.06, loz), smoothstep(0.03, -0.03, dot_));
      gold = max(gold, smoothstep(0.0052, 0.0036, cord));
      // Girdle at the waist and its long end down the front
      float front = abs(fract(q.x + 0.5) - 0.5);           // 0 at the front seam
      float belt = abs(hem - 0.034 - 0.030 * exp(-front * front * 260.0));
      gold = max(gold, smoothstep(0.0155, 0.0135, belt));
      float tail = smoothstep(0.0062, 0.0052, front) * step(0.06, hem) * smoothstep(0.560, 0.555, hem);
      float bead = smoothstep(0.0128, 0.0112, length(vec2(front * 1.25, abs(hem - 0.572))));
      gold = max(gold, max(tail * (0.35 + 0.65 * step(0.22, abs(fract(hem * 62.0) - 0.5))), bead));

      // She came out of a window, and near the floor the cloth remembers being glass
      float fine = 1.0 - smoothstep(0.004, 0.014, fwidth(hem));         // from afar the leads would only sparkle
      float glass = smoothstep(0.30, 0.86, hem) * (1.0 - band);
      vec2 k = vec2(q.x * 26.0, hem * 9.0);
      vec2 w = fract(vec2(k.x + k.y, k.x - k.y) * 0.5); w = min(w, 1.0 - w);
      float lead = smoothstep(0.035, 0.012, min(w.x, w.y));
      float pane = hash21(floor(vec2(k.x + k.y, k.x - k.y) * 0.5) + 3.0);
      gold = max(gold, lead * glass * 0.55) * mix(0.35, 1.0, fine);
      m.emit = uGlow * glass * mix(0.52, 0.20 + 0.95 * pane * pane, fine) * (1.0 - lead * fine);
      m.rough = mix(m.rough, 0.36, glass * 0.8);
    } else if (uKind == ${FIGURE.SLEEVE}) {
      float e = q.y;
      gold = smoothstep(0.900, 0.910, e) * smoothstep(0.992, 0.985, e) * (0.35 + 0.65 * step(0.24, abs(fract(q.x * 26.0) - 0.5)));
      gold = max(gold, smoothstep(0.012, 0.008, abs(e - 0.892)));
      if (lining) gold *= 0.25;
    } else if (uKind == ${FIGURE.TORSO}) {
      // A round neckline: skin above it, gold braid along it
      vec2 o = vec2(vL.x / 0.078, (vL.y - 1.050) / (vL.z > -0.004 ? 0.078 : 0.026));
      float d = min((length(o) - 1.0) * 0.080, 1.046 - vL.y);            // and nothing on the neck
      bare = smoothstep(0.001, -0.001, d);
      gold = smoothstep(0.0085, 0.0075, abs(d - 0.0075));
      float seam = smoothstep(0.0040, 0.0025, abs(vL.x)) * step(0.0, vL.z) * step(vL.y, 0.965);
      float lace = step(0.35, abs(fract(vL.y * 46.0) - 0.5));
      gold = max(gold, seam * lace);
      ao *= mix(1.0, 0.72, smoothstep(0.012, 0.0, abs(d + 0.006)) * bare);
      ao *= mix(1.0, 0.55, bare * smoothstep(1.045, 1.085, vL.y));      // under the chin
      m.alb = mix(m.alb, uSkin, bare); m.rough = mix(m.rough, uRough * 0.8, bare); m.sheen *= 1.0 - bare; m.skin = bare;
    } else if (uKind == ${FIGURE.LINEN}) {
      gold = smoothstep(0.03, 0.02, abs(q.y - 0.95));
    }
    gold = clamp(gold, 0.0, 1.0);
    m.alb = mix(m.alb, GOLD * (0.7 + 0.5 * weave), gold);
    m.metal = gold * 0.60; m.rough = mix(m.rough, 0.34, gold); m.sheen *= 1.0 - gold;
    vec2 dg = vec2(dFdx(gold), dFdy(gold));
    N = normalize(N + (weave - 0.5) * 0.10 - (cross(dFdy(P), N) * dg.x + cross(N, dFdx(P)) * dg.y) * 0.35 / max(length(dFdx(P)) * length(dFdy(P)), 1e-7) * 0.0012);
  }

  gl_FragColor = vec4(clamp(lightHer(P, N, G, V, T, m, ao), vec3(0.0), vec3(12.0)), 1.0);
}`;
