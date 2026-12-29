'use strict';

/* ---- Layered Auto-Sun BFS Solver (0.25 grid, 0.125s tick, monotonic auto-sun) ---- */
function solveLevelBFS(level, dayDuration = 28) {
  const GRID = 0.25, HALF = 0.125;
  const GX = 65, GY = 37, COLS = 8;
  const CELLS = GX * GY * COLS;
  const STEPS = Math.round(dayDuration / 0.125);
  const encCell = (gx, gy, c) => (gx * GY + gy) * COLS + c;
  const decCell = id => {
    const c = id % COLS; let q = (id - c) / COLS;
    const gy = q % GY; const gx = (q - gy) / GY;
    return [gx, gy, c];
  };

  // Shift the grid so the start lies exactly on a node. A start that is not a
  // multiple of GRID would otherwise leave the whole replay offset from the plan.
  const sgx = Math.round(level.start.x / GRID), sgy = Math.round(level.start.y / GRID);
  const ox = level.start.x - sgx * GRID, oy = level.start.y - sgy * GRID;

  // Places clear of the furniture, a little more than the game asks, so that the straight steps
  // between them never brush a corner. The furniture stands still: once is enough.
  const clear = new Uint8Array(129 * 73);
  for (let i = 0; i < 129; i++) for (let j = 0; j < 73; j++) clear[i * 73 + j] = roomAt(level, i * HALF + ox, j * HALF + oy) >= BODY + 0.02 ? 1 : 0;

  const safeAt = (gx2, gy2, t) => {
    if (!clear[gx2 * 73 + gy2]) return 0;
    const x = gx2 * HALF + ox, y = gy2 * HALF + oy;
    if (x < EDGE_MARGIN || x > WORLD_W - EDGE_MARGIN || y < EDGE_MARGIN || y > WORLD_H - EDGE_MARGIN) return 0;
    const pts = [[x,y],[x,y-0.08],[x,y+0.08],[x+0.08,y],[x-0.08,y]];
    let ok = 0xff;
    for (const [px, py] of pts) {
      const m = lightAt(level, px, py, t);
      if (m !== 7) { ok &= (1 << m); if (!ok) break; }
    }
    return ok;
  };

  const startSt = Math.round(level.sun0 * STEPS);
  const sCell = encCell(sgx, sgy, level.start.mask);

  const parent = new Int32Array((STEPS + 1) * CELLS).fill(-1);
  let frontier = [sCell];
  let nextVisited = new Uint8Array(CELLS);

  const gX = level.goal.x, gY = level.goal.y, gR2 = level.goal.r * level.goal.r, gM = level.goal.mask;
  let goalStep = -1, goalCell = -1;

  for (let st = startSt; st < STEPS && goalCell === -1; st++) {
    const tMid = (st + 0.5) / STEPS;
    const tNext = (st + 1) / STEPS;
    const nextFrontier = [];
    nextVisited.fill(0);

    // Cache safe masks per (gx2, gy2) for this single time slice
    const midCache = new Int16Array(129 * 73).fill(-1);
    const dstCache = new Int16Array(129 * 73).fill(-1);
    const getMid = (gx2, gy2) => {
      const k = gx2 * 73 + gy2;
      return midCache[k] !== -1 ? midCache[k] : (midCache[k] = safeAt(gx2, gy2, tMid));
    };
    const getDst = (gx2, gy2) => {
      const k = gx2 * 73 + gy2;
      return dstCache[k] !== -1 ? dstCache[k] : (dstCache[k] = safeAt(gx2, gy2, tNext));
    };

    const nextBase = (st + 1) * CELLS;

    for (let fi = 0; fi < frontier.length; fi++) {
      const cur = frontier[fi];
      const [gx, gy, col] = decCell(cur);
      if (col === gM) {
        const dx = gx * GRID + ox - gX, dy = gy * GRID + oy - gY;
        if (dx * dx + dy * dy <= gR2) { goalStep = st; goalCell = cur; break; }
      }
      const bit = 1 << col;

      // Kiln transition
      if (level.kilns.length) {
        const cx = gx * GRID + ox, cy = gy * GRID + oy;
        for (const k of level.kilns) {
          if (k.mask === col) continue;
          const dx = cx - k.x, dy = cy - k.y;
          if (dx * dx + dy * dy <= k.r * k.r && (getDst(gx * 2, gy * 2) & (1 << k.mask))) {
            const nc = encCell(gx, gy, k.mask);
            if (!nextVisited[nc]) {
              nextVisited[nc] = 1;
              parent[nextBase + nc] = cur;
              nextFrontier.push(nc);
            }
          }
        }
      }

      // Stay or 8-neighbour walk while sun advances one tick
      for (let dx = -1; dx <= 1; dx++) {
        const ngx = gx + dx; if (ngx < 0 || ngx >= GX) continue;
        for (let dy = -1; dy <= 1; dy++) {
          const ngy = gy + dy; if (ngy < 0 || ngy >= GY) continue;
          const nc = encCell(ngx, ngy, col);
          if (nextVisited[nc]) continue;
          if (!(getDst(ngx * 2, ngy * 2) & bit)) continue;
          if (!(getMid(gx * 2 + dx, gy * 2 + dy) & bit)) continue;
          nextVisited[nc] = 1;
          parent[nextBase + nc] = cur;
          nextFrontier.push(nc);
        }
      }
    }
    frontier = nextFrontier;
    if (!frontier.length) break;
  }

  if (goalCell === -1) return { solvable: false, seconds: -1, ticks: [] };
  const path = [];
  let c = goalCell;
  for (let st = goalStep; st >= startSt; st--) {
    path.push(c);
    c = parent[st * CELLS + c];
  }
  path.reverse();

  const scale = GRID / (0.125 * WALK_SPEED);
  const ticks = [];
  for (let i = 1; i < path.length; i++) {
    const [gx0, gy0, c0] = decCell(path[i - 1]);
    const [gx1, gy1, c1] = decCell(path[i]);
    if (c1 !== c0) ticks.push({ vx: 0, vy: 0, useKiln: true });
    else ticks.push({ vx: (gx1 - gx0) * scale, vy: (gy1 - gy0) * scale, useKiln: false });
  }
  return { solvable: true, seconds: ticks.length * 0.125, ticks };
}

class ReplayDriver {
  constructor(ticks) {
    this.ticks = ticks;
    this.idx = 0;
    this.sub = 0;
  }
  get done() { return this.idx >= this.ticks.length; }
  next() {
    if (this.done) return { vx: 0, vy: 0, useKiln: false };
    const f = this.ticks[this.idx];
    const out = { vx: f.vx, vy: f.vy, useKiln: f.useKiln && this.sub === 0 };
    if (++this.sub >= 15) { this.sub = 0; this.idx++; }
    return out;
  }
}
