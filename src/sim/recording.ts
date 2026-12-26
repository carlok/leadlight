import type { Level } from '../rules/types.ts';
import { createSim, step } from './sim.ts';
import type { Input, SimState } from './sim.ts';

/** [ticks, mx, my, sun, action]. Action fires on the first tick of the segment. */
export type Segment = [ticks: number, mx: number, my: number, sun: number, action: 0 | 1];

export interface Recording {
  level: string;
  hz: 120;
  segments: Segment[];
}

export class Recorder {
  readonly recording: Recording;
  constructor(level: string) {
    this.recording = { level, hz: 120, segments: [] };
  }
  push(input: Input, ticks = 1): void {
    const last = this.recording.segments.at(-1);
    if (last && !input.action && last[1] === input.mx && last[2] === input.my && last[3] === input.sun) {
      last[0] += ticks;
    } else {
      this.recording.segments.push([ticks, input.mx, input.my, input.sun, input.action ? 1 : 0]);
    }
  }
}

/** Yields one input per tick. */
export function* inputs(rec: Recording): Generator<Input, void> {
  for (const [ticks, mx, my, sun, action] of rec.segments) {
    for (let i = 0; i < ticks; i++) yield { mx, my, sun, action: action === 1 && i === 0 };
  }
}

/** Runs a recording to its end, or to the win, through the real simulation. */
export function play(level: Level, rec: Recording, t?: number): SimState {
  const s = createSim(level, t);
  for (const input of inputs(rec)) {
    step(level, s, input);
    if (s.phase === 'won') return s;
  }
  return s;
}
