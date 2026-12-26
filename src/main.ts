import { levelById, levels } from '../levels/index.ts';
import { replayById } from '../replays/index.ts';
import { inDisc, lightAt } from './rules/light.ts';
import type { Level } from './rules/types.ts';
import { placeholderFigure } from './render/figure.ts';
import { createGreybox } from './render/greybox.ts';
import type { View } from './render/renderer.ts';
import { inputs } from './sim/recording.ts';
import { DT, IDLE, createSim, step } from './sim/sim.ts';
import type { Input, SimState } from './sim/sim.ts';
import { StickView, SunArc } from './ui/arc.ts';
import { DebugOverlay } from './ui/debug.ts';
import { Hints } from './ui/hints.ts';
import { Controls } from './ui/input.ts';
import { computeLayout } from './ui/layout.ts';

const WIN_PAUSE = 1.6; // seconds, until the real win sequence in milestone 5
const MAX_FRAME = 0.1; // After a stall, slow down rather than jump.

function start(root: HTMLElement): void {
  const params = new URLSearchParams(location.search);
  const replay = replayById(params.get('replay'));
  const t0 = params.has('t') ? Math.min(1, Math.max(0, Number(params.get('t')) || 0)) : undefined;

  const canvas = document.createElement('canvas');
  root.append(canvas);
  const renderer = createGreybox(canvas, placeholderFigure);
  const debug = params.get('debug') === '1' ? new DebugOverlay(root) : null;
  const arc = new SunArc(root);
  const stick = new StickView(root);
  const hints = new Hints(root);

  const restartButton = document.createElement('button');
  restartButton.className = 'restart';
  restartButton.title = 'Restart (R)';
  restartButton.setAttribute('aria-label', 'Restart the level');
  restartButton.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12a8 8 0 1 0 2.6-5.9M4 4v4.5h4.5"/></svg>';
  root.append(restartButton);

  let layout = computeLayout(innerWidth, innerHeight);
  let level: Level;
  let state: SimState;
  let before = { x: 0, y: 0, t: 0 };
  let facing: 1 | -1 = 1;
  let script: Iterator<Input, void> | null = null;

  const load = (next: Level, t?: number): void => {
    level = next;
    state = createSim(level, t);
    before = { x: state.x, y: state.y, t: state.t };
    facing = level.goal.x > level.start.x ? 1 : -1;
    script = replay ? inputs(replay) : null;
  };
  const restart = (): void => load(level);
  const first = (replay && levelById(replay.level)) ?? levelById(params.get('level')) ?? levels[0];
  load(first, replay ? undefined : t0);

  const controls = new Controls(root, () => ({ layout, level }), restart);
  restartButton.addEventListener('click', () => {
    restart();
    restartButton.blur(); // Space must keep meaning "kiln".
  });

  const resize = (): void => {
    layout = computeLayout(innerWidth, innerHeight);
    const { stage, portrait } = layout;
    renderer.resize(stage.width, stage.height, Math.min(2, devicePixelRatio || 1));
    Object.assign(canvas.style, {
      left: `${stage.left}px`, top: `${stage.top}px`, width: `${stage.width}px`, height: `${stage.height}px`,
    });
    for (const part of [arc, stick, hints, debug]) part?.layout(layout);
    restartButton.style.right = `${Math.max(8, layout.width - stage.left - stage.width + 8)}px`;
    restartButton.style.top = `${portrait ? 4 : stage.top + stage.unit * 0.95}px`;
  };
  addEventListener('resize', resize);
  resize();

  const tick = (): void => {
    const input = script ? script.next().value ?? IDLE : controls.sample(state.t);
    before = { x: state.x, y: state.y, t: state.t };
    const mask = state.mask, phase = state.phase;
    step(level, state, input);

    // A jump is a jump: do not glide across it.
    if (state.phase !== phase) before = { x: state.x, y: state.y, t: state.t };
    if (Math.abs(input.mx) > 0.05) facing = input.mx > 0 ? 1 : -1;
    if (script) return;
    if (Math.hypot(state.x - before.x, state.y - before.y) > 0) hints.done('walk');
    if (state.t !== before.t) hints.done('sun');
    if (state.phase === 'alive' && phase === 'alive' && state.mask !== mask) hints.done('kiln');
  };

  const view = (alpha: number): View => ({
    level, state, facing,
    x: before.x + (state.x - before.x) * alpha,
    y: before.y + (state.y - before.y) * alpha,
    t: before.t + (state.t - before.t) * alpha,
    phaseTime: (state.tick - state.phaseTick + alpha) * DT,
  });

  let last = performance.now();
  let pending = 0;
  let paused = false; // Only the browser checks set this.
  const frame = (now: number): void => {
    const elapsed = Math.max(0, now - last);
    last = now;
    const began = performance.now();
    if (!paused) pending += Math.min(MAX_FRAME, elapsed / 1000);
    for (; pending >= DT; pending -= DT) tick();

    if (state.phase === 'won' && (state.tick - state.phaseTick) * DT > WIN_PAUSE) {
      load(replay ? level : levels[(levels.indexOf(level) + 1) % levels.length]);
    }

    const v = view(pending / DT);
    renderer.render(v);
    arc.update(v.t, controls.target);
    stick.update(controls.stick);
    hints.update(controls.touch, !script && level.kilns.some(k => k.mask !== state.mask && inDisc(k, state.x, state.y)));
    debug?.update(v, elapsed, performance.now() - began);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);

  // For the browser checks. Present only with ?debug=1.
  if (debug) {
    Object.assign(window, {
      leadlight: {
        get state() { return state; },
        get level() { return level; },
        pause: () => { paused = true; pending = 0; },
        /** Runs the game's own ticks without waiting for frames. Stops at a win. */
        advance: (seconds: number) => {
          for (let i = 0; i < seconds / DT && state.phase !== 'won'; i++) tick();
        },
        floorMasks: (t: number) => renderer.floorMasks(level, t),
        lightAt: (x: number, y: number, t: number) => lightAt(level, x, y, t),
      },
    });
  }
}

const root = document.getElementById('app')!;
try {
  start(root);
} catch (error) {
  root.innerHTML = '<p class="fatal"></p>';
  root.firstElementChild!.textContent = error instanceof Error ? error.message : String(error);
  throw error;
}
