import { screenY } from '../rules/world.ts';
import { GRACE_TICKS, REFORM_TICKS, STEP_HZ } from '../sim/sim.ts';
import type { FlatBatch } from './flat.ts';
import { PALETTE } from './palette.ts';
import type { Rgb } from './palette.ts';
import type { View } from './renderer.ts';

export interface FigureArt {
  draw(batch: FlatBatch, view: View): void;
}

type Pt = readonly [number, number];
interface Facet { pts: readonly Pt[]; shade: number }

// Side view facing right. Foot point at the origin, up is negative, 1.15 stage units tall.
const FACETS: readonly Facet[] = [
  { pts: [[-0.3, 0], [-0.2, -0.45], [-0.04, -0.4], [-0.06, 0]], shade: 0.65 },
  { pts: [[-0.06, 0], [-0.04, -0.4], [0.14, -0.42], [0.28, 0]], shade: 0.95 },
  { pts: [[-0.2, -0.45], [-0.14, -0.78], [0.0, -0.76], [-0.04, -0.4]], shade: 0.8 },
  { pts: [[-0.04, -0.4], [0.0, -0.76], [0.13, -0.74], [0.14, -0.42]], shade: 1.1 },
  { pts: [[-0.16, -0.82], [-0.1, -1.1], [0.04, -1.15], [0.02, -0.8]], shade: 0.75 },
  { pts: [[0.02, -0.8], [0.04, -1.15], [0.18, -1.0], [0.16, -0.82]], shade: 1.25 },
];
const CRACKS: readonly (readonly Pt[])[] = [
  [[0.02, -0.6], [-0.08, -0.72], [-0.04, -0.9], [-0.1, -1.05]],
  [[0.02, -0.6], [0.1, -0.5], [0.03, -0.32], [0.15, -0.12]],
  [[0.02, -0.6], [-0.1, -0.48], [-0.12, -0.25], [-0.22, -0.08]],
  [[0.02, -0.6], [0.09, -0.75], [0.08, -0.95], [0.14, -1.02]],
];
const BLACK: Rgb = [0.02, 0.02, 0.03];

/** Stands in for the sprite until milestone 4. */
export const placeholderFigure: FigureArt = {
  draw(batch, view) {
    const { state, facing } = view;
    const tint = PALETTE[state.mask];

    // Shattered: shards fly apart, then gather at the resting place.
    let x = view.x, y = view.y, burst = 0;
    if (state.phase === 'shattered') {
      const k = Math.min(1, view.phaseTime * STEP_HZ / REFORM_TICKS);
      const move = k * k * (3 - 2 * k);
      x += (state.rest.x - x) * move;
      y += (state.rest.y - y) * move;
      burst = Math.sin(Math.PI * k) * 0.8;
    }
    const footY = screenY(y);
    if (burst === 0) batch.ellipse(x, footY, 0.1, 0.055, BLACK);

    const placed = FACETS.map(({ pts, shade }, i) => {
      const a = i * 2.4 + 0.5;
      const ox = Math.cos(a) * burst, oy = Math.sin(a) * burst * 0.6;
      return { shade, pts: pts.map(([px, py]): Pt => [x + px * facing + ox, footY + py + oy]) };
    });
    for (const f of placed) batch.outline(f.pts, 0.09, BLACK);
    for (const f of placed) {
      batch.poly(f.pts, tint.map(c => Math.min(1, c * f.shade + 0.18)) as unknown as Rgb);
      batch.outline(f.pts, 0.025, BLACK);
    }

    if (state.phase === 'alive' && state.crack > 0) {
      const reach = state.crack / GRACE_TICKS * 3;
      for (const crack of CRACKS) {
        for (let i = 0; i < 3 && i < reach; i++) {
          const k = Math.min(1, reach - i);
          const [ax, ay] = crack[i], [bx, by] = crack[i + 1];
          batch.line([x + ax * facing, footY + ay],
            [x + (ax + (bx - ax) * k) * facing, footY + ay + (by - ay) * k], 0.035, [1, 1, 1]);
        }
      }
    }
  },
};
