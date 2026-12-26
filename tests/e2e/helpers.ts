import { expect, test as base } from '@playwright/test';
import type { Page } from '@playwright/test';
import type { MaskImage } from '../../src/render/renderer.ts';
import type { Level } from '../../src/rules/types.ts';
import type { SimState } from '../../src/sim/sim.ts';

export interface Hook {
  state: SimState;
  level: Level;
  pause(): void;
  advance(seconds: number): void;
  floorMasks(t: number): MaskImage;
  lightAt(x: number, y: number, t: number): number;
}
declare global { interface Window { leadlight: Hook } }

/** Every test also fails on console errors and on requests to anywhere else. */
export const test = base.extend<{ page: Page }>({
  page: async ({ page }, use) => {
    const problems: string[] = [];
    page.on('pageerror', e => problems.push(String(e)));
    page.on('console', m => { if (m.type() === 'error') problems.push(m.text()); });
    page.on('request', r => { if (!/^(http:\/\/localhost:4173\/|data:|blob:)/.test(r.url())) problems.push(`request to ${r.url()}`); });
    await use(page);
    expect(problems).toEqual([]);
  },
});
export { expect };

export const state = (page: Page): Promise<SimState> => page.evaluate(() => ({ ...window.leadlight.state }));
