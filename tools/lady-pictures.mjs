#!/usr/bin/env node
/* The second lady's pictures, made for pack-lady.cjs: her face is painted anew (lady-paint.js), the
 * old features are taken out of the relief, and everything becomes WebP, no larger than it needs.
 *
 *   node tools/lady-pictures.mjs path/to/lady1.glb folder/for/pictures
 *
 * It draws in Chromium, so it runs in the Playwright image with playwright-core installed. */
import { chromium } from 'playwright-core';
import { createRequire } from 'module';
import { readdirSync, readFileSync, writeFileSync, existsSync, mkdirSync } from 'fs';

const require = createRequire(import.meta.url), { openLady, OTHER } = require('./read-lady.cjs'), { faceChange, MARKS, AT_REST } = require('./lady-shape.js');
const [, , from, to] = process.argv, { json, head, bytes } = openLady(from);
const picture = im => `data:${im.mimeType};base64,${bytes(json.bufferViews[im.bufferView]).toString('base64')}`;

/* Her head as it will be: the painter puts everything in its place on it */
const her = head(), place = Float32Array.from(her.place, (v, i) => v + Object.entries(AT_REST).reduce((s, [name, much]) => s + her.shapes[name][i] * much, 0));
for (let i = 0; i < place.length; i += 3) faceChange([...her.place.subarray(i, i + 3)]).forEach((v, k) => { place[i + k] += v; });
const at = MARKS.map(i => [...place.subarray(i * 3, i * 3 + 3)]), marks = at.map((p, i) => p.map((v, k) => (v + (k ? 1 : -1) * at[OTHER[i]][k]) / 2));
const face = { place: [...place], uv: [...her.uv], index: [...her.index], marks };

const home = readdirSync('/ms-playwright').find(d => /^chromium-\d/.test(d));
const executablePath = ['chrome-linux-arm64/chrome', 'chrome-linux/chrome', 'chrome-linux64/chrome'].map(p => `/ms-playwright/${home}/${p}`).find(existsSync);
const browser = await chromium.launch({ executablePath }), page = await browser.newPage();
await page.addScriptTag({ path: new URL('./lady-paint.js', import.meta.url).pathname });
await page.evaluate(f => { window.herFace = f; }, face);
mkdirSync(to, { recursive: true });

/* Runs in the page. Places on the skin are given for a picture 1932 points wide. */
async function draw({ src, name }) {
  const im = new Image(); im.src = src; await im.decode();
  const c = Object.assign(document.createElement('canvas'), { width: im.width, height: im.height }), g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(im, 0, 0);
  const light = (a, i) => a[i] * 0.3 + a[i + 1] * 0.6 + a[i + 2] * 0.1, unit = v => Math.min(1, Math.max(0, v));
  if (name === 'skin_color') {
    const W = c.width, k = W / 1932, H = Math.round(440 * k), d = g.getImageData(0, 0, W, H), a = d.data, was = new Uint8ClampedArray(a), hair = new Float32Array(W * H);
    const brows = (x, y) => x > 655 * k && x < 1275 * k && y > 135 * k;
    for (let y = 0; y < H; y++) for (let x = Math.floor(400 * k); x < 1540 * k; x++) if (!brows(x, y)) hair[y * W + x] = unit((158 - light(a, (y * W + x) * 4)) / 40);
    const blur = (m, r, dx, dy) => m.map((_, q) => {
      const x = q % W, y = Math.floor(q / W); let sum = 0;
      for (let j = -r; j <= r; j++) sum += m[Math.min(H - 1, Math.max(0, y + j * dy)) * W + Math.min(W - 1, Math.max(0, x + j * dx))];
      return sum / (2 * r + 1);
    });
    const r = Math.round(13 * k), skin = [214, 170, 140], row = Math.round(30 * k);
    let soft = hair;
    for (let turn = 0; turn < 2; turn++) soft = blur(blur(soft, r, 1, 0), Math.round(r * 1.5), 0, 1);
    for (let y = Math.round(10 * k); y < H; y++) for (let x = 0; x < W; x++) {
      const q = y * W + x, i = q * 4;
      if (soft[q] < 0.004 && hair[q] < 0.004) continue;
      const t = unit((soft[q] - 0.12) / 0.8), s = t * t * (3 - 2 * t), above = (row * W + Math.min(Math.floor(1480 * k), Math.max(Math.floor(490 * k), x))) * 4, grain = (((x * 7919 + y * 104729) % 97) / 97 - 0.5) * 6;
      for (let e = 0; e < 3; e++) a[i + e] = (hair[q] < 0.05 ? was[i + e] : skin[e] + grain) * (1 - s) + (hair[q] > 0.95 ? was[i + e] : was[above + e]) * s;
    }
    g.putImageData(d, 0, 0);
    window.paintLady(c, window.herFace);
  }
  if (name === 'skin_normal') {                               // the old lids, nose and lips are still pressed into it: lay plain skin over them
    const W = c.width, patch = document.createElement('canvas'), side = Math.round(W * 0.15), q = patch.getContext('2d');
    patch.width = patch.height = side; q.drawImage(im, W * 0.09, W * 0.42, side, side, 0, 0, side, side);
    const cover = Object.assign(document.createElement('canvas'), { width: W, height: W }), k = cover.getContext('2d');
    k.filter = `blur(${W * 0.012}px)`; k.beginPath(); k.ellipse(W / 2, W * 0.34, W * 0.185, W * 0.27, 0, 0, 7); k.fill(); k.filter = 'none';
    k.globalCompositeOperation = 'source-in'; k.fillStyle = k.createPattern(patch, 'repeat'); k.fillRect(0, 0, W, W);
    g.drawImage(cover, 0, 0);
  }
  return c.toDataURL('image/webp', /normal/.test(name) ? 0.90 : /strands/.test(name) ? 0.88 : /skin_color/.test(name) ? 0.86 : 0.80);
}

let sum = 0;
for (const im of json.images) {
  const bytes = Buffer.from((await page.evaluate(draw, { src: picture(im), name: im.name })).split(',')[1], 'base64');
  sum += bytes.length; writeFileSync(`${to}/${im.name}.webp`, bytes);
}
console.log(`${json.images.length} pictures, ${(sum / 1e6).toFixed(2)} MB`);
await browser.close();
