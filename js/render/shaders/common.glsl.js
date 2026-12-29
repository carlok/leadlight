'use strict';

/* Shared GLSL. Shaders live in .js files (not .glsl) so the game still opens
 * straight from disk: browsers refuse to fetch() local files.
 *
 * World axes: X = x - 8, Y = height, Z = y (0 at the north wall).
 * "bits" is a vec3 of transmitted primaries (red, green, blue), each 0..1.
 * Glass multiplies bits, which is the soft version of the AND in lightAt(). */

const MAX_REGIONS = 3;      // per panel
const REGION_VERTS = 5;
const MAX_CANDLES = 6;
const MAX_KILNS = 4;
const MAX_LIGHTS = 26;
const MAX_THINGS = 6;         // pieces of furniture in a level
const BOUNCE_CELLS = 8;

const NOISE_GLSL = `
float hash11(float p) { p = fract(p * 0.1031); p *= p + 33.33; p *= p + p; return fract(p); }
float hash21(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
vec2 hash22(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  q += dot(q, q.yzx + 33.33);
  return fract((q.xx + q.yz) * q.zy);
}
float noise2(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(hash21(i), hash21(i + vec2(1, 0)), f.x),
             mix(hash21(i + vec2(0, 1)), hash21(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 5; i++) { v += a * noise2(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 17.3; a *= 0.5; }
  return v;
}`;

/* Exact polygon tests, the GPU port of inPoly()/lightAt(). */
const REGION_GLSL = `
uniform vec2 uPoly[${2 * MAX_REGIONS * REGION_VERTS}];
uniform vec3 uRegBits[${2 * MAX_REGIONS}];
uniform float uRegOn[${2 * MAX_REGIONS}];
uniform float uPanelClear[2];

// Signed distance to region r, positive inside.
float regionSd(int r, vec2 p) {
  float md = 1e9;
  bool inside = false;
  int b = r * ${REGION_VERTS};
  for (int i = 0; i < ${REGION_VERTS}; i++) {
    vec2 vi = uPoly[b + i];
    vec2 vj = uPoly[b + (i == 0 ? ${REGION_VERTS - 1} : i - 1)];
    vec2 e = vj - vi, w = p - vi;
    vec2 q = w - e * clamp(dot(w, e) / max(dot(e, e), 1e-9), 0.0, 1.0);
    md = min(md, dot(q, q));
    if ((vi.y > p.y) != (vj.y > p.y) && p.x < e.x * (p.y - vi.y) / e.y + vi.x) inside = !inside;
  }
  return inside ? sqrt(md) : -sqrt(md);
}

// Transmission of one panel at (u, z). blur is the penumbra half-width.
vec3 panelBits(int panel, vec2 uz, float blur) {
  vec3 bits = vec3(0.0);
  float covered = 0.0;
  for (int i = 0; i < ${MAX_REGIONS}; i++) {
    int r = panel * ${MAX_REGIONS} + i;
    if (uRegOn[r] < 0.5) continue;
    float c = smoothstep(-blur, blur, regionSd(r, uz));
    bits += uRegBits[r] * c;
    covered += c;
  }
  return bits + uPanelClear[panel] * max(0.0, 1.0 - covered);
}`;

const LIGHT_GLSL = `
uniform sampler2D tTrans0;
uniform sampler2D tTrans1;
uniform sampler2D tGlass0;
uniform sampler2D tStone;
uniform sampler2D tShadow;
uniform sampler2D tAO;
uniform float uHasPanel1;
uniform float uPanel1Y;
uniform vec4 uSun;            // tan(az), tan(el)/cos(az), t, seconds
uniform vec3 uSunCol;         // sun or moon irradiance, tint and dusk included
uniform float uSkyLum;        // radiance of lit glass
uniform vec3 uPal[8];
uniform float uMoonlit;
uniform vec3 uAmbUp;
uniform vec3 uAmbDown;
uniform vec3 uBouncePos[${BOUNCE_CELLS}];
uniform vec3 uBounceCol[${BOUNCE_CELLS}];
uniform vec4 uWin[${MAX_REGIONS}];   // centre u, centre z, area
uniform vec3 uWinCol[${MAX_REGIONS}];
uniform int uLightCount;
uniform vec4 uLightPos[${MAX_LIGHTS}]; // w > 0: downlight, w is its floor radius
uniform vec3 uLightCol[${MAX_LIGHTS}];
uniform float uLightReach[${MAX_LIGHTS}]; // squared distance
uniform mat4 uShadowMat;
uniform vec3 uShadowAt;       // where the figure stands
uniform vec2 uInvRes;
uniform float uMirror;        // 1 while drawing the floor reflection
uniform vec4 uFlags;          // boldMotifs, debug, winGlow, failDim
uniform float uNearFade;

const float PI = 3.14159265;

// Palette blended over fractional bits, so soft edges stay on the right hues.
vec3 bitsToColor(vec3 b) {
  b = clamp(b, 0.0, 1.0);
  vec3 g0 = mix(mix(uPal[0], uPal[4], b.r), mix(uPal[2], uPal[6], b.r), b.g);
  vec3 g1 = mix(mix(uPal[1], uPal[5], b.r), mix(uPal[3], uPal[7], b.r), b.g);
  return mix(g0, g1, b.b);
}

// Sunlight reaching a point in the air, read from the blurred window maps.
vec3 airBits(vec3 P, float lod) {
  if (P.z <= 0.0) return vec3(0.0);
  vec2 uz = vec2(P.x + 8.0 + P.z * uSun.x, P.y + P.z * uSun.y);
  if (uz.y > 6.0) return vec3(0.0);
  vec3 b = textureLod(tTrans0, uz / vec2(16.0, 6.0), lod).rgb;
  float d1 = P.z - uPanel1Y;
  if (uHasPanel1 > 0.5 && d1 > 0.0)
    b *= textureLod(tTrans1, vec2(P.x + 8.0 + d1 * uSun.x, P.y + d1 * uSun.y) / vec2(16.0, 6.0), lod).rgb;
  return b;
}

vec3 sunDir() { return normalize(vec3(uSun.x, uSun.y, -1.0)); }

float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }

// Soft shadow of the figure. It widens with distance like a real penumbra.
float figureShadow(vec3 P) {
  vec4 s = uShadowMat * vec4(P, 1.0);
  vec3 c = s.xyz * 0.5 + 0.5;
  if (c.x < 0.01 || c.y < 0.01 || c.x > 0.99 || c.y > 0.99 || c.z > 1.0) return 1.0;
  float rad = 0.0016 + 0.0045 * clamp(length(P - uShadowAt) - 0.2, 0.0, 4.0);
  float a = ign(gl_FragCoord.xy) * 6.2831, lit = 0.0;
  for (int i = 0; i < 12; i++) {
    float fi = float(i);
    float r = sqrt((fi + 0.5) / 12.0) * rad;
    float th = a + fi * 2.39996;
    lit += step(c.z - 0.0022, texture2D(tShadow, c.xy + r * vec2(cos(th), sin(th))).r);
  }
  return lit / 12.0;
}

float ggx(float nh, float a) { float a2 = a * a, d = nh * nh * (a2 - 1.0) + 1.0; return a2 / (PI * d * d); }

// Direct light: Lambert plus GGX. E is irradiance with pi folded in.
vec3 direct(vec3 N, vec3 V, vec3 L, vec3 E, vec3 alb, vec3 F0, float rough) {
  float nl = dot(N, L);
  if (nl <= 0.0) return vec3(0.0);
  vec3 H = normalize(L + V);
  float nv = max(dot(N, V), 0.04), nh = max(dot(N, H), 0.0), vh = max(dot(V, H), 0.0);
  float a = max(rough * rough, 0.012), k = (rough + 1.0) * (rough + 1.0) * 0.125;
  float vis = 0.25 / ((nl * (1.0 - k) + k) * (nv * (1.0 - k) + k));
  vec3 F = F0 + (1.0 - F0) * pow(1.0 - vh, 5.0);
  return E * nl * (alb * (1.0 - F) + F * min(ggx(nh, a) * vis, 24.0));
}

// One traced bounce for glossy surfaces: windows, sunlit floor, else dim stone.
vec3 envRadiance(vec3 P, vec3 R, float rough) {
  vec3 c = mix(uAmbDown, uAmbUp, R.y * 0.5 + 0.5) * 0.55;
  if (R.z < -0.01) {
    float t = -P.z / R.z;
    vec2 uz = vec2(P.x + 8.0 + R.x * t, P.y + R.y * t);
    if (uz.x > 0.0 && uz.x < 16.0 && uz.y > 0.0 && uz.y < 6.0)
      c += bitsToColor(textureLod(tTrans0, uz / vec2(16.0, 6.0), rough * 8.0).rgb) * uSkyLum * uSunCol * 0.16;
  }
  if (R.y < -0.01) {
    vec3 H = P - R * (P.y / R.y);
    if (abs(H.x) < 8.0 && H.z > 0.0 && H.z < 9.0) c += bitsToColor(airBits(H, 2.0 + rough * 5.0)) * uSunCol * 0.2;
  }
  return c;
}

vec3 indirect(vec3 P, vec3 N, vec3 V, vec3 alb, vec3 F0, float rough, float ao) {
  vec3 E = mix(uAmbDown, uAmbUp, N.y * 0.5 + 0.5);
  // Glow of the windows themselves
  for (int i = 0; i < ${MAX_REGIONS}; i++) {
    if (uWin[i].z <= 0.0) continue;
    vec3 d = vec3(uWin[i].x - 8.0, uWin[i].y, 0.0) - P;
    float d2 = dot(d, d);
    vec3 L = d / sqrt(d2);
    E += uWinCol[i] * max(dot(N, L) * 0.8 + 0.2, 0.0) * max(-L.z, 0.0) * uWin[i].z / (PI * (d2 + uWin[i].z * 0.6));
  }
  // Coloured light coming back up from the sunlit floor
  for (int i = 0; i < ${BOUNCE_CELLS}; i++) {
    vec3 d = uBouncePos[i] - P;
    float d2 = dot(d, d);
    vec3 L = d / sqrt(d2 + 1e-4);
    E += uBounceCol[i] * max(dot(N, L) * 0.85 + 0.15, 0.0) * max(-L.y + 0.12, 0.0) / (PI * (d2 + 1.6));
  }
  float nv = max(dot(N, V), 0.0);
  vec3 F = F0 + (max(vec3(1.0 - rough), F0) - F0) * pow(1.0 - nv, 5.0);
  vec3 spec = envRadiance(P, reflect(-V, N), rough) * F;
  return alb * E * ao + spec * mix(1.0, ao, 0.8);
}

vec3 pointLights(vec3 P, vec3 N, vec3 V, vec3 alb, vec3 F0, float rough, float ao, bool skipDown) {
  vec3 c = vec3(0.0);
  for (int i = 0; i < ${MAX_LIGHTS}; i++) {
    if (i >= uLightCount) break;
    vec4 lp = uLightPos[i];
    vec3 d = lp.xyz - P;
    float d2 = dot(d, d);
    if (d2 > uLightReach[i]) continue;
    float att = 1.0 / (d2 + 0.03);
    if (lp.w > 0.0) {
      if (skipDown || d.y <= 0.0) continue;
      float rad = lp.w * d.y / lp.y;
      att *= smoothstep(rad * 1.06, rad * 0.94, length(d.xz));
    }
    vec3 E = uLightCol[i] * att;
    E *= 1.0 - d2 / uLightReach[i];      // reaches zero exactly at the cut-off
    c += direct(N, V, d / sqrt(d2), E, alb, F0, rough);
  }
  return c * mix(1.0, ao, 0.55);
}

// In the personal views, anything about to touch the lens dissolves
void nearFade(vec3 P) {
  if (uNearFade > 0.5 && uMirror < 0.5 && ign(gl_FragCoord.xy) > smoothstep(0.16, 0.55, distance(P, cameraPosition))) discard;
}

float screenAO() { return uMirror > 0.5 ? 1.0 : texture2D(tAO, gl_FragCoord.xy * uInvRes).r; }`;

const WORLD_VS = `
varying vec3 vP;
varying vec3 vN;
varying vec3 vL;
varying vec2 vUv;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vP = wp.xyz;
  vL = position;
  vUv = uv;
  vN = transpose(inverse(mat3(modelMatrix))) * normal;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

const QUAD_VS = `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
