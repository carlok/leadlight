import type { Page } from '@playwright/test';
import { levels } from '../../levels/index.ts';
import { computeLayout } from '../../src/ui/layout.ts';
import { screenY } from '../../src/rules/world.ts';
import { expect, state, test } from './helpers.ts';

test('keyboard walks and turns the sun at the same time', async ({ page }) => {
  await page.goto('?level=01-lauds&debug=1');
  const a = await state(page);
  await page.keyboard.down('KeyA');
  await page.keyboard.down('KeyE');
  await page.waitForFunction(x => window.leadlight.state.x < x - 0.3, a.x);
  await page.keyboard.up('KeyA');
  await page.keyboard.up('KeyE');
  expect((await state(page)).t).toBeGreaterThan(a.t);
  await page.keyboard.press('KeyR');
  await page.waitForFunction(x => window.leadlight.state.x === x, a.x);
  expect((await state(page)).t).toBe(a.t);
});

test('the wrong light shatters the figure and it comes back', async ({ page }) => {
  await page.goto('?level=01-lauds&debug=1');
  await page.keyboard.down('KeyS');
  await page.waitForFunction(() => window.leadlight.state.phase === 'shattered');
  await page.keyboard.up('KeyS');
  await page.waitForFunction(() => window.leadlight.state.phase === 'alive');
  expect(await state(page)).toMatchObject({ x: 13.5, y: 4.5, shatters: 1 });
});

test('space re-fires at a kiln', async ({ page }) => {
  await page.goto('?level=02-terce&debug=1');
  await page.evaluate(() => Object.assign(window.leadlight.state, { x: 8, y: 5 }));
  await page.keyboard.press('Space');
  await page.waitForFunction(() => window.leadlight.state.mask === 1);
});

test('the mouse drags the sun along its arc', async ({ page }) => {
  await page.goto('?level=01-lauds&debug=1');
  const { stage } = computeLayout(640, 366);
  await page.mouse.move(stage.left + (0.6 + 14.8 * 0.25) * stage.unit, stage.top + 0.32 * stage.unit);
  await page.mouse.down();
  await page.mouse.move(stage.left + 8 * stage.unit, stage.top + 0.2 * stage.unit, { steps: 4 });
  await page.waitForFunction(() => window.leadlight.state.t > 0.3);
  await page.mouse.up();
  const { t } = await state(page);
  await page.waitForTimeout(300);
  expect((await state(page)).t).toBeCloseTo(t, 1);
});

for (const [name, viewport] of [['portrait', { width: 390, height: 844 }], ['landscape', { width: 844, height: 390 }]] as const) {
  test.describe(name, () => {
    test.use({ viewport, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });

    const touches = async (page: Page): Promise<(type: string, points: [number, number, number][]) => Promise<void>> => {
      const cdp = await page.context().newCDPSession(page);
      return async (type, points) => {
        await cdp.send('Input.dispatchTouchEvent', {
          type: type as 'touchStart', touchPoints: points.map(([id, x, y]) => ({ id, x, y })),
        });
      };
    };

    test('two thumbs walk and turn the sun together', async ({ page }) => {
      await page.goto('?level=01-lauds&debug=1');
      const send = await touches(page);
      const { width: w, height: h } = viewport;
      const a = await state(page);
      await send('touchStart', [[1, w * 0.25, h * 0.75]]);
      await send('touchStart', [[1, w * 0.25, h * 0.75], [2, w * 0.7, h * 0.75]]);
      await send('touchMove', [[1, w * 0.25 - 60, h * 0.75], [2, w * 0.7 + 60, h * 0.75]]);
      await page.waitForFunction(([x, t]) => window.leadlight.state.x < x - 0.3 && window.leadlight.state.t > t + 0.01, [a.x, a.t]);
      await page.screenshot({ path: `shots/m2-touch-${name}.png` });
      await send('touchEnd', []);
      await page.waitForTimeout(300);
      const b = await state(page);
      await page.waitForTimeout(300);
      expect((await state(page)).t).toBe(b.t);
    });

    test('tapping the kiln re-fires', async ({ page }) => {
      await page.goto('?level=02-terce&debug=1');
      await page.evaluate(() => Object.assign(window.leadlight.state, { x: 8, y: 5 }));
      const { stage } = computeLayout(viewport.width, viewport.height);
      await page.touchscreen.tap(stage.left + 8.1 * stage.unit, stage.top + screenY(5) * stage.unit);
      await page.waitForFunction(() => window.leadlight.state.mask === 1);
    });
  });
}

for (const level of levels) {
  test(`picture matches rule: ${level.id}`, async ({ page }) => {
    await page.goto(`?level=${level.id}&debug=1`);
    const result = await page.evaluate(() => {
      const game = window.leadlight;
      let checked = 0, edge = 0;
      const wrong: string[] = [];
      for (let n = 0; n < 12; n++) {
        const t = n < 2 ? n : Math.random();
        const image = game.floorMasks(t);
        const unit = image.width / 16;
        for (let i = 0; i < 250; i++) {
          const px = Math.floor(Math.random() * image.width);
          const py = Math.ceil(4.2 * unit) + Math.floor(Math.random() * (image.height - Math.ceil(4.2 * unit)));
          const at = (dx: number, dy: number): number =>
            game.lightAt((px + 0.5 + dx) / unit, ((py + 0.5 + dy) / unit - 4.2) / 0.55, t);
          const want = at(0, 0);
          // Skip points within a pixel of an edge.
          if ([at(-1, 0), at(1, 0), at(0, -1), at(0, 1)].some(m => m !== want)) { edge++; continue; }
          checked++;
          const got = image.masks[py * image.width + px];
          if (got !== want) wrong.push(`(${px},${py}) t=${t}: ${got}, lightAt ${want}`);
        }
      }
      return { checked, edge, wrong: wrong.slice(0, 5) };
    });
    console.log(`${level.id}: ${result.checked} points agree, ${result.edge} on an edge skipped`);
    expect(result.wrong).toEqual([]);
    expect(result.checked).toBeGreaterThan(2500);
  });

  test(`replay wins in the browser: ${level.id}`, async ({ page }) => {
    await page.goto(`?replay=${level.id}&debug=1`);
    await page.evaluate(() => { window.leadlight.pause(); window.leadlight.advance(60); });
    expect(await state(page)).toMatchObject({ phase: 'won', shatters: 0 });
    await page.screenshot({ path: `shots/m2-won-${level.id}.png` });
  });

  test.describe('large', () => {
    test.use({ viewport: { width: 1280, height: 732 } });
    test(`shots: ${level.id}`, async ({ page }) => {
      for (const [name, query] of [['start', ''], ['t20', '&t=0.2'], ['t50', '&t=0.5'], ['t80', '&t=0.8']]) {
        await page.goto(`?level=${level.id}${query}`);
        await page.waitForTimeout(300);
        await page.screenshot({ path: `shots/m2-${level.id}-${name}.png` });
      }
    });
  });
}

test('shots: danger, shattering and debug', async ({ page }) => {
  await page.goto('?level=03-sext&debug=1');
  await page.evaluate(() => window.leadlight.pause());
  await page.screenshot({ path: 'shots/m2-debug.png' });
  await page.evaluate(() => {
    Object.assign(window.leadlight.state, { x: 10, y: 5 });
    window.leadlight.advance(0.25);
  });
  expect((await state(page)).crack).toBe(30);
  await page.screenshot({ path: 'shots/m2-cracks.png' });
  await page.evaluate(() => window.leadlight.advance(0.3));
  expect((await state(page)).phase).toBe('shattered');
  await page.screenshot({ path: 'shots/m2-shatter.png' });
});
