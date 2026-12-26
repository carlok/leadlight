import type { Mask } from '../rules/types.ts';

export type Rgb = readonly [number, number, number];
const hex = (h: string): Rgb => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255) as unknown as Rgb;

export const STONE = hex('#0B0C14');
/** sRGB, indexed by colour mask. */
export const PALETTE: readonly Rgb[] = [
  STONE,
  hex('#1E3FE0'), // 1 blue
  hex('#0FA958'), // 2 green
  hex('#1FB8D1'), // 3 cyan
  hex('#D4142A'), // 4 red
  hex('#A12BD6'), // 5 magenta
  hex('#FFB01F'), // 6 yellow
  hex('#FFEFD0'), // 7 candle
];
export const colourOf = (m: Mask): Rgb => PALETTE[m];
