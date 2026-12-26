'use strict';

/* One physically based shader for everything solid except the playing floor. */

const SURFACE = {
  PLAIN: 0, ASHLAR: 1, DRESSED: 2, VAULT: 3, METAL: 4, WOOD: 5,
  TAPESTRY: 6, SKIN: 7, SILK: 8, HAIR: 9, PAVING: 10, WAX: 11, BRICK: 12,
};

const SURFACE_FS = `
varying vec3 vP;
varying vec3 vN;
varying vec3 vL;
varying vec2 vUv;
${NOISE_GLSL}
${LIGHT_GLSL}

uniform vec3 uColor;
uniform vec3 uEmissive;
uniform float uEmissiveIntensity;
uniform float uRough;
uniform float uMetal;
uniform float uAlpha;
uniform int uKind;
uniform float uFacets;

vec4 triplanar(vec3 P, vec3 N, float s, out vec3 bump) {
  vec3 w = pow(abs(N), vec3(4.0)); w /= w.x + w.y + w.z;
  vec4 a = texture2D(tStone, P.zy * s), b = texture2D(tStone, P.xz * s + 0.37), c = texture2D(tStone, P.xy * s + 0.71);
  vec2 na = a.zw * 2.0 - 1.0, nb = b.zw * 2.0 - 1.0, nc = c.zw * 2.0 - 1.0;
  bump = vec3(0.0, na.y, na.x) * w.x + vec3(nb.x, 0.0, nb.y) * w.y + vec3(nc.x, nc.y, 0.0) * w.z;
  return a * w.x + b * w.y + c * w.z;
}

// Coursed blocks. Returns joint mask (1 = stone), writes the block id and a tilt.
float blocks(vec2 q, vec2 size, float gap, out vec2 id, out vec2 slope) {
  float row = floor(q.y / size.y);
  float len = size.x * (0.82 + 0.36 * hash11(row * 7.3 + 2.0));
  float x = q.x / len + hash11(row * 3.1) * 5.0;
  id = vec2(floor(x), row);
  vec2 f = vec2(fract(x) * len, q.y - row * size.y), s = vec2(len, size.y);
  vec2 e = min(f, s - f);
  vec2 aa = fwidth(q) * 0.75 + 1e-4;
  vec2 j = smoothstep(vec2(gap) - aa, vec2(gap) + aa * 1.5, e);
  vec2 bevel = 1.0 - smoothstep(vec2(gap), vec2(gap * 3.5 + 0.012), e);
  slope = bevel * sign(f - s * 0.5) * 0.35 + (hash22(id * 1.7 + 0.5) - 0.5) * 0.055;
  return min(j.x, j.y);
}

void main() {
  vec3 P = vP;
  nearFade(P);
  vec3 N = uFacets > 0.5 ? normalize(cross(dFdx(P), dFdy(P))) : normalize(vN);
  vec3 V = normalize(cameraPosition - P);
  if (dot(N, V) < 0.0) N = -N;
  vec3 G = N;

  vec3 alb = uColor, bump = vec3(0.0), emit = uEmissive * uEmissiveIntensity;
  float rough = uRough, metal = uMetal, ao = screenAO();

  if (uKind == ${SURFACE.ASHLAR} || uKind == ${SURFACE.DRESSED} || uKind == ${SURFACE.PAVING} || uKind == ${SURFACE.BRICK}) {
    vec3 fine;
    vec4 st = triplanar(P, N, uKind == ${SURFACE.DRESSED} ? 0.62 : 0.38, fine);
    vec4 big = texture2D(tStone, (P.xy + P.zx * 0.7) * 0.071);
    alb *= 0.46 + 0.62 * st.r + 0.30 * st.g + 0.60 * (big.r - 0.5);
    // Rain-dark streaks running down from the ledges
    float run = texture2D(tStone, vec2((P.x + P.z) * 0.23, P.y * 0.018)).r;
    alb *= mix(1.0, 0.66, smoothstep(0.52, 0.78, run) * (1.0 - abs(G.y)));
    alb = mix(alb, alb * vec3(1.10, 0.98, 0.84), smoothstep(0.45, 0.8, big.g));
    N = normalize(N + fine * (uKind == ${SURFACE.DRESSED} ? 0.30 : 0.55));
    rough = clamp(uRough + (st.g - 0.5) * 0.25, 0.2, 1.0);

    if (uKind != ${SURFACE.DRESSED}) {
      vec3 an = abs(G);
      vec2 q = an.x > 0.6 ? P.zy : (an.y > 0.6 ? P.xz : P.xy);
      vec2 id, sl;
      vec2 size = uKind == ${SURFACE.PAVING} ? vec2(1.25, 0.95) : vec2(0.78, 0.37);
      float j = uKind == ${SURFACE.BRICK} ? 1.0 : blocks(q, size, uKind == ${SURFACE.PAVING} ? 0.007 : 0.005, id, sl);
      if (uKind == ${SURFACE.BRICK}) { id = floor(vec2(P.x * 2.17 + floor(P.y * 4.0) * 0.5, P.y * 4.0)); sl = vec2(0.0); }
      float h = hash21(id + 3.0);
      alb *= mix(vec3(0.80, 0.81, 0.85), vec3(1.14, 1.05, 0.94), h) * (0.84 + 0.32 * hash21(id * 2.3));
      // Edges are chipped and the lime mortar is close to the stone in colour
      float chip = smoothstep(0.50, 0.72, st.g + 0.25 * big.r);
      j = mix(j, 1.0, chip * 0.6);
      alb = mix(vec3(0.17, 0.155, 0.135) * (uKind == ${SURFACE.PAVING} ? 0.35 : 1.0), alb, 0.20 + 0.80 * j);
      vec3 T = an.x > 0.6 ? vec3(0, 0, 1) : vec3(1, 0, 0), B = an.y > 0.6 ? vec3(0, 0, 1) : vec3(0, 1, 0);
      N = normalize(N + (T * sl.x + B * sl.y) * j);
      ao *= 0.72 + 0.28 * j;
      if (uKind == ${SURFACE.PAVING}) rough = mix(0.85, 0.34 + 0.3 * st.g, j);
    }
    // Two centuries of candle soot above, damp and dust below
    alb *= 1.0 - 0.35 * smoothstep(4.0, 10.0, P.y) * (0.6 + 0.4 * big.r);
    alb *= 0.74 + 0.26 * smoothstep(-0.3, 1.1, P.y + big.r * 0.5);
  } else if (uKind == ${SURFACE.VAULT}) {
    vec4 st = triplanar(P, N, 0.30, bump);
    alb *= 0.65 + 0.7 * st.r;
    float flake = smoothstep(0.72, 0.80, texture2D(tStone, P.xz * 0.11).g + 0.12 * st.g);
    alb = mix(alb, vec3(0.30, 0.27, 0.23), flake * 0.8);
    N = normalize(N + bump * 0.35);
    vec2 g = P.xz * 1.7, c = floor(g), f = fract(g) - 0.5 - (hash22(c) - 0.5) * 0.3;
    float a = atan(f.y, f.x), r = length(f);
    float star = smoothstep(0.012, -0.012, r - 0.105 * (0.62 + 0.38 * cos(a * 6.0)));
    star *= step(0.12, hash21(c + 7.0)) * (1.0 - flake);
    alb = mix(alb, vec3(0.80, 0.56, 0.20), star); metal = star * 0.9; rough = mix(rough, 0.34, star);
  } else if (uKind == ${SURFACE.METAL}) {
    vec4 st = triplanar(P, N, 1.3, bump);
    N = normalize(N + bump * 0.16);
    rough = clamp(uRough + (st.r - 0.5) * 0.30, 0.08, 1.0);
    alb *= mix(0.45, 1.05, smoothstep(0.25, 0.6, st.r));
  } else if (uKind == ${SURFACE.WOOD}) {
    vec3 q = P * vec3(9.0, 9.0, 1.1);
    float ring = noise2(q.xy + noise2(q.yz * 0.6) * 2.0) * 0.6 + noise2(vec2((q.x + q.y) * 6.0, q.z * 1.5)) * 0.4;
    alb *= 0.45 + 0.95 * ring;
    rough = uRough + 0.2 * (ring - 0.5);
  } else if (uKind == ${SURFACE.TAPESTRY}) {
    vec2 q = P.zy;
    float fold = sin(q.x * 15.0 + sin(q.y * 1.7) * 0.6);
    N = normalize(N + vec3(0.0, 0.0, cos(q.x * 15.0 + sin(q.y * 1.7) * 0.6) * 0.38));
    alb *= 0.62 + 0.38 * fold;
    vec2 d = vec2(vUv.x, vUv.y * 1.78);
    vec2 e = min(d, vec2(1.0, 1.78) - d);
    float trim = min(e.x, e.y);
    float gold = smoothstep(0.045, 0.055, trim) * smoothstep(0.095, 0.085, trim);
    vec2 g = vec2(d.x * 4.0 + 0.5, d.y * 4.0), c = floor(g); g = fract(g + vec2(0.5 * mod(c.y, 2.0), 0.0)) - 0.5;
    float rr = length(g), aa = atan(g.y, g.x);
    gold = max(gold, smoothstep(0.02, -0.02, rr - 0.20 * (0.55 + 0.45 * abs(cos(aa * 2.0)))) * step(0.12, trim));
    alb = mix(alb, vec3(0.62, 0.42, 0.14) * (0.7 + 0.3 * fold), gold);
    alb *= 0.8 + 0.4 * noise2(q * 160.0);
    float rim = pow(1.0 - max(dot(N, V), 0.0), 3.0);
    emit += alb * rim * 0.10;
  } else if (uKind == ${SURFACE.WAX}) {
    // The top of a burning candle is lit from inside
    float top = smoothstep(0.35, 1.0, vUv.y);
    alb *= 0.90 + 0.2 * noise2(vec2(P.x + P.z, P.y * 0.4) * 60.0);
    emit += vec3(1.0, 0.46, 0.13) * (0.05 + 1.15 * top * top);
  } else if (uKind == ${SURFACE.SILK}) {
    float weave = noise2(vec2(atan(vL.x, vL.z) * 90.0, vL.y * 260.0));
    alb *= 0.86 + 0.24 * weave;
    float sheen = pow(1.0 - max(dot(N, V), 0.0), 2.5);
    emit += alb * sheen * 0.12;
  } else if (uKind == ${SURFACE.HAIR}) {
    float strand = noise2(vec2(atan(vL.x, vL.z) * 46.0, vL.y * 5.0));
    N = normalize(N + vec3(strand - 0.5, 0.0, 0.5 - strand) * 0.55);
    alb *= 0.55 + 0.9 * strand;
  }

  vec3 F0 = mix(vec3(0.04), alb, metal);
  vec3 dif = alb * (1.0 - metal);

  vec3 L = sunDir();
  vec3 lit = vec3(0.0);
  float path = max(P.z, 0.0);
  vec3 bits = airBits(P + G * 0.015, 0.4 + path * 0.28);
  if (max(bits.r, max(bits.g, bits.b)) > 0.002) {
    vec3 E = bitsToColor(bits) * uSunCol * figureShadow(P + G * 0.02);
    if (uKind == ${SURFACE.SKIN} || uKind == ${SURFACE.WAX}) {
      // Light bleeds a little past the terminator through skin and wax
      float wrap = max((dot(N, L) + 0.45) / 1.45, 0.0);
      lit += dif * E * (wrap - max(dot(N, L), 0.0)) * vec3(1.0, 0.45, 0.30);
    }
    lit += direct(N, V, L, E, dif, F0, rough);
  }
  lit += pointLights(P, N, V, dif, F0, rough, ao, false);
  lit += indirect(P, normalize(mix(N, G, 0.5)), V, dif, F0, rough, ao);
  gl_FragColor = vec4(min(lit + emit, vec3(24.0)), uAlpha);
}`;

/* Candle flames. Each is a card that turns to the camera about its own wick, with
 * the shape drawn in the shader: blue at the root, white-hot body, amber tip. */
const FLAME_VS = `
attribute vec3 aWick;
attribute vec2 aFlame;         // size, seed
uniform float uTime;
uniform float uStill;
varying vec2 vQ;
varying float vSeed;
varying float vGust;
void main() {
  vQ = position.xy; vSeed = aFlame.y;
  float t = uTime * (1.0 - uStill);
  vGust = sin(t * 9.1 + aFlame.y * 31.0) * 0.5 + sin(t * 23.0 + aFlame.y * 17.0) * 0.3 + sin(t * 3.7 + aFlame.y * 11.0) * 0.6;
  vec3 to = cameraPosition - aWick;
  vec3 side = normalize(vec3(to.z, 0.0, -to.x));
  float h = position.y * aFlame.x * (1.0 + 0.10 * vGust);
  vec3 P = aWick + side * (position.x * aFlame.x + vGust * 0.05 * aFlame.x * position.y * position.y) + vec3(0.0, h, 0.0);
  gl_Position = projectionMatrix * viewMatrix * vec4(P, 1.0);
}`;

const FLAME_FS = `
precision highp float;
varying vec2 vQ;
varying float vSeed;
varying float vGust;
void main() {
  float y = vQ.y / 2.6;                                  // 0 at the wick, 1 at the tip
  if (y < -0.2 || y > 1.15) discard;
  float w = 0.40 * pow(clamp(y + 0.16, 0.0, 1.0), 0.45) * pow(clamp(1.0 - y, 0.0, 1.0), 0.78) + 1e-3;
  float d = abs(vQ.x) / w;
  float body = smoothstep(1.0, 0.55, d) * smoothstep(-0.16, -0.02, y);
  float core = smoothstep(0.85, 0.0, d) * smoothstep(0.05, 0.30, y) * smoothstep(1.0, 0.45, y);
  vec3 c = mix(vec3(5.2, 1.55, 0.22), vec3(9.5, 5.6, 2.0), core) * body * smoothstep(1.02, 0.55, y);
  c += vec3(0.10, 0.28, 1.6) * smoothstep(1.0, 0.6, d) * smoothstep(0.20, -0.02, y) * smoothstep(-0.18, -0.06, y) * 0.8;
  c *= mix(0.30, 1.0, smoothstep(-0.02, 0.22, y));       // clear and dark round the wick
  vec2 q = vec2(vQ.x, vQ.y - 1.1);
  c += vec3(0.55, 0.26, 0.07) * exp(-dot(q, q) * 1.15) * 0.55 * (1.0 + 0.2 * vGust);
  gl_FragColor = vec4(c, 1.0);
}`;

/* Molten glass in the kilns and other plain emitters. */
const GLOW_FS = `
varying vec3 vP;
varying vec3 vN;
varying vec3 vL;
uniform vec3 uColor;
uniform float uCore;
void main() {
  float f = abs(dot(normalize(vN), normalize(cameraPosition - vP)));
  gl_FragColor = vec4(uColor * mix(0.45, 1.0 + uCore, f * f), 1.0);
}`;
