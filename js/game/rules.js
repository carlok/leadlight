'use strict';


/* =========================================================================
 * 1. EXACT RULES & REFERENCE IMPLEMENTATION (SINGLE SOURCE OF TRUTH)
 * ========================================================================= */
const rad = d => d * Math.PI / 180;
const sun = t => ({ az: rad(-50 + 100 * t), el: rad(20 + 40 * Math.sin(Math.PI * t)) });

function inPoly(p, u, z) {
  let c = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [xi, yi] = p[i], [xj, yj] = p[j];
    if ((yi > z) !== (yj > z) && u < (xj - xi) * (z - yi) / (yj - yi) + xi) c = !c;
  }
  return c;
}

function lightAt(level, x, y, t) {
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
  for (const c of level.candles)
    if ((x - c.x) ** 2 + (y - c.y) ** 2 <= c.r * c.r) mask |= 7;
  return mask;
}

const supports = (light, player) => light === player || light === 7;
