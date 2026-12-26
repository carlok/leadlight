import { describe, expect, it } from 'vitest';
import { levels } from '../levels/index.ts';
import { inDisc } from '../src/rules/light.ts';
import type { Level } from '../src/rules/types.ts';
import { GRACE_TICKS, STEP_HZ, createSim, step } from '../src/sim/sim.ts';
import { TICK_S, solve } from '../src/solver/solve.ts';
import type { Node } from '../src/solver/solve.ts';

// The solver often walks slower than full speed, which a keyboard cannot do. These tests follow
// its route with keys that are only up or down, changing them at most every `every` seconds.
function tapAlong(level: Level, route: Node[], every: number): { won: boolean; shatters: number; worstCrack: number } {
  const s = createSim(level);
  // The route only clips the rims of kilns and of the goal. A player walks to the middle.
  const path: Node[] = [];
  const pause = (n: Node): void => { for (let i = 0; i < 4; i++) path.push(n); };
  route.forEach((n, i) => {
    const from = route[i - 1];
    const kiln = from && from.mask !== n.mask && level.kilns.find(k => inDisc(k, n.x, n.y));
    if (kiln) {
      pause({ ...from, x: kiln.x, y: kiln.y });
      pause({ ...n, x: kiln.x, y: kiln.y });
      pause(n);
    }
    path.push(n);
  });
  path.push({ ...route[route.length - 1], x: level.goal.x, y: level.goal.y });

  const hold = Math.round(every * STEP_HZ), ticks = TICK_S * STEP_HZ;
  let mx = 0, my = 0, sun = 0, worstCrack = 0;
  const key = (error: number, slack: number): number => Math.abs(error) < slack ? 0 : Math.sign(error);
  for (let tick = 0; tick < path.length * ticks + STEP_HZ && s.phase !== 'won'; tick++) {
    if (tick % hold === 0) {
      const at = path[Math.min(path.length - 1, Math.round((tick + hold) / ticks))];
      mx = key(at.x - s.x, 0.06);
      my = key(at.y - s.y, 0.06);
      sun = key(at.t - s.t, 0.004);
    }
    const next = path[Math.min(path.length - 1, Math.floor(tick / ticks))];
    step(level, s, { mx, my, sun, action: next.mask !== s.mask && tick % hold === 0 });
    worstCrack = Math.max(worstCrack, s.crack);
  }
  return { won: s.phase === 'won', shatters: s.shatters, worstCrack };
}

describe.each(levels.map(l => [l.id, l] as const))('%s', (_, level) => {
  it('can be won with full-speed keys alone', () => {
    const { path } = solve(level).solution!;
    const result = tapAlong(level, path, 0.05);
    expect(result).toMatchObject({ won: true, shatters: 0 });
    expect(result.worstCrack).toBeLessThan(GRACE_TICKS / 2);
  });
});
