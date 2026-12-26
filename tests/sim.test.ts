import { describe, expect, it } from 'vitest';
import { levelById } from '../levels/index.ts';
import { GRACE_TICKS, IDLE, REFORM_TICKS, STEP_HZ, createSim, step } from '../src/sim/sim.ts';
import type { Input, SimState } from '../src/sim/sim.ts';
import type { Level } from '../src/rules/types.ts';

const lauds = levelById('01-lauds')!, terce = levelById('02-terce')!;
const run = (level: Level, s: SimState, n: number, input: Partial<Input> = {}): SimState => {
  for (let i = 0; i < n; i++) step(level, s, { ...IDLE, ...input });
  return s;
};
/** Stands the figure in the dark, one tick after leaving safety. */
const inTheDark = (): SimState => Object.assign(createSim(lauds), { x: 1, y: 8 });

describe('walking', () => {
  it('covers 3 units per second, diagonals included', () => {
    // Room to walk without shattering does not matter for a 0.25 s stroll.
    const n = STEP_HZ / 4;
    const a = run(lauds, createSim(lauds), n, { mx: -1 });
    expect(13.5 - a.x).toBeCloseTo(0.75);
    const b = run(lauds, createSim(lauds), n, { mx: -1, my: 1 });
    expect(Math.hypot(b.x - 13.5, b.y - 4.5)).toBeCloseTo(0.75);
  });

  it('keeps analogue speeds below full', () => {
    const s = run(lauds, createSim(lauds), STEP_HZ / 4, { mx: -0.5 });
    expect(13.5 - s.x).toBeCloseTo(0.375);
  });

  it('stops at the room margin', () => {
    const s = Object.assign(createSim(lauds), { x: 0.35, y: 0.35 });
    run(lauds, s, 20, { mx: -1, my: -1 });
    expect([s.x, s.y]).toEqual([0.3, 0.3]);
  });
});

describe('the sun', () => {
  it('sweeps fully in 12 seconds and stops at both ends', () => {
    const s = createSim(lauds, 0);
    run(lauds, s, 12 * STEP_HZ - 1, { sun: 1 });
    expect(s.t).toBeLessThan(1);
    run(lauds, s, 5, { sun: 1 });
    expect(s.t).toBe(1);
    run(lauds, s, 13 * STEP_HZ, { sun: -1 });
    expect(s.t).toBe(0);
  });

  it('moves only when turned', () => {
    expect(run(lauds, createSim(lauds), STEP_HZ).t).toBe(lauds.sun0);
  });
});

describe('danger', () => {
  it('shatters after 350 ms, reforms within 600 ms at the last candle, and leaves the sun alone', () => {
    const s = inTheDark();
    s.t = 0.4;
    run(lauds, s, GRACE_TICKS - 1);
    expect(s.phase).toBe('alive');
    run(lauds, s, 1);
    expect(s.phase).toBe('shattered');
    expect(GRACE_TICKS / STEP_HZ).toBeCloseTo(0.35);
    expect(REFORM_TICKS / STEP_HZ).toBeLessThanOrEqual(0.6);
    run(lauds, s, REFORM_TICKS, { sun: 1 });
    expect(s).toMatchObject({ phase: 'alive', x: 13.5, y: 4.5, mask: 4, shatters: 1 });
    expect(s.t).toBeCloseTo(0.4, 2);
  });

  it('heals back in the right light', () => {
    const s = inTheDark();
    run(lauds, s, GRACE_TICKS - 1);
    Object.assign(s, { x: 13.5, y: 4.5 });
    run(lauds, s, GRACE_TICKS);
    expect(s.crack).toBe(0);
  });
});

describe('kilns', () => {
  it('re-fire only inside their radius, and the candle remembers the new colour', () => {
    const s = createSim(terce);
    run(terce, s, 1, { action: true });
    expect(s.mask).toBe(4);
    Object.assign(s, { x: 8, y: 5 });
    run(terce, s, 1, { action: true });
    expect(s.mask).toBe(1);
    expect(s.rest).toEqual({ x: 8, y: 5, mask: 1 });
    Object.assign(s, { x: 1, y: 8.5 });
    run(terce, s, GRACE_TICKS + REFORM_TICKS);
    expect(s).toMatchObject({ phase: 'alive', x: 8, y: 5, mask: 1 });
  });
});

describe('the goal', () => {
  it('needs the right colour', () => {
    const s = Object.assign(createSim(terce), { x: 1.5, y: 3.5 });
    run(terce, s, 10);
    expect(s.phase).toBe('alive');
    s.mask = 1;
    run(terce, s, 1);
    expect(s.phase).toBe('won');
  });
});
