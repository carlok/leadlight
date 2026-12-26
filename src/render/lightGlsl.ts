import { sun } from '../rules/sun.ts';
import type { Level } from '../rules/types.ts';

const MAX_VERTS = 64, MAX_REGIONS = 16, MAX_PANELS = 8, MAX_CANDLES = 8;

/** The GPU port of lightAt. Same order, same comparisons. */
export const LIGHT_GLSL = `
uniform int uPanelCount;
uniform vec4 uPanels[${MAX_PANELS}];   // y, opaque, first region, region count
uniform ivec3 uRegions[${MAX_REGIONS}]; // first vertex, vertex count, mask
uniform vec2 uVerts[${MAX_VERTS}];
uniform int uCandleCount;
uniform vec3 uCandles[${MAX_CANDLES}];  // x, y, r
uniform vec2 uSun;                      // tan(az), tan(el) / cos(az)

bool inPoly(int first, int count, vec2 p) {
  bool c = false;
  for (int i = 0, j = count - 1; i < count; j = i++) {
    vec2 a = uVerts[first + i], b = uVerts[first + j];
    if ((a.y > p.y) != (b.y > p.y) && p.x < (b.x - a.x) * (p.y - a.y) / (b.y - a.y) + a.x) c = !c;
  }
  return c;
}

/** Mask of the glass at (u, z) in a panel, or -1 outside its panes. */
int glassAt(int panel, vec2 uz) {
  int first = int(uPanels[panel].z), end = first + int(uPanels[panel].w);
  for (int r = first; r < end; r++) {
    if (inPoly(uRegions[r].x, uRegions[r].y, uz)) return uRegions[r].z;
  }
  return -1;
}

int lightAt(vec2 p) {
  int mask = 7;
  for (int i = 0; i < uPanelCount; i++) {
    float d = p.y - uPanels[i].x;
    if (d <= 0.) continue;
    int hit = glassAt(i, vec2(p.x + d * uSun.x, d * uSun.y));
    mask &= hit >= 0 ? hit : (uPanels[i].y > .5 ? 0 : 7);
  }
  for (int i = 0; i < uCandleCount; i++) {
    vec2 q = p - uCandles[i].xy;
    if (dot(q, q) <= uCandles[i].z * uCandles[i].z) mask |= 7;
  }
  return mask;
}
`;

/** Uploads a level's glass and the sun for LIGHT_GLSL. The program must be in use. */
export function setLight(gl: WebGL2RenderingContext, program: WebGLProgram, level: Level, t: number): void {
  const at = (name: string): WebGLUniformLocation | null => gl.getUniformLocation(program, name);
  const panels: number[] = [], regions: number[] = [], verts: number[] = [];
  for (const p of level.panels) {
    panels.push(p.y, p.outside === 'opaque' ? 1 : 0, regions.length / 3, p.regions.length);
    for (const r of p.regions) {
      regions.push(verts.length / 2, r.poly.length, r.mask);
      for (const [u, z] of r.poly) verts.push(u, z);
    }
  }
  if (level.panels.length > MAX_PANELS || regions.length > MAX_REGIONS * 3 ||
      verts.length > MAX_VERTS * 2 || level.candles.length > MAX_CANDLES) {
    throw new Error(`${level.id} has more glass than the shader allows`);
  }
  const s = sun(t);
  gl.uniform1i(at('uPanelCount'), level.panels.length);
  gl.uniform4fv(at('uPanels'), panels);
  gl.uniform3iv(at('uRegions'), regions);
  gl.uniform2fv(at('uVerts'), verts);
  gl.uniform1i(at('uCandleCount'), level.candles.length);
  gl.uniform3fv(at('uCandles'), level.candles.flatMap(c => [c.x, c.y, c.r]));
  gl.uniform2f(at('uSun'), Math.tan(s.az), Math.tan(s.el) / Math.cos(s.az));
}
