import type { Level } from '../rules/types.ts';
import { STAGE_H, SUN_RATE, screenY } from '../rules/world.ts';
import { DT } from '../sim/sim.ts';
import type { Input } from '../sim/sim.ts';
import { StickView, arcPoint, arcT } from './arc.ts';
import type { Layout } from './layout.ts';

const KEYS: Record<string, 'left' | 'right' | 'up' | 'down' | 'dawn' | 'dusk'> = {
  KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
  KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down',
  KeyQ: 'dawn', KeyE: 'dusk',
};
const DEAD_ZONE = 0.12;
const TAP_MS = 350;
const TAP_PX = 12;

interface Pointer {
  role: 'stick' | 'arc' | 'pad' | 'none';
  x0: number;
  y0: number;
  time: number;
  moved: boolean;
  kiln: boolean;
}

/** Turns keys, mouse and touches into one Input per simulation tick. */
export class Controls {
  touch = matchMedia('(pointer: coarse)').matches;
  /** Where the finger wants the sun to be, while it is held. */
  target: number | null = null;
  stick: { ox: number; oy: number; mx: number; my: number } | null = null;

  private readonly held = new Set<string>();
  private readonly pointers = new Map<number, Pointer>();
  private action = false;
  private t = 0;
  private padStart = 0;
  private readonly context: () => { layout: Layout; level: Level };

  constructor(root: HTMLElement, context: () => { layout: Layout; level: Level }, onRestart: () => void) {
    this.context = context;
    addEventListener('keydown', e => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.code in KEYS) {
        this.held.add(e.code);
      } else if (e.code === 'Space') {
        if (!e.repeat) this.action = true;
      } else if (e.code === 'KeyR') {
        if (!e.repeat) onRestart();
        return;
      } else {
        return;
      }
      this.touch = false;
      e.preventDefault();
    });
    addEventListener('keyup', e => this.held.delete(e.code));
    const release = (): void => {
      this.held.clear();
      this.pointers.clear();
      this.stick = this.target = null;
    };
    addEventListener('blur', release);
    document.addEventListener('visibilitychange', release);

    root.addEventListener('pointerdown', e => this.down(e));
    addEventListener('pointermove', e => this.move(e));
    addEventListener('pointerup', e => this.up(e, true));
    addEventListener('pointercancel', e => this.up(e, false));
    root.addEventListener('contextmenu', e => e.preventDefault());
  }

  /** One tick's input. t is the sun now. */
  sample(t: number): Input {
    this.t = t;
    let mx = this.stick?.mx ?? 0, my = this.stick?.my ?? 0, sun = 0;
    if (this.target !== null) sun = Math.min(1, Math.max(-1, (this.target - t) / (SUN_RATE * DT)));
    const on = new Set([...this.held].map(code => KEYS[code]));
    if (on.has('left') || on.has('right') || on.has('up') || on.has('down')) {
      mx = +on.has('right') - +on.has('left');
      my = +on.has('down') - +on.has('up');
    }
    if (on.has('dawn') || on.has('dusk')) sun = +on.has('dusk') - +on.has('dawn');
    const action = this.action;
    this.action = false;
    return { mx, my, sun, action };
  }

  private down(e: PointerEvent): void {
    if (e.button !== 0 || (e.target as Element).closest('button')) return;
    const { layout: { stage, width, portrait }, level } = this.context();
    const touch = e.pointerType !== 'mouse';
    this.touch = touch;
    const X = (e.clientX - stage.left) / stage.unit, Y = (e.clientY - stage.top) / stage.unit;

    const near = Math.max(0.35, (touch ? 24 : 10) / stage.unit);
    const onArc = Y > -near && Math.abs(Y - arcPoint(arcT(X)).y) < near;
    const kilnReach = Math.max(0.8, 30 / stage.unit);
    const kiln = level.kilns.some(k => Math.hypot(X - k.x, Y - screenY(k.y)) < kilnReach);
    const taken = (role: Pointer['role']): boolean => [...this.pointers.values()].some(p => p.role === role);
    const sunFree = !taken('arc') && !taken('pad');

    let role: Pointer['role'] = 'none';
    if (onArc && sunFree) {
      role = 'arc';
      this.target = arcT(X);
    } else if (touch && e.clientX < width / 2) {
      if (!taken('stick')) {
        role = 'stick';
        this.stick = { ox: e.clientX, oy: e.clientY, mx: 0, my: 0 };
      }
    } else if (touch && sunFree && !(portrait && Y < STAGE_H && kiln)) {
      role = 'pad';
      this.padStart = this.t;
    }
    this.pointers.set(e.pointerId, { role, x0: e.clientX, y0: e.clientY, time: e.timeStamp, moved: false, kiln });
  }

  private move(e: PointerEvent): void {
    const p = this.pointers.get(e.pointerId);
    if (!p) return;
    const { layout: { stage, width } } = this.context();
    const dx = e.clientX - p.x0, dy = e.clientY - p.y0;
    if (Math.hypot(dx, dy) > TAP_PX) p.moved = true;

    if (p.role === 'arc') {
      this.target = arcT((e.clientX - stage.left) / stage.unit);
    } else if (p.role === 'pad' && p.moved) {
      // Relative: 40% of the screen's width is the whole sky.
      this.target = Math.min(1, Math.max(0, this.padStart + dx / (width * 0.4)));
    } else if (p.role === 'stick' && this.stick) {
      const s = this.stick, R = StickView.RADIUS;
      const vx = e.clientX - s.ox, vy = e.clientY - s.oy, len = Math.hypot(vx, vy);
      if (len > R) { // The base trails the thumb, so turning back responds at once.
        s.ox += vx * (1 - R / len);
        s.oy += vy * (1 - R / len);
      }
      const strength = Math.min(1, len / R);
      const k = strength < DEAD_ZONE ? 0 : strength / len;
      s.mx = vx * k;
      s.my = vy * k;
    }
  }

  private up(e: PointerEvent, tap: boolean): void {
    const p = this.pointers.get(e.pointerId);
    if (!p) return;
    this.pointers.delete(e.pointerId);
    if (p.role === 'stick') this.stick = null;
    if (p.role === 'arc' || p.role === 'pad') this.target = null;
    if (tap && p.kiln && !p.moved && e.timeStamp - p.time < TAP_MS) this.action = true;
  }
}
