import { inDisc, lightAt, supports } from '../rules/light.ts';
import type { Level, Mask } from '../rules/types.ts';
import { MARGIN, ROOM_D, ROOM_W, SUN_RATE, WALK_SPEED } from '../rules/world.ts';
import { Recorder } from '../sim/recording.ts';
import type { Recording } from '../sim/recording.ts';
import { STEP_HZ } from '../sim/sim.ts';

const CELL = 0.25;
const SUN_STEPS = 96;
export const TICK_S = 0.125;
const PROBE = 0.1;

const NX = ROOM_W / CELL + 1;
const NY = ROOM_D / CELL + 1;
const NS = SUN_STEPS + 1;
// Twice the resolution, so the midpoint of every move is on the grid too.
const HX = NX * 2 - 1;
const HY = NY * 2 - 1;
const HS = NS * 2 - 1;

export interface SolveOptions {
  /** Keep the sun at sun0. */
  freezeSun?: boolean;
  /** Kilns do nothing. */
  noKilns?: boolean;
}

export interface Node { x: number; y: number; t: number; mask: Mask }

export interface Solution {
  seconds: number;
  /** One entry per tick, starting with the start position. */
  path: Node[];
}

export interface SolveResult {
  solution: Solution | null;
  states: number;
}

/** The level with its hanging screens taken away. */
export const withoutScreens = (level: Level): Level =>
  ({ ...level, panels: level.panels.filter(p => p.outside === 'opaque') });

const snap = (v: number, unit: number): number => {
  const n = Math.round(v / unit);
  if (Math.abs(n * unit - v) > 1e-9) throw new Error(`${v} is not a multiple of ${unit}`);
  return n;
};

/** Returns safe(hx, hy, hs, mask) in half-grid units, computed on demand. */
function safety(level: Level): (hx: number, hy: number, hs: number, mask: Mask) => boolean {
  // One byte per point: bit m is set when colour m is safe there. 255 is unknown;
  // colour 0 does not exist, so bit 0 stays clear in every real entry.
  const memo = new Uint8Array(HX * HY * HS).fill(255);
  const probes = [[0, 0], [PROBE, 0], [-PROBE, 0], [0, PROBE], [0, -PROBE]] as const;
  return (hx, hy, hs, mask) => {
    const i = (hs * HY + hy) * HX + hx;
    let bits = memo[i];
    if (bits === 255) {
      const x = hx * CELL / 2, y = hy * CELL / 2, t = hs / (2 * SUN_STEPS);
      bits = 0;
      if (x >= MARGIN && x <= ROOM_W - MARGIN && y >= MARGIN && y <= ROOM_D - MARGIN) {
        const light = probes.map(([dx, dy]) => lightAt(level, x + dx, y + dy, t));
        for (let m = 1; m < 8; m++) if (light.every(l => supports(l, m))) bits |= 1 << m;
      }
      memo[i] = bits;
    }
    return (bits >> mask & 1) === 1;
  };
}

/** Breadth-first search, so the first solution found is a shortest one. */
export function solve(level: Level, opts: SolveOptions = {}): SolveResult {
  const safe = safety(level);
  const pack = (ix: number, iy: number, is: number, m: Mask): number => ((m * NS + is) * NY + iy) * NX + ix;
  const parent = new Int32Array(8 * NS * NY * NX).fill(-1);
  const queue: number[] = [];

  const unpack = (id: number): Node => {
    const ix = id % NX; id = (id - ix) / NX;
    const iy = id % NY; id = (id - iy) / NY;
    const is = id % NS;
    return { x: ix * CELL, y: iy * CELL, t: is / SUN_STEPS, mask: (id - is) / NS };
  };

  const x0 = snap(level.start.x, CELL), y0 = snap(level.start.y, CELL), s0 = snap(level.sun0, 1 / SUN_STEPS);
  const root = pack(x0, y0, s0, level.start.mask);
  if (!safe(x0 * 2, y0 * 2, s0 * 2, level.start.mask)) return { solution: null, states: 0 };
  parent[root] = root;
  queue.push(root);

  const sunMoves = opts.freezeSun ? [0] : [0, -1, 1];

  for (let head = 0; head < queue.length; head++) {
    const id = queue[head];
    const { x, y, mask } = unpack(id);
    if (mask === level.goal.mask && inDisc(level.goal, x, y)) {
      const path: Node[] = [];
      for (let n = id; ; n = parent[n]) {
        path.push(unpack(n));
        if (n === root) break;
      }
      return { solution: { seconds: (path.length - 1) * TICK_S, path: path.reverse() }, states: queue.length };
    }

    const ix = id % NX, iy = Math.floor(id / NX) % NY, is = Math.floor(id / (NX * NY)) % NS;
    const visit = (next: number): void => {
      if (parent[next] !== -1) return;
      parent[next] = id;
      queue.push(next);
    };

    if (!opts.noKilns) {
      for (const k of level.kilns) {
        if (k.mask !== mask && inDisc(k, x, y) && safe(ix * 2, iy * 2, is * 2, k.mask)) visit(pack(ix, iy, is, k.mask));
      }
    }
    for (const ds of sunMoves) {
      const js = is + ds;
      if (js < 0 || js >= NS) continue;
      for (let dy = -1; dy <= 1; dy++) {
        const jy = iy + dy;
        if (jy < 0 || jy >= NY) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const jx = ix + dx;
          if (jx < 0 || jx >= NX) continue;
          if (safe(jx * 2, jy * 2, js * 2, mask) && safe(ix + jx, iy + jy, is + js, mask)) visit(pack(jx, jy, js, mask));
        }
      }
    }
  }
  return { solution: null, states: queue.length };
}

/** Turns a solution into input the simulation can play. */
export function toRecording(level: Level, { path }: Solution): Recording {
  const rec = new Recorder(level.id);
  const full = WALK_SPEED * TICK_S;
  const sunFull = SUN_RATE * TICK_S;
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i];
    rec.push({
      mx: (b.x - a.x) / full,
      my: (b.y - a.y) / full,
      sun: Math.round((b.t - a.t) / sunFull),
      action: a.mask !== b.mask,
    }, TICK_S * STEP_HZ);
  }
  // The search stops on the goal's rim, where float drift can leave the figure just outside.
  // Finish with one tick's walk towards the centre.
  const end = path[path.length - 1];
  const gx = level.goal.x - end.x, gy = level.goal.y - end.y;
  const dist = Math.hypot(gx, gy);
  if (dist > 0) rec.push({ mx: gx / dist / 2, my: gy / dist / 2, sun: 0, action: false }, TICK_S * STEP_HZ);
  return rec.recording;
}
