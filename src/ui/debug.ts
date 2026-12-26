import { lightAt } from '../rules/light.ts';
import { ROOM_D, ROOM_W, screenY } from '../rules/world.ts';
import type { View } from '../render/renderer.ts';
import type { Layout } from './layout.ts';

const CELL = 0.1;

/** ?debug=1: outlines the regions lightAt reports, computed on the CPU, and shows frame time. */
export class DebugOverlay {
  private readonly canvas = document.createElement('canvas');
  private readonly stats = document.createElement('pre');
  private readonly frames: number[] = [];

  constructor(root: HTMLElement) {
    this.stats.className = 'stats';
    root.append(this.canvas, this.stats);
  }

  layout({ stage }: Layout): void {
    const dpr = devicePixelRatio || 1;
    this.canvas.width = Math.round(stage.width * dpr);
    this.canvas.height = Math.round(stage.height * dpr);
    Object.assign(this.canvas.style, {
      left: `${stage.left}px`, top: `${stage.top}px`, width: `${stage.width}px`, height: `${stage.height}px`,
    });
  }

  update(view: View, frameMs: number, cpuMs: number): void {
    const { level, state, t } = view;
    const g = this.canvas.getContext('2d')!;
    const k = this.canvas.width / 16;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, this.canvas.width, this.canvas.height);
    g.setTransform(k, 0, 0, k, 0, 0);

    const nx = Math.round(ROOM_W / CELL), ny = Math.round(ROOM_D / CELL);
    const mask = new Uint8Array(nx * ny);
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) mask[j * nx + i] = lightAt(level, (i + 0.5) * CELL, (j + 0.5) * CELL, t);
    }
    g.beginPath();
    g.font = '0.22px monospace';
    g.fillStyle = '#fff';
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        const m = mask[j * nx + i], x = i * CELL, y = j * CELL;
        if (i && mask[j * nx + i - 1] !== m) { g.moveTo(x, screenY(y)); g.lineTo(x, screenY(y + CELL)); }
        if (j && mask[(j - 1) * nx + i] !== m) { g.moveTo(x, screenY(y)); g.lineTo(x + CELL, screenY(y)); }
        if (m && i % 10 === 5 && j % 10 === 5) g.fillText(String(m), x, screenY(y));
      }
    }
    for (const [width, colour] of [[4, '#000'], [1.5, '#fff']] as const) {
      g.lineWidth = width / k;
      g.strokeStyle = colour;
      g.stroke();
    }

    this.frames.push(frameMs);
    if (this.frames.length > 120) this.frames.shift();
    const sorted = [...this.frames].sort((a, b) => a - b);
    const mean = sorted.reduce((a, b) => a + b, 0) / sorted.length;
    this.stats.textContent = [
      `frame ${mean.toFixed(1)} ms (${(1000 / mean).toFixed(0)} fps)  p95 ${sorted[Math.floor(sorted.length * 0.95)].toFixed(1)}  cpu ${cpuMs.toFixed(1)}`,
      `${level.id}  t ${t.toFixed(3)}  x ${state.x.toFixed(2)} y ${state.y.toFixed(2)}`,
      `colour ${state.mask}  light ${state.light}  crack ${state.crack}  ${state.phase}  shatters ${state.shatters}`,
    ].join('\n');
  }
}
