/** Three bits of light: red 4, green 2, blue 1. Yellow 6, cyan 3, magenta 5, white 7, dark 0. */
export type Mask = number;

/** Corners as [u, z]: along the wall, and height. */
export type Poly = readonly (readonly [number, number])[];

export interface Region {
  readonly poly: Poly;
  readonly mask: Mask;
}

/** A vertical sheet parallel to the north wall. */
export interface Panel {
  readonly y: number;
  readonly outside: 'opaque' | 'clear';
  readonly regions: readonly Region[];
}

export interface Disc {
  readonly x: number;
  readonly y: number;
  readonly r: number;
}

export interface ColourDisc extends Disc {
  readonly mask: Mask;
}

export interface Level {
  readonly id: string;
  readonly sun0: number;
  readonly start: { readonly x: number; readonly y: number; readonly mask: Mask };
  readonly goal: ColourDisc;
  readonly candles: readonly Disc[];
  readonly kilns: readonly ColourDisc[];
  readonly panels: readonly Panel[];
}
