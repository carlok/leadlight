'use strict';

/* What stands on the floor of the hall. She cannot walk through it, so a level puts it where
 * the straight way would go. Sizes are the footprint on the floor, half of each side or a radius,
 * for somebody 1.30 tall. Light passes over furniture as if it were not there: it stops her, and
 * nothing else, so the coloured floor still shows exactly where she can stand.
 *
 * In a level: things: [{ kind, x, y, turn }], turn in degrees, seen from above, anticlockwise. */
const FURNITURE = {
  table: { half: [0.92, 0.34] },          // a trestle table, laid
  armchair: { half: [0.30, 0.29] },       // high-backed, with a cushion; faces +y before it is turned
  chest: { half: [0.46, 0.25] },          // iron-bound, for linen
  chess: { round: 0.33 },                 // a small round table with a game left standing
  harp: { half: [0.36, 0.17] },
  stool: { round: 0.17 },
};
const BODY = 0.24;                        // how near her middle comes to anything solid

/* How far a point is from the edge of a thing, less than 0 inside, and the way straight out of it */
function thingGap(thing, x, y) {
  const { half, round } = FURNITURE[thing.kind], dx = x - thing.x, dy = y - thing.y;
  if (round) {
    const d = Math.hypot(dx, dy);
    return d > 1e-9 ? { gap: d - round, nx: dx / d, ny: dy / d } : { gap: -round, nx: 0, ny: 1 };
  }
  const a = (thing.turn || 0) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
  const u = dx * c - dy * s, v = dx * s + dy * c, qu = Math.abs(u) - half[0], qv = Math.abs(v) - half[1];
  let gap, nu = 0, nv = 0;
  if (qu > 0 || qv > 0) {
    const ou = Math.max(qu, 0), ov = Math.max(qv, 0);
    gap = Math.hypot(ou, ov); nu = Math.sign(u) * ou / gap; nv = Math.sign(v) * ov / gap;
  } else if (qu > qv) { gap = qu; nu = u < 0 ? -1 : 1; }
  else { gap = qv; nv = v < 0 ? -1 : 1; }
  return { gap, nx: nu * c + nv * s, ny: nv * c - nu * s };
}

/* The room she has at a point: how far the nearest thing is */
const roomAt = (level, x, y) => (level.things || []).reduce((least, t) => Math.min(least, thingGap(t, x, y).gap), Infinity);

/* Where she ends up if she tries to stand at x, y: beside a thing, never in it. Walking against
 * one at an angle therefore slides her along its edge. */
function besideThings(level, x, y) {
  const things = level.things || [];
  for (let round = 0; round < 3; round++) {
    let moved = false;
    for (const t of things) {
      const { gap, nx, ny } = thingGap(t, x, y);
      if (gap >= BODY) continue;
      x += nx * (BODY - gap); y += ny * (BODY - gap); moved = true;
    }
    if (!moved) break;
  }
  return [x, y];
}
