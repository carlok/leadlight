import { inDisc, lightAt, supports } from '../rules/light.ts';
import type { Level, Mask } from '../rules/types.ts';
import { MARGIN, ROOM_D, ROOM_W, SUN_RATE, WALK_SPEED } from '../rules/world.ts';

export const STEP_HZ = 120;
export const DT = 1 / STEP_HZ;
const ticks = (ms: number): number => Math.round(ms * STEP_HZ / 1000);

/** How long the figure survives in the wrong light. */
export const GRACE_TICKS = ticks(350);
/** Cracks close this many times faster than they open. */
export const HEAL_RATE = 2;
/** Shatter to standing again. */
export const REFORM_TICKS = ticks(550);

export interface Input {
  /** Walking direction and strength. Longer than 1 is normalised. */
  readonly mx: number;
  readonly my: number;
  /** -1 towards dawn, 1 towards dusk, or anything between. */
  readonly sun: number;
  /** True on the one tick where the action key goes down. */
  readonly action: boolean;
}

export const IDLE: Input = { mx: 0, my: 0, sun: 0, action: false };

export interface SimState {
  tick: number;
  phase: 'alive' | 'shattered' | 'won';
  /** Tick at which the current phase began. */
  phaseTick: number;
  x: number;
  y: number;
  mask: Mask;
  t: number;
  /** Light under the foot point after the last tick. */
  light: Mask;
  /** 0 whole, GRACE_TICKS shatters. */
  crack: number;
  shatters: number;
  /** Where the figure reassembles: the last candle it touched, in the colour it had there. */
  rest: { x: number; y: number; mask: Mask };
}

export function createSim(level: Level, t = level.sun0): SimState {
  const { x, y, mask } = level.start;
  return {
    tick: 0, phase: 'alive', phaseTick: 0, x, y, mask, t,
    light: lightAt(level, x, y, t), crack: 0, shatters: 0, rest: { x, y, mask },
  };
}

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

/** Advance one fixed tick of 1/120 s, in place. */
export function step(level: Level, s: SimState, input: Input): void {
  s.tick++;
  if (s.phase === 'won') return;

  if (s.phase === 'shattered') {
    if (s.tick - s.phaseTick < REFORM_TICKS) return;
    s.phase = 'alive';
    s.phaseTick = s.tick;
    s.x = s.rest.x;
    s.y = s.rest.y;
    s.mask = s.rest.mask;
    s.crack = 0;
  }

  if (input.action) {
    const kiln = level.kilns.find(k => inDisc(k, s.x, s.y));
    if (kiln) s.mask = kiln.mask;
  }

  const k = WALK_SPEED * DT / Math.max(1, Math.hypot(input.mx, input.my));
  s.x = clamp(s.x + input.mx * k, MARGIN, ROOM_W - MARGIN);
  s.y = clamp(s.y + input.my * k, MARGIN, ROOM_D - MARGIN);
  s.t = clamp(s.t + clamp(input.sun, -1, 1) * SUN_RATE * DT, 0, 1);

  const candle = level.candles.find(c => inDisc(c, s.x, s.y));
  if (candle) s.rest = { x: candle.x, y: candle.y, mask: s.mask };

  s.light = lightAt(level, s.x, s.y, s.t);
  if (supports(s.light, s.mask)) {
    s.crack = Math.max(0, s.crack - HEAL_RATE);
  } else if (++s.crack >= GRACE_TICKS) {
    s.phase = 'shattered';
    s.phaseTick = s.tick;
    s.shatters++;
    return;
  }

  if (s.mask === level.goal.mask && inDisc(level.goal, s.x, s.y)) {
    s.phase = 'won';
    s.phaseTick = s.tick;
  }
}
