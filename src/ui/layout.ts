import { STAGE_H, STAGE_W } from '../rules/world.ts';

export interface Layout {
  width: number;
  height: number;
  portrait: boolean;
  /** The stage in CSS pixels. unit is pixels per stage unit. */
  stage: { left: number; top: number; width: number; height: number; unit: number };
}

export function computeLayout(width: number, height: number): Layout {
  const portrait = height > width * 1.1;
  const unit = Math.min(width / STAGE_W, height / STAGE_H);
  const w = unit * STAGE_W, h = unit * STAGE_H;
  const top = portrait ? Math.min(48, height - h) : (height - h) / 2;
  return { width, height, portrait, stage: { left: (width - w) / 2, top, width: w, height: h, unit } };
}
