import { sun } from './sun.ts';
import type { Disc, Level, Mask, Poly } from './types.ts';

export function inPoly(p: Poly, u: number, z: number): boolean {
  let c = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [xi, yi] = p[i], [xj, yj] = p[j];
    if ((yi > z) !== (yj > z) && u < (xj - xi) * (z - yi) / (yj - yi) + xi) c = !c;
  }
  return c;
}

export const inDisc = (d: Disc, x: number, y: number): boolean =>
  (x - d.x) ** 2 + (y - d.y) ** 2 <= d.r * d.r;

/**
 * The light on the floor at (x, y) when the sun is at t. This is the rule of the game:
 * the simulation, the solver, the tests and the renderer all answer to it.
 */
export function lightAt(level: Level, x: number, y: number, t: number): Mask {
  let mask = 7;
  const s = sun(t);
  for (const p of level.panels) {
    const d = y - p.y;
    if (d <= 0) continue;
    const u = x + d * Math.tan(s.az);
    const z = d * Math.tan(s.el) / Math.cos(s.az);
    const hit = p.regions.find(r => inPoly(r.poly, u, z));
    mask &= hit ? hit.mask : (p.outside === 'clear' ? 7 : 0);
  }
  for (const c of level.candles) if (inDisc(c, x, y)) mask |= 7;
  return mask;
}

export const supports = (light: Mask, player: Mask): boolean => light === player || light === 7;
