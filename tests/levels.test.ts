import { describe, expect, it } from 'vitest';
import { levels } from '../levels/index.ts';
import { inDisc, lightAt } from '../src/rules/light.ts';
import { MARGIN, ROOM_D, ROOM_W, WALL_H } from '../src/rules/world.ts';

const colour = (m: number): boolean => Number.isInteger(m) && m >= 1 && m <= 6;
const inside = (p: { x: number; y: number }): boolean =>
  p.x >= MARGIN && p.x <= ROOM_W - MARGIN && p.y >= MARGIN && p.y <= ROOM_D - MARGIN;

it('level ids are unique', () => {
  expect(new Set(levels.map(l => l.id)).size).toBe(levels.length);
});

describe.each(levels.map(l => [l.id, l] as const))('%s', (_, level) => {
  it('has the expected shape', () => {
    expect(level.sun0).toBeGreaterThanOrEqual(0);
    expect(level.sun0).toBeLessThanOrEqual(1);
    for (const p of [level.start, level.goal, ...level.candles, ...level.kilns]) expect(inside(p)).toBe(true);
    for (const p of [level.start, level.goal, ...level.kilns]) expect(colour(p.mask)).toBe(true);
    for (const panel of level.panels) {
      expect(['opaque', 'clear']).toContain(panel.outside);
      expect(panel.outside === 'opaque').toBe(panel.y === 0);
      for (const { poly, mask } of panel.regions) {
        expect(colour(mask)).toBe(true);
        expect(poly.length).toBeGreaterThanOrEqual(3);
        for (const point of poly) {
          expect(point).toHaveLength(2);
          expect(point[0]).toBeGreaterThanOrEqual(0);
          expect(point[0]).toBeLessThanOrEqual(ROOM_W);
          expect(point[1]).toBeGreaterThanOrEqual(0);
          expect(point[1]).toBeLessThanOrEqual(WALL_H);
        }
      }
    }
  });

  it('starts on a candle and keeps the start, goal and kilns lit', () => {
    expect(level.candles.some(c => inDisc(c, level.start.x, level.start.y))).toBe(true);
    for (const p of [level.start, level.goal, ...level.kilns]) expect(lightAt(level, p.x, p.y, 0)).toBe(7);
  });
});
