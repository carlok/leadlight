#!/usr/bin/env node
/* The second lady's pictures, made small for pack-lady.cjs: the hairline painted on her skin is
 * softened, her brows are a little lighter, and everything becomes WebP.
 *
 *   node tools/lady-pictures.mjs path/to/lady1.glb folder/for/pictures
 *
 * It draws in Chromium, so it runs in the Playwright image with playwright-core installed. */
import { chromium } from 'playwright-core';
import { readdirSync, readFileSync, writeFileSync, existsSync, mkdirSync } from 'fs';

const [, , from, to] = process.argv, file = readFileSync(from), n = file.readUInt32LE(12), json = JSON.parse(file.subarray(20, 20 + n));
const picture = im => { const v = json.bufferViews[im.bufferView], at = 28 + n + (v.byteOffset || 0); return `data:${im.mimeType};base64,${file.subarray(at, at + v.byteLength).toString('base64')}`; };
const home = readdirSync('/ms-playwright').find(d => /^chromium-\d/.test(d));
const executablePath = ['chrome-linux-arm64/chrome', 'chrome-linux/chrome', 'chrome-linux64/chrome'].map(p => `/ms-playwright/${home}/${p}`).find(existsSync);
const browser = await chromium.launch({ executablePath }), page = await browser.newPage();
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
    const box = [690, 225, 555, 115].map(v => Math.round(v * k)), e = g.getImageData(...box);
    for (let i = 0; i < e.data.length; i += 4) { const w = unit((150 - light(e.data, i)) / 50) * 0.16; for (let q = 0; q < 3; q++) e.data[i + q] += ([196, 146, 116][q] - e.data[i + q]) * w; }
    g.putImageData(e, box[0], box[1]);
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
