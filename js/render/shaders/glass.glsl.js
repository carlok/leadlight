'use strict';

/* The great windows, seen from inside against the sky. */
const WINDOW_FS = `
varying vec3 vP;
${NOISE_GLSL}
${LIGHT_GLSL}
uniform vec3 uGlassCol;

void main() {
  vec2 p = vec2(vP.x + 8.0, vP.y);
  vec4 g = texture2D(tGlass0, p / vec2(16.0, 6.0));
  vec3 V = normalize(vP - cameraPosition);           // looking out
  // Each piece sits in its came at a slight angle, so glints ripple as the sun turns
  vec2 tilt = (hash22(vec2(floor(g.b * 255.0), 3.0)) - 0.5) * 0.85;
  vec3 D = normalize(V + vec3(tilt, 0.0) * 0.5);
  float toSun = max(dot(D, sunDir()), 0.0);
  float glow = pow(toSun, 14.0) * 1.5 + pow(toSun, 4.0) * 0.45;
  float sky = 0.50 + 0.15 * p.y + 0.9 * (fbm(p * 0.55 + V.xy * 2.0) - 0.5);   // brighter up where the sky is
  vec3 tint = uGlassCol * (0.72 + 0.56 * hash22(vec2(floor(g.b * 255.0), 8.0)).xyx) + vec3(0.03) * g.r;
  vec3 lit = tint * uSunCol * uSkyLum * 0.105 * (0.14 + 3.0 * g.r * g.r + 0.45 * g.r) * (sky + glow) * (1.0 + 0.55 * uFlags.z);

  // Lead cames: dark, rounded, catching a little candle light from the room
  float e = 0.004;
  float h = g.a, hx = texture2D(tGlass0, (p + vec2(e, 0)) / vec2(16.0, 6.0)).a, hy = texture2D(tGlass0, (p + vec2(0, e)) / vec2(16.0, 6.0)).a;
  vec3 N = normalize(vec3(h - hx, h - hy, 0.55) * vec3(-1.0, -1.0, 1.0));
  vec3 lead = pointLights(vP, N, -V, vec3(0.028), vec3(0.25), 0.5, 1.0, false) + vec3(0.004);
  vec3 face = pointLights(vP, vec3(0, 0, 1), -V, vec3(0.0), vec3(0.05), 0.15, 1.0, false);
  gl_FragColor = vec4(min(mix(lead, lit + face, g.g), vec3(14.0)), 1.0);
}`;

/* The empty roundel: dark until she is home. */
const ROSE_FS = `
varying vec3 vP;
${NOISE_GLSL}
${LIGHT_GLSL}
uniform vec3 uRose;       // centre x, centre height, radius
uniform vec3 uRoseCol;

void main() {
  vec2 q = vec2(vP.x + 8.0, vP.y) - uRose.xy;
  float r = length(q) / uRose.z, a = atan(q.y, q.x) / 6.28318 + 0.5;
  float f = fract(a * 8.0);
  float petal = r - (0.46 + 0.46 * abs(sin(a * 6.28318 * 4.0)));
  float lead = min(abs(petal) * 0.7, abs(r - 0.24));
  lead = min(lead, r > 0.24 ? min(f, 1.0 - f) * r * 0.78 : 1.0) * uRose.z;
  float came = smoothstep(0.008, 0.018, lead);
  float rnd = hash21(vec2(floor(a * 8.0), petal < 0.0 ? 1.0 : 2.0) + (r < 0.24 ? 9.0 : 0.0));
  float streak = fbm(q * vec2(9.0, 4.0) + rnd * 20.0);
  vec3 V = normalize(cameraPosition - vP);
  vec3 on = uRoseCol * uSkyLum * (0.45 + 0.55 * rnd + 0.4 * (streak - 0.5)) * (petal < 0.0 ? 1.25 : 0.75) * uFlags.z * 1.3;
  vec3 off = uRoseCol * 0.010 + envRadiance(vP, reflect(-V, vec3((rnd - 0.5) * 0.12, (streak - 0.5) * 0.12, 1.0)), 0.3) * 0.06;
  gl_FragColor = vec4(min(mix(vec3(0.004), on + off, came), vec3(14.0)), 1.0);
}`;

/* Hanging screens draw twice: once multiplying what is behind them, once adding
 * the light the glass itself scatters towards us. */
const SCREEN_FS = `
varying vec3 vP;
${NOISE_GLSL}
${LIGHT_GLSL}
uniform sampler2D tPane;
uniform vec3 uPaneCol;
uniform float uAdd;

void main() {
  vec4 g = texture2D(tPane, vec2(vP.x + 8.0, vP.y) / vec2(16.0, 6.0));
  if (uAdd < 0.5) {
    gl_FragColor = vec4(mix(vec3(0.0), min(uPaneCol * 1.1 + 0.02, vec3(1.0)) * (0.55 + 0.6 * g.r), g.g), 1.0);
    return;
  }
  vec3 V = normalize(cameraPosition - vP);
  vec3 P = vP; P.z = uPanel1Y - 0.01;
  vec3 through = bitsToColor(airBits(P, 1.0));       // light arriving from the window
  vec2 tilt = (hash22(vec2(floor(g.b * 255.0), 5.0)) - 0.5) * 0.5;
  vec3 N = normalize(vec3(tilt * 0.35, 1.0));
  float glint = pow(max(dot(reflect(-sunDir(), N), V), 0.0), 60.0) + pow(max(dot(normalize(-V + vec3(tilt, 0.0)), sunDir()), 0.0), 8.0);
  vec3 c = through * uPaneCol * uSunCol * (0.055 + 0.26 * glint) * (0.2 + 1.4 * g.r);
  c += pointLights(vP, N, V, uPaneCol * 0.05, vec3(0.05), 0.18, 1.0, false);
  c += envRadiance(vP, reflect(-V, N), 0.1) * 0.05;
  gl_FragColor = vec4(mix(vec3(0.006), c, g.g), 1.0);
}`;
