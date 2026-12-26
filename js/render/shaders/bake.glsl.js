'use strict';

/* Shaders that run once and write textures: stone grain, the inlaid floor,
 * and each level's stained glass. */

/* Tileable stone: R tone, G height, BA normal. */
const BAKE_STONE_FS = `
varying vec2 vUv;
${NOISE_GLSL}
float pnoise(vec2 p, float per) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash21(mod(i, per)), hash21(mod(i + vec2(1, 0), per)), f.x),
             mix(hash21(mod(i + vec2(0, 1), per)), hash21(mod(i + vec2(1, 1), per)), f.x), f.y);
}
float pfbm(vec2 uv, float per) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 6; i++) { v += a * pnoise(uv * per + float(i) * 7.0, per); per *= 2.0; a *= 0.5; }
  return v;
}
float height(vec2 uv) {
  float g = pfbm(uv, 12.0);
  float pits = smoothstep(0.30, 0.16, pnoise(uv * 90.0, 90.0)) * smoothstep(0.42, 0.62, pfbm(uv + 0.37, 5.0));
  float tool = pnoise(vec2(uv.x * 160.0, uv.y * 24.0 ), 8.0 * 20.0) * 0.10;
  return g * 0.8 + tool - pits * 0.45 + pnoise(uv * 256.0, 256.0) * 0.12;
}
void main() {
  float e = 1.0 / 1024.0, h = height(vUv);
  vec2 g = vec2(height(vUv + vec2(e, 0.0)) - h, height(vUv + vec2(0.0, e)) - h) * 5.0;
  float tone = pfbm(vUv + 0.11, 4.0) * 0.65 + pfbm(vUv + 0.71, 24.0) * 0.35;
  gl_FragColor = vec4(clamp((tone - 0.5) * 1.7 + 0.5, 0.0, 1.0), h, clamp(-g * 0.5 + 0.5, 0.0, 1.0));
}`;

/* The pavement. Neutral marbles only: a coloured slab would read as coloured
 * light, and the light is the rule. Two outputs, picked by uOut:
 * 0 = albedo (sqrt) + roughness, 1 = normal, joint depth, brass mask. */
const BAKE_FLOOR_FS = `
varying vec2 vUv;
uniform float uOut;
${NOISE_GLSL}

const vec3 CREAM = vec3(0.56, 0.515, 0.44);
const vec3 BONE  = vec3(0.40, 0.375, 0.335);
const vec3 GREY  = vec3(0.205, 0.205, 0.205);
const vec3 UMBER = vec3(0.225, 0.180, 0.150);
const vec3 COAL  = vec3(0.092, 0.092, 0.098);
const vec3 BRASS = vec3(0.62, 0.43, 0.18);

struct Slab { vec3 col; float edge; vec2 id; float brass; };

// Pointed eight-ray star: two overlaid squares.
float star8(vec2 p, float s) {
  p = abs(p);
  return min(max(p.x, p.y), (p.x + p.y) * 0.70711) - s;
}
float oct8(vec2 p, float s) {
  p = abs(p);
  return max(max(p.x, p.y), (p.x + p.y) * 0.70711) - s;
}
void line(inout Slab t, float d, float w) {   // brass strip centred on d = 0
  if (abs(d) < w) { t.col = BRASS; t.brass = 1.0; t.edge = w - abs(d); t.id = vec2(91.0, 7.0); }
  else t.edge = min(t.edge, abs(d) - w);
}

Slab field(vec2 p) {                          // star-and-cross
  vec2 T = vec2(14.5 / 16.0, 7.5 / 8.0);
  vec2 g = (p - vec2(0.75)) / T, c = floor(g), f = (fract(g) - 0.5);
  float s = star8(f, 0.3536) * T.x;
  float alt = mod(c.x + c.y, 2.0);
  Slab t; t.brass = 0.0;
  if (s < 0.0) {
    float o = oct8(f, 0.205) * T.x, k = star8(f.yx, 0.105) * T.x;
    t.edge = min(-s, abs(o)); t.edge = min(t.edge, abs(k));
    if (k < 0.0)      { t.col = alt > 0.5 ? CREAM : UMBER; t.id = c + 0.3; }
    else if (o < 0.0) { t.col = alt > 0.5 ? COAL : BONE; t.id = c + 0.6; }
    else {
      float sec = floor((atan(f.y, f.x) / 6.28318 + 1.0) * 8.0 + 0.5);
      float a = abs(fract((atan(f.y, f.x) / 6.28318 + 1.0) * 8.0 + 0.5) - 0.0);
      t.col = alt > 0.5 ? CREAM : GREY; t.id = c * 9.0 + sec;
      t.edge = min(t.edge, min(a, 1.0 - a) * length(f) * T.x * 0.785);
    }
  } else {
    vec2 q = fract(g + 0.5) - 0.5, qc = floor(g + 0.5);
    float dia = (abs(q.x) + abs(q.y)) * 0.70711 - 0.098;
    t.edge = min(s, abs(dia) * T.x);
    bool in_ = dia < 0.0;
    t.col = in_ ? CREAM : mix(COAL, UMBER, 0.35); t.id = qc + (in_ ? 0.45 : 0.8);
  }
  return t;
}

Slab rose(vec2 q, float r) {                  // the wheel in the middle
  Slab t; t.brass = 0.0; t.edge = 1.0;
  float ang = atan(q.y, q.x) / 6.28318 + 0.5;
  if (r < 0.60) {                             // sixteen-ray compass
    float a = fract(ang * 8.0) - 0.5, a2 = fract(ang * 8.0 + 0.5) - 0.5;
    float w = 0.60 * 0.92;
    float d1 = (w - r) * 0.32 - abs(a) * r * 0.785, d2 = (w * 0.72 - r) * 0.42 - abs(a2) * r * 0.785;
    if (d1 > 0.0)      { bool h = a > 0.0; t.col = h ? CREAM : BONE; t.edge = min(d1, abs(a) * r * 0.785); t.id = vec2(floor(ang * 8.0), h ? 1.0 : 2.0); }
    else if (d2 > 0.0) { bool h = a2 > 0.0; t.col = h ? UMBER : GREY; t.edge = min(d2, min(-d1, abs(a2) * r * 0.785)); t.id = vec2(floor(ang * 8.0 + 0.5), h ? 3.0 : 4.0); }
    else               { t.col = COAL; t.edge = min(-d1, -d2); t.id = vec2(5.0); }
    if (r < 0.085)     { t.col = CREAM; t.edge = 0.085 - r; t.id = vec2(6.0); } else t.edge = min(t.edge, r - 0.085);
  } else if (r < 2.02) {                      // logarithmic swirl of triangles
    const float N = 32.0;
    float l = log(r / 0.6) * N / 6.28318, a = ang * N;
    vec2 g = vec2(a + l, a - l), c = floor(g), f = fract(g);
    float w = 6.28318 * r / N * 0.70711;
    bool up = f.x - f.y > 0.0;
    vec2 e = min(f, 1.0 - f);
    t.edge = min(min(e.x, e.y), abs(f.x - f.y) * 0.70711) * w;
    float arm = mod(c.x, 4.0);
    t.col = up ? (arm < 1.0 ? BONE : CREAM) : (arm < 2.0 ? COAL : (arm < 3.0 ? UMBER : GREY));
    t.id = mod(c, N) + (up ? 0.2 : 0.7);
  } else if (r < 2.32) {                      // dog-tooth ring
    float a = ang * 56.0, f = fract(a), h = (r - 2.02) / 0.30;
    float tri = h - (1.0 - abs(f * 2.0 - 1.0));
    t.edge = abs(tri) * 0.10;
    t.col = tri < 0.0 ? CREAM : COAL; t.id = vec2(tri < 0.0 ? floor(a) : floor(a + 0.5), 40.0);
  } else {                                    // plain curved slabs
    float a = ang * 24.0, f = fract(a);
    t.edge = min(f, 1.0 - f) * 6.28318 * r / 24.0;
    t.col = mix(BONE, UMBER, 0.45); t.id = vec2(floor(a), 60.0);
  }
  line(t, r - 0.60, 0.016); line(t, r - 2.02, 0.016); line(t, r - 2.32, 0.012);
  return t;
}

Slab border(vec2 p, float e) {                // interlaced guilloche
  bool side = min(p.x, 16.0 - p.x) < min(p.y, 9.0 - p.y);
  float s = side ? (p.y - 0.375) / (8.25 / 11.0) : (p.x - 0.375) / (15.25 / 20.0);
  float v = e - 0.375, L = 0.7563;
  Slab t; t.brass = 0.0; t.col = COAL; t.id = vec2(floor(s), side ? 71.0 : 72.0);
  float A = 0.150, w = 0.050, slope = sqrt(1.0 + pow(A * PI_ / L * cos(s * PI_), 2.0));
  float y1 = A * sin(s * PI_);
  float d1 = abs(v - y1) / slope - w, d2 = abs(v + y1) / slope - w;
  bool over = mod(floor(s + 0.5), 2.0) < 0.5;
  float top = over ? d1 : d2, low = over ? d2 : d1;
  float eye = length(vec2((fract(s) - 0.5) * L, v)) - 0.062;
  t.edge = min(min(abs(top), abs(eye)), top > 0.0 ? abs(low) : 1.0);
  if (top < 0.0)      { t.col = CREAM; t.id = vec2(floor(s * 2.0), over ? 81.0 : 82.0); }
  else if (low < 0.0) { t.col = BONE;  t.id = vec2(floor(s * 2.0), over ? 82.0 : 81.0); }
  else if (eye < 0.0) { t.col = UMBER; t.id = vec2(floor(s), 83.0); }
  return t;
}

Slab slab(vec2 p) {
  float e = min(min(p.x, 16.0 - p.x), min(p.y, 9.0 - p.y));
  vec2 q = p - vec2(8.0, 4.5);
  float r = length(q);
  Slab t;
  if (e < 0.10)      { t.col = GREY; t.id = floor(p * 1.1); t.edge = 0.10 - e; t.brass = 0.0; }
  else if (e < 0.64) t = border(p, e);
  else if (e < 0.75) { t.col = COAL; t.id = floor(p * 0.9) + 50.0; t.edge = min(e - 0.64, 0.75 - e); t.brass = 0.0; }
  else if (r < 2.55) { t = rose(q, r); t.edge = min(t.edge, 2.55 - r); }
  else               { t = field(p); t.edge = min(t.edge, min(r - 2.55, e - 0.75)); }
  line(t, e - 0.10, 0.010); line(t, e - 0.64, 0.012);
  if (e > 0.6) line(t, r - 2.55, 0.018);
  return t;
}

float veins(vec2 p, vec2 id) {
  vec2 o = hash22(id * 3.7) * 40.0;
  float a = hash21(id + 5.1) * 6.283;
  p = mat2(cos(a), sin(a), -sin(a), cos(a)) * p * vec2(1.0, 1.8) + o;
  vec2 w = vec2(fbm(p * 1.7), fbm(p * 1.7 + 9.2)) * 1.5;
  float v = 1.0 - abs(noise2(p * 1.8 + w) * 2.0 - 1.0);
  float v2 = 1.0 - abs(noise2(p * 5.0 + w * 2.0) * 2.0 - 1.0);
  return pow(v, 9.0) * 0.8 + pow(v2, 12.0) * 0.35;
}

float heightAt(vec2 p, Slab t) {
  vec2 tilt = (hash22(t.id * 1.9 + 3.3) - 0.5) * 0.020;     // no two slabs lie quite level
  float joint = smoothstep(0.0, 0.010, t.edge);
  float worn = fbm(p * 1.3) * 0.010 + fbm(p * 9.0) * 0.0012;
  return joint * 0.0035 + dot(tilt, p) + worn;
}

void main() {
  vec2 p = vUv * vec2(16.0, 9.0);
  Slab t = slab(p);
  float px = 16.0 / 3072.0;
  if (uOut < 0.5) {
    float v = veins(p, t.id), cloud = fbm(p * 3.0 + hash22(t.id) * 20.0);
    float lum = dot(t.col, vec3(0.33));
    vec3 c = t.col * (0.80 + 0.34 * hash21(t.id + 0.9)) * (0.76 + 0.48 * cloud);
    c = mix(c, lum > 0.3 ? c * vec3(0.50, 0.47, 0.44) : c + vec3(0.17, 0.165, 0.155), v * 0.62);
    if (t.brass > 0.5) c = BRASS * (0.75 + 0.4 * noise2(p * 30.0));
    float joint = smoothstep(0.0015, 0.0075, t.edge);
    float dirt = smoothstep(0.42, 0.75, fbm(p * 0.9 + 4.0));
    c *= mix(0.30, 1.0, joint) * mix(1.0, 0.80, dirt);
    c *= mix(0.72, 1.0, smoothstep(0.0, 0.045, t.edge) );
    float scratch = pow(noise2(vec2(p.x * 3.0 + p.y * 40.0, p.y * 3.0 - p.x * 9.0)), 6.0);
    float rough = 0.17 + 0.20 * fbm(p * 2.1 + 7.0) + 0.16 * dirt + 0.18 * scratch + (1.0 - joint) * 0.5 + v * 0.05;
    if (t.brass > 0.5) rough = 0.30 + 0.2 * noise2(p * 14.0);
    gl_FragColor = vec4(sqrt(c), clamp(rough, 0.08, 0.95));
  } else {
    float h = heightAt(p, t);
    vec2 g = vec2(heightAt(p + vec2(px, 0.0), slab(p + vec2(px, 0.0))) - h,
                  heightAt(p + vec2(0.0, px), slab(p + vec2(0.0, px))) - h) / px;
    // Steps between tilted slabs are meaningless in a derivative; keep the joint, drop the jump.
    vec2 tilt = (hash22(t.id * 1.9 + 3.3) - 0.5) * 0.020;
    g = mix(tilt, clamp(g, -0.25, 0.25), length(g) > 0.25 ? 0.4 : 1.0);
    gl_FragColor = vec4(clamp(-g * 2.0 + 0.5, 0.0, 1.0), smoothstep(0.0, 0.03, t.edge), t.brass);
  }
}`.replace(/PI_/g, '3.14159265');

/* Stained glass of one panel. uOut 0: transmitted bits (+ coverage);
 * 1: R brightness, G clear of lead, B per-piece random, A relief. */
const BAKE_PANEL_FS = `
varying vec2 vUv;
uniform float uOut;
uniform float uSeed;
uniform float uWall;     // 1 for the great windows, 0 for hanging screens
uniform vec4 uBox[${MAX_REGIONS}]; // minU, maxU, minZ, maxZ
${NOISE_GLSL}
${REGION_GLSL}

// Distance along the outline, for the border pieces.
float edgeRun(int r, vec2 p) {
  float md = 1e9, run = 0.0, best = 0.0;
  int b = r * ${REGION_VERTS};
  for (int i = 0; i < ${REGION_VERTS}; i++) {
    vec2 a = uPoly[b + i], c = uPoly[b + (i == ${REGION_VERTS - 1} ? 0 : i + 1)], e = c - a;
    float L = length(e), h = clamp(dot(p - a, e) / max(L * L, 1e-9), 0.0, 1.0), d = length(p - a - e * h);
    if (d < md) { md = d; best = run + h * L; }
    run += L;
  }
  return best;
}

void main() {
  vec2 p = vUv * vec2(16.0, 6.0);
  if (uOut < 0.5) { gl_FragColor = vec4(panelBits(0, p, 0.012), 1.0); return; }

  float sd = -1.0; int hit = 0;
  for (int i = 0; i < ${MAX_REGIONS}; i++) {
    if (uRegOn[i] < 0.5) continue;
    float s = regionSd(i, p);
    if (s > sd) { sd = s; hit = i; }
  }
  if (sd < 0.0) { gl_FragColor = vec4(0.5, uPanelClear[0], 0.5, 0.5); return; }

  vec4 bx = uBox[hit];
  float w = bx.y - bx.x, n = max(1.0, floor(w / 1.45 + 0.5)), lw = w / n;
  float lx = mod(p.x - bx.x, lw) - lw * 0.5, col = floor((p.x - bx.x) / lw);
  float lead = 1e9;          // distance to the nearest came
  vec2 id;

  float strip = 0.21;
  if (sd < strip) {
    float run = edgeRun(hit, p) / 0.235, f = fract(run);
    lead = min(min(f, 1.0 - f) * 0.235, strip - sd);
    lead = min(lead, sd + 0.01);
    id = vec2(floor(run), 200.0 + float(hit));
  } else {
    lead = sd - strip;
    float pitch = 1.32, zz = p.y - bx.z - 0.80, row = floor(zz / pitch);
    vec2 q = vec2(lx, (fract(zz / pitch) - 0.5) * pitch);
    float R = min(0.46, lw * 0.34), rc = length(q);
    if (uWall < 0.5) {                         // screens: plain tall panes
      vec2 g = vec2(lx / (lw * 0.5) + 1.0, (p.y - bx.z) / 0.62), f = fract(g);
      vec2 e = min(f, 1.0 - f) * vec2(lw * 0.5, 0.62);
      lead = min(lead, min(e.x, e.y));
      id = floor(g) + col * 31.0;
    } else if (rc < R && p.y < bx.w - 1.05) { // medallion
      float a = atan(q.y, q.x) / 6.28318 + 0.5;
      lead = min(lead, min(R - rc, abs(rc - R * 0.80)));
      if (rc > R * 0.80) { float f = fract(a * 16.0); lead = min(lead, min(f, 1.0 - f) * rc * 0.39); id = vec2(floor(a * 16.0), 20.0 + row); }
      else {
        float petal = rc - R * (0.52 + 0.24 * abs(cos(a * 6.28318 * 4.0)));
        lead = min(lead, abs(petal) * 0.8);
        if (rc < R * 0.22)      { lead = min(lead, R * 0.22 - rc); id = vec2(3.0, row); }
        else {
          lead = min(lead, rc - R * 0.22);
          float f = fract(a * 8.0 + 0.5);
          if (petal < 0.0) lead = min(lead, min(f, 1.0 - f) * rc * 0.78);
          id = vec2(floor(a * 8.0 + 0.5) + (petal < 0.0 ? 0.0 : 30.0), 50.0 + row);
        }
      }
      id += col * 13.0;
    } else {                                   // diamond quarries
      if (p.y < bx.w - 1.05) lead = min(lead, rc - R);
      vec2 g = vec2(lx + p.y * 0.72, lx - p.y * 0.72) / 0.30, f = fract(g);
      vec2 e = min(f, 1.0 - f);
      lead = min(lead, min(e.x, e.y) * 0.30 * 0.81);
      id = floor(g) + col * 31.0;
    }
  }
  id += uSeed;
  float rnd = hash21(id), rnd2 = hash21(id + 41.7);

  // Hand-blown sheet: streaks, seeds and a little painted shading at the leads
  float streak = fbm(vec2(p.x * 5.0 + rnd * 30.0, p.y * 1.3 + rnd2 * 20.0));
  float seeds = smoothstep(0.16, 0.05, noise2(p * 42.0 + rnd * 9.0));
  float lum = 0.22 + 0.56 * pow(rnd, 1.3) + 0.55 * (streak - 0.5) + 0.12 * seeds;
  lum *= mix(0.60, 1.0, smoothstep(0.012, 0.075, lead));
  lum *= 1.0 - 0.45 * smoothstep(0.45, 0.8, fbm(p * 1.4 + 3.0));   // grime outside

  float came = smoothstep(0.011, 0.019, lead);
  if (uWall > 0.5) {
    float bar = abs(mod(p.y - bx.z + 0.12, 1.32) - 0.66);
    came *= smoothstep(0.010, 0.018, bar);
  }
  gl_FragColor = vec4(clamp(lum, 0.0, 1.0), came, rnd2, clamp(lead / 0.04, 0.0, 1.0));
}`;
