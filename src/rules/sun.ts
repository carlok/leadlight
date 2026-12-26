const rad = (d: number): number => d * Math.PI / 180;

/** Azimuth and elevation in radians for t from 0 (dawn) to 1 (dusk). */
export const sun = (t: number): { az: number; el: number } => ({
  az: rad(-50 + 100 * t),
  el: rad(20 + 40 * Math.sin(Math.PI * t)),
});
