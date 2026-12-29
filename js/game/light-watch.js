'use strict';

/* Answers one question while the player walks: can she still get home today?
 *
 * Unlike the solver, which finds a safe route, this search is deliberately
 * generous: full speed in every direction, light sampled only at grid nodes, and
 * more time in the dark than the glass really survives. Furniture blocks only the
 * nodes that no real step could be rounded to. So "no" is certain, and
 * the game may tell the player. It runs in small slices, a little every frame. */
class LightWatch {
  constructor(level, dayDuration) {
    this.level = level;
    this.GRID = 0.25;
    this.GX = 65; this.GY = 37;
    this.CELLS = this.GX * this.GY;
    this.DARK = 55;      // tenths of a grid step walked in the dark; the real grace is 42
    this.steps = Math.floor(dayDuration * WALK_SPEED / this.GRID);
    this.masks = [...new Set([level.start.mask, ...level.kilns.map(k => k.mask)])];
    this.light = new Int8Array(this.CELLS * (this.steps + 1)).fill(-1);
    this.cur = new Uint8Array(this.CELLS * this.masks.length);
    this.next = new Uint8Array(this.cur.length);
    this.kilnCells = level.kilns.map(k => this.cellsNear(k.x, k.y, k.r + 0.18));
    this.goalCells = this.cellsNear(level.goal.x, level.goal.y, level.goal.r + 0.18);
    this.goalColour = this.masks.indexOf(level.goal.mask);
    // A node stands for places up to 0.18 away, and she keeps BODY away from things
    this.solid = Uint8Array.from({ length: this.CELLS }, (_, cell) => (roomAt(level, Math.floor(cell / this.GY) * this.GRID, (cell % this.GY) * this.GRID) < BODY - 0.19 ? 1 : 0));
    this.busy = false;
    this.lost = false;
  }

  cellsNear(x, y, r) {
    const out = [];
    for (let gx = 0; gx < this.GX; gx++) for (let gy = 0; gy < this.GY; gy++) {
      if (Math.hypot(gx * this.GRID - x, gy * this.GRID - y) <= r) out.push(gx * this.GY + gy);
    }
    return out;
  }

  lightOf(step, cell) {
    const k = step * this.CELLS + cell;
    if (this.light[k] < 0) {
      this.light[k] = lightAt(this.level, Math.floor(cell / this.GY) * this.GRID, (cell % this.GY) * this.GRID, step / this.steps);
    }
    return this.light[k];
  }

  begin(s) {
    this.step = Math.floor(s.t * this.steps);
    this.cur.fill(255);
    this.list = [];
    // From where she stands, or from the last pool if she breaks on the way
    for (const p of [{ x: s.x, y: s.y, mask: s.color }, s.checkpoint]) {
      const c = this.masks.indexOf(p.mask);
      for (const cell of this.cellsNear(p.x, p.y, 0.3)) this.put(this.cur, this.list, c * this.CELLS + cell, 0);
    }
    this.fire(this.cur, this.list);
    this.busy = true;
  }

  put(grid, list, k, dark) {
    if (grid[k] === 255) list.push(k);
    if (dark < grid[k]) grid[k] = dark;
  }

  fire(grid, list) {
    this.level.kilns.forEach((kiln, i) => {
      const to = this.masks.indexOf(kiln.mask);
      for (const cell of this.kilnCells[i]) {
        let best = 255;
        for (let c = 0; c < this.masks.length; c++) best = Math.min(best, grid[c * this.CELLS + cell]);
        if (best < 255) this.put(grid, list, to * this.CELLS + cell, best);
      }
    });
  }

  advance() {
    const { GX, GY, CELLS, cur, next } = this, list = [];
    next.fill(255);
    this.step++;
    for (const k of this.list) {
      const c = Math.floor(k / CELLS), cell = k - c * CELLS, gx = Math.floor(cell / GY), gy = cell % GY, dark = cur[k];
      for (let x = Math.max(0, gx - 1); x <= Math.min(GX - 1, gx + 1); x++) {
        for (let y = Math.max(0, gy - 1); y <= Math.min(GY - 1, gy + 1); y++) {
          const to = x * GY + y;
          if (this.solid[to] || next[c * CELLS + to] === 0) continue;
          const cost = x !== gx && y !== gy ? 14 : 10;
          const d = supports(this.lightOf(this.step, to), this.masks[c]) ? 0 : dark + cost;
          if (d <= this.DARK) this.put(next, list, c * CELLS + to, d);
        }
      }
    }
    this.fire(next, list);
    this.cur = next; this.next = cur; this.list = list;
  }

  /* Spend about budgetMs on the question. Sets `lost` once it is certain. */
  think(s, budgetMs = 1.5) {
    if (this.lost) return;
    if (!this.busy) this.begin(s);
    const until = performance.now() + budgetMs;
    do {
      if (this.goalColour >= 0 && this.goalCells.some(cell => this.cur[this.goalColour * this.CELLS + cell] < 255)) { this.busy = false; return; }
      if (this.step >= this.steps || !this.list.length) { this.busy = false; this.lost = true; return; }
      this.advance();
    } while (performance.now() < until);
  }
}
