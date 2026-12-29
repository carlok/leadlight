'use strict';

/* The playing floor. Its light comes from the exact window outlines (panelBits),
 * not from a texture, so the edge you see is the edge lightAt() uses. */
const FLOOR_FS = `
varying vec3 vP;
${NOISE_GLSL}
${LIGHT_GLSL}
${REGION_GLSL}

uniform sampler2D tFloorA;
uniform sampler2D tFloorB;
uniform sampler2D tReflect;
uniform mat4 uReflectMat;
uniform int uCandleCount;
uniform vec3 uCandles[${MAX_CANDLES}];
uniform int uKilnCount;
uniform vec4 uKilns[${MAX_KILNS}];
uniform vec4 uGoal;
uniform int uThingCount;
uniform vec4 uThings[${MAX_THINGS}];     // middle, half sides; a round one has its radius and 0
uniform vec2 uThingTurn[${MAX_THINGS}];  // cos, sin
uniform float uProbe;     // 1: output raw light bits, for checking against lightAt()

// Half-width of the soft rim. The rim is centred on the true outline, so its
// middle is still exactly where lightAt() changes its mind.
float penumbra(float run) { return uFlags.x > 0.5 ? 0.008 + 0.005 * run : 0.022 + 0.030 * run; }

vec3 floorBits(vec2 p, float sharp) {
  vec3 bits = panelBits(0, vec2(p.x + p.y * uSun.x, p.y * uSun.y), sharp > 0.5 ? 1e-5 : penumbra(p.y));
  float d = p.y - uPanel1Y;
  if (uHasPanel1 > 0.5 && d > 0.0)
    bits *= panelBits(1, vec2(p.x + d * uSun.x, d * uSun.y), sharp > 0.5 ? 1e-5 : penumbra(d));
  return bits;
}

/* What blown glass does to sunlight: every pane throws its own shade, the panes
 * melt into each other as the light travels, and none of them is one flat colour. */
vec4 glassAt(vec2 uz, float lod) { return textureLod(tGlass0, uz / vec2(16.0, 6.0), lod); }

vec3 stain(vec2 p, vec3 bits) {
  vec2 uz = vec2(p.x + p.y * uSun.x, p.y * uSun.y);
  float a0 = ign(gl_FragCoord.xy) * 6.2831, r = 0.020 + 0.022 * p.y, lod = 1.2 + p.y * 0.36;
  vec4 near = vec4(0.0), wide = vec4(0.0);
  for (int i = 0; i < 6; i++) {
    float th = a0 + float(i) * 2.39996, q = sqrt((float(i) + 0.5) / 6.0);
    vec2 o = vec2(cos(th), sin(th)) * q;
    near += glassAt(uz + o * r, lod);
    wide += glassAt(uz + o * (0.34 + 0.05 * p.y), lod + 2.6);
  }
  near /= 6.0; wide /= 6.0;
  // Colour drifts slowly over the pool, towards a neighbouring hue and back
  float drift = fbm(uz * 0.85 + 3.0) * 1.1 + (near.b - 0.5) * 0.55 + (wide.b - 0.5) * 0.9 - 0.12;
  vec3 c = bitsToColor(bits);
  float lum = dot(c, vec3(0.35, 0.50, 0.15));
  vec3 cool = c * vec3(0.72, 0.92, 1.22) + vec3(0.016, 0.010, 0.085) * lum * 2.0, warm = c * vec3(1.20, 1.10, 0.74) + vec3(0.090, 0.035, 0.0) * lum * 2.0;
  c = mix(cool, warm, smoothstep(0.12, 0.88, drift));
  // Thin glass is pale, thick glass is deep
  float thin = clamp(near.r * 1.25 + 0.55 * (wide.r - 0.35), 0.0, 1.0);
  c = mix(c * mix(vec3(1.0), clamp(c / max(lum * 2.2, 1e-3), 0.0, 1.2), 0.45), c + lum * 0.13, smoothstep(0.25, 0.85, thin));
  return c * (0.30 + 1.35 * thin) * mix(0.62, 1.0, near.g);
}

float candleDisc(vec2 p, float soft) {
  float m = 0.0;
  for (int i = 0; i < ${MAX_CANDLES}; i++) {
    if (i >= uCandleCount) break;
    m = max(m, smoothstep(soft, -soft, length(p - uCandles[i].xy) - uCandles[i].z));
  }
  return m;
}

// The shade under and close round the furniture. It ends nearer to a thing than she can come,
// so wherever she can stand the light is untouched.
float underThings(vec2 p) {
  float near = 1e3;
  for (int i = 0; i < ${MAX_THINGS}; i++) {
    if (i >= uThingCount) break;
    vec2 d = p - uThings[i].xy, h = uThings[i].zw, c = uThingTurn[i];
    vec2 q = abs(vec2(d.x * c.x - d.y * c.y, d.x * c.y + d.y * c.x)) - h;
    near = min(near, h.y > 0.0 ? length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) : length(d) - h.x);
  }
  return mix(0.12, 1.0, smoothstep(-0.12, 0.18, near));
}

// Chevrons for red, dots for green, waves for blue; mixed light shows both.
float motif(vec2 p, vec3 b) {
  float m = 0.0;
  vec2 q = p * 3.4;
  m = max(m, b.r * smoothstep(0.11, 0.05, abs(fract(q.y + abs(fract(q.x) - 0.5) * 1.4) - 0.5)));
  m = max(m, b.g * smoothstep(0.22, 0.14, length(fract(p * 3.0) - 0.5)));
  q = p * 3.2;
  m = max(m, b.b * smoothstep(0.10, 0.04, abs(fract(q.y + 0.22 * sin(q.x * 6.2831)) - 0.5)));
  return m * (1.0 - b.r * b.g * b.b);
}

float ring(float d, float r, float w) { float aa = fwidth(d); return smoothstep(w + aa, w - aa, abs(d - r)); }

void main() {
  vec2 p = vec2(vP.x + 8.0, vP.z);
  if (uProbe > 0.5) { gl_FragColor = vec4(max(floorBits(p, 1.0), candleDisc(p, 1e-5)), 1.0); return; }

  vec2 uv = p / vec2(16.0, 9.0);
  vec4 A = texture2D(tFloorA, uv), B = texture2D(tFloorB, uv);
  vec3 alb = A.rgb * A.rgb;
  float rough = A.a, metal = B.a;
  vec3 N = normalize(vec3((B.r - 0.5) * 0.5, 1.0, (B.g - 0.5) * 0.5));
  vec3 V = normalize(cameraPosition - vP);

  // Inlaid brass rings: exact rim of each chandelier's pool, the kilns and the goal
  vec3 emit = vec3(0.0);
  float brass = 0.0;
  for (int i = 0; i < ${MAX_CANDLES}; i++) {
    if (i >= uCandleCount) break;
    float d = length(p - uCandles[i].xy);
    brass = max(brass, ring(d, uCandles[i].z + 0.022, 0.020));
  }
  for (int i = 0; i < ${MAX_KILNS}; i++) {
    if (i >= uKilnCount) break;
    float d = length(p - uKilns[i].xy), r = uKilns[i].z;
    vec3 c = uPal[int(uKilns[i].w + 0.5)];
    brass = max(brass, ring(d, r, 0.022));
    float a = atan(p.y - uKilns[i].y, p.x - uKilns[i].x);
    float inlay = ring(d, r * 0.80, 0.045) * smoothstep(0.1, 0.3, abs(sin(a * 8.0)));
    emit += c * inlay * (0.75 + 0.25 * sin(uSun.w * 2.2 + float(i) * 1.9));
  }
  {
    vec2 q = p - uGoal.xy;
    float d = length(q), a = atan(q.y, q.x);
    brass = max(brass, max(ring(d, uGoal.z, 0.022), ring(d, uGoal.z * 0.30, 0.012)));
    float petal = d - uGoal.z * (0.42 + 0.44 * abs(cos(a * 4.0)));
    float inlay = smoothstep(0.012, -0.012, petal) * smoothstep(uGoal.z * 0.33, uGoal.z * 0.36, d);
    brass = max(brass, smoothstep(0.022, 0.010, abs(petal)) * step(d, uGoal.z));
    vec3 c = uPal[int(uGoal.w + 0.5)];
    alb = mix(alb, c * 0.45 + 0.03, inlay);
    emit += c * inlay * (0.30 + 0.10 * sin(uSun.w * 2.0) + 0.9 * uFlags.z);
  }
  alb = mix(alb, vec3(0.66, 0.46, 0.19), brass);
  metal = max(metal, brass); rough = mix(rough, 0.30, brass);

  vec3 F0 = mix(vec3(0.045), alb, metal), dif = alb * (1.0 - metal * 0.85);
  float ao = screenAO();

  // Sun through the glass
  vec3 bits = floorBits(p, 0.0), lit = vec3(0.0);
  float shade = figureShadow(vP);
  bool bold = uFlags.x > 0.5;
  if (max(bits.r, max(bits.g, bits.b)) > 0.001) {
    vec3 E = stain(p, bits);
    float mark = motif(p * (bold ? 0.62 : 1.0), step(0.5, bits));
    if (bold && min(bits.r, min(bits.g, bits.b)) < 0.5) { E = bitsToColor(bits) * 0.9; mark = mark * 1.25 - 0.62; } else mark *= 0.05;
    E *= uSunCol * shade * (1.0 + mark);
    // The eye reads the pool's colour off the stone, so keep dark slabs from swallowing it
    lit += direct(N, V, sunDir(), E, mix(dif, vec3(0.30), bold ? 0.85 : 0.42), F0, max(rough, 0.24));
  }
  // Old glass is never quite clear: some light scatters and lies as a faint bloom round
  // the pool. It stays far dimmer than the pool, so it cannot be taken for a place to stand.
  if (!bold) {
    vec3 haze = bitsToColor(airBits(vP, 4.6)) * 0.055 + bitsToColor(airBits(vP, 6.0)) * 0.045;
    lit += dif * haze * uSunCol * mix(0.6, 1.0, shade);
  }

  // Candlelight: brightest under the crown, ending at the brass ring the rule is drawn with
  for (int i = 0; i < ${MAX_CANDLES}; i++) {
    if (i >= uCandleCount) break;
    vec2 q = uCandles[i].xy - p;
    float d = length(q), r = uCandles[i].z, k = d / r;
    float flick = 0.97 + 0.03 * sin(uSun.w * 7.0 + float(i) * 2.7) * sin(uSun.w * 2.9 + float(i));
    vec3 warm = uMoonlit > 0.5 ? vec3(1.12, 0.90, 0.64) : vec3(1.25, 0.80, 0.40);
    // Eight flames make eight soft overlapping lobes, not one flat disc
    float lobes = 1.0 + 0.07 * cos(atan(q.y, q.x) * 8.0) * smoothstep(0.15, 0.75, k);
    vec3 E = warm * flick * lobes * smoothstep(0.022, -0.022, d - r) * (2.75 * exp(-k * k * 0.85) + 0.32);
    E += warm * flick * 0.11 * exp(-max(k - 1.0, 0.0) * 2.6) * step(r, d);
    lit += direct(N, V, normalize(vec3(q.x, 3.1, q.y)), E, mix(dif, vec3(0.30), 0.22), F0, max(rough, 0.3));
  }

  lit += pointLights(vP, N, V, dif, F0, rough, ao, true);

  // Bounced light, without its own mirror term: the real reflection follows
  vec3 E = uAmbUp;
  for (int i = 0; i < ${MAX_REGIONS}; i++) {
    if (uWin[i].z <= 0.0) continue;
    vec3 d = vec3(uWin[i].x - 8.0, uWin[i].y, 0.0) - vP;
    float d2 = dot(d, d); vec3 L = d / sqrt(d2);
    E += uWinCol[i] * L.y * max(-L.z, 0.0) * uWin[i].z / (PI * (d2 + uWin[i].z * 0.6));
  }
  lit += dif * E * ao;

  // Planar reflection, blurred by how worn each slab is
  vec4 rc = uReflectMat * vec4(vP, 1.0);
  vec2 ruv = rc.xy / rc.w + N.xz * vec2(0.55, 0.35);
  float lod = clamp(rough * 7.0 - 0.4, 0.0, 5.0), spread = 0.0016 * exp2(lod);
  float a0 = ign(gl_FragCoord.xy) * 6.2831;
  vec3 refl = vec3(0.0);
  for (int i = 0; i < 8; i++) {
    float th = a0 + float(i) * 2.39996, rr = sqrt((float(i) + 0.5) / 8.0) * spread;
    refl += min(textureLod(tReflect, ruv + rr * vec2(cos(th), sin(th) * 1.75), lod).rgb, vec3(6.0));
  }
  refl *= 0.125;
  float nv = max(dot(N, V), 0.0);
  vec3 F = F0 + (max(vec3(1.0 - rough), F0) - F0) * pow(1.0 - nv, 5.0);
  // Held back on purpose: a mirrored window must never pass for a lit pool
  float peak = max(refl.r, max(refl.g, refl.b));
  refl *= 1.0 / (1.0 + peak * 0.9);
  refl = mix(refl, vec3(dot(refl, vec3(0.3, 0.5, 0.2))), 0.35);
  lit += refl * F * mix(0.6, 1.0, B.b) * mix(0.5, 1.0, ao);
  lit *= underThings(p);

  lit += emit;

  if (uFlags.y > 0.5) {
    vec3 c = max(floorBits(p, 1.0), candleDisc(p, 1e-5));
    vec3 e = abs(c - max(floorBits(p + vec2(0.03, 0.0), 1.0), candleDisc(p + vec2(0.03, 0.0), 1e-5)))
           + abs(c - max(floorBits(p + vec2(0.0, 0.03), 1.0), candleDisc(p + vec2(0.0, 0.03), 1e-5)));
    if (e.r + e.g + e.b > 0.5) lit = vec3(3.0);
    vec2 m = min(p, vec2(16.0, 9.0) - p);
    if (abs(min(m.x, m.y) - 0.3) < 0.02) lit = vec3(2.0, 0.2, 0.2);
  }
  gl_FragColor = vec4(min(lit, vec3(24.0)), 1.0);
}`;
