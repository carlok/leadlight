import { describe, expect, it } from 'vitest';
import { levelById } from '../levels/index.ts';
import { lightAt, supports } from '../src/rules/light.ts';
import { sun } from '../src/rules/sun.ts';

const vectors: [string, number, number, number, number][] = [
  ['01-lauds', 4.29, 1.21, 0.58, 0], ['01-lauds', 7.21, 1.45, 0.87, 4],
  ['02-terce', 14.9, 6.79, 0.38, 0], ['02-terce', 13.58, 3.82, 0.05, 4], ['02-terce', 5.85, 3.02, 0.3, 1],
  ['03-sext', 8.41, 5.62, 0.09, 0], ['03-sext', 12.85, 4.2, 0.09, 6], ['03-sext', 8.24, 3.01, 0.25, 2],
  ['04-vespers', 15.13, 4.05, 0.51, 0], ['04-vespers', 9.25, 3.23, 0.83, 2], ['04-vespers', 9.3, 1.88, 0.8, 6],
  ['04-vespers', 5.3, 2.97, 0.26, 5], ['04-vespers', 5.69, 2.66, 0.61, 1],
];

describe('lightAt', () => {
  it.each(vectors)('%s at (%d, %d), t=%d is %d', (id, x, y, t, mask) => {
    expect(lightAt(levelById(id)!, x, y, t)).toBe(mask);
  });

  it('is white on a candle whatever the sun does', () => {
    const level = levelById('01-lauds')!;
    for (let t = 0; t <= 1; t += 0.1) expect(lightAt(level, 13.5, 4.5, t)).toBe(7);
  });
});

describe('supports', () => {
  it('needs exactly the same colour, or white', () => {
    for (let light = 0; light < 8; light++) {
      for (let player = 1; player < 7; player++) {
        expect(supports(light, player)).toBe(light === player || light === 7);
      }
    }
  });
});

describe('sun', () => {
  it('rises to 60 degrees at noon and is at 20 at both ends', () => {
    const deg = (r: number): number => r * 180 / Math.PI;
    expect(deg(sun(0).el)).toBeCloseTo(20);
    expect(deg(sun(0.5).el)).toBeCloseTo(60);
    expect(deg(sun(1).el)).toBeCloseTo(20);
    expect(deg(sun(0).az)).toBeCloseTo(-50);
    expect(deg(sun(1).az)).toBeCloseTo(50);
  });
});
