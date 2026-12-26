import type { Level } from '../rules/types.ts';
import type { SimState } from '../sim/sim.ts';

/** What one frame shows. The simulation state is read, never written. */
export interface View {
  readonly level: Level;
  readonly state: Readonly<SimState>;
  /** Position and sun, interpolated between simulation ticks. */
  readonly x: number;
  readonly y: number;
  readonly t: number;
  /** Seconds since the current phase began. */
  readonly phaseTime: number;
  /** 1 facing right, -1 facing left. */
  readonly facing: 1 | -1;
}

export interface MaskImage { width: number; height: number; /** Top row first. */ masks: Uint8Array }

export interface Renderer {
  resize(cssWidth: number, cssHeight: number, dpr: number): void;
  render(view: View): void;
  /** The floor-light pass alone, for checking the picture against lightAt. */
  floorMasks(level: Level, t: number): MaskImage;
}
