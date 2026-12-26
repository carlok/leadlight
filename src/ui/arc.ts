import type { Layout } from './layout.ts';

// The sun's arc above the windows, in stage units. Shallow, to clear the window tips.
const LEFT = 0.6, SPAN = 14.8, TOP = 0.17, SAG = 0.5;
export const arcPoint = (t: number): { x: number; y: number } =>
  ({ x: LEFT + SPAN * t, y: TOP + SAG * (1 - Math.sin(Math.PI * t)) });
export const arcT = (x: number): number => Math.min(1, Math.max(0, (x - LEFT) / SPAN));

const NS = 'http://www.w3.org/2000/svg';
const el = <K extends keyof SVGElementTagNameMap>(name: K, attrs: Record<string, string | number>): SVGElementTagNameMap[K] => {
  const e = document.createElementNS(NS, name);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  return e;
};

/** Draws an arc with the sun on it, in its own small coordinate system. */
class ArcView {
  readonly svg: SVGSVGElement;
  private readonly sun: SVGCircleElement;
  private readonly target: SVGCircleElement;
  private readonly at: (t: number) => { x: number; y: number };

  constructor(w: number, h: number, at: (t: number) => { x: number; y: number }, r: number) {
    this.at = at;
    this.svg = el('svg', { class: 'arc', viewBox: `0 0 ${w} ${h}` });
    const d = Array.from({ length: 49 }, (_, i) => at(i / 48)).map((p, i) => `${i ? 'L' : 'M'}${p.x} ${p.y}`).join('');
    this.target = el('circle', { class: 'target', r: r * 1.5, 'stroke-width': r * 0.25 });
    this.sun = el('circle', { class: 'sun', r, 'stroke-width': r * 0.3 });
    this.svg.append(el('path', { d, 'stroke-width': r * 0.4, 'stroke-linecap': 'round' }), this.target, this.sun);
  }

  update(t: number, target: number | null): void {
    const p = this.at(t), q = this.at(target ?? t);
    this.sun.setAttribute('cx', String(p.x));
    this.sun.setAttribute('cy', String(p.y));
    this.target.setAttribute('cx', String(q.x));
    this.target.setAttribute('cy', String(q.y));
    this.target.style.display = target === null ? 'none' : '';
  }
}

/** The arc over the stage and, in portrait, a larger one under the right thumb. */
export class SunArc {
  private readonly main = new ArcView(16, 9.15, arcPoint, 0.15);
  private readonly dial = new ArcView(100, 60, t => ({ x: 10 + 80 * t, y: 50 - 38 * Math.sin(Math.PI * t) }), 5);

  constructor(root: HTMLElement) {
    root.append(this.main.svg, this.dial.svg);
  }

  layout({ stage, portrait, width, height }: Layout): void {
    Object.assign(this.main.svg.style, {
      left: `${stage.left}px`, top: `${stage.top}px`, width: `${stage.width}px`, height: `${stage.height}px`,
    });
    const free = height - stage.top - stage.height;
    const w = Math.min(width * 0.46, 260);
    Object.assign(this.dial.svg.style, {
      display: portrait ? '' : 'none', width: `${w}px`, height: `${w * 0.6}px`,
      left: `${width * 0.75 - w / 2}px`, top: `${stage.top + stage.height + (free - w * 0.6) / 2}px`,
    });
  }

  update(t: number, target: number | null): void {
    this.main.update(t, target);
    this.dial.update(t, target);
  }
}

/** The floating stick. In portrait it rests visibly in the left half. */
export class StickView {
  static readonly RADIUS = 48;
  private readonly svg = el('svg', { class: 'stick', viewBox: '-70 -70 140 140', width: 140, height: 140 });
  private readonly knob = el('circle', { class: 'knob', r: 20 });
  private home: { x: number; y: number } | null = null;

  constructor(root: HTMLElement) {
    this.svg.append(el('circle', { r: StickView.RADIUS, 'stroke-width': 2 }), this.knob);
    root.append(this.svg);
  }

  layout({ stage, portrait, width, height }: Layout): void {
    this.home = portrait ? { x: width * 0.25, y: (stage.top + stage.height + height) / 2 } : null;
  }

  update(stick: { ox: number; oy: number; mx: number; my: number } | null): void {
    const at = stick ? { x: stick.ox, y: stick.oy } : this.home;
    this.svg.style.display = at ? '' : 'none';
    if (!at) return;
    this.svg.classList.toggle('idle', !stick);
    this.svg.style.left = `${at.x - 70}px`;
    this.svg.style.top = `${at.y - 70}px`;
    this.knob.setAttribute('cx', String((stick?.mx ?? 0) * StickView.RADIUS));
    this.knob.setAttribute('cy', String((stick?.my ?? 0) * StickView.RADIUS));
  }
}
