'use strict';

/* THE TALE OF THE QUEEN IN THE WINDOW
 * Nine pages, played in the hall itself: each page sets the sun, puts her
 * somewhere and moves the camera from one framing to another while it is read.
 * Positions are [x, height, z] with x = 0 in the middle of the hall. */
const TALE = [
  {
    text: 'A glazier once made a great window for this hall. Beside it he left one narrow light empty, and told nobody why.',
    hall: 'noon', sun: [0.40, 0.46], her: { fill: [0, 0], glow: [0.10, 0.22] },
    from: { pos: [-2.6, 1.4, 9.4], look: [-1.8, 3.0, 0], fov: 46 }, to: { pos: [-4.4, 2.0, 5.4], look: [-5.3, 2.7, 0], fov: 42 },
  },
  {
    text: 'For that one he cut a queen: ruby for her gown, gold for her crown, and lead to hold every piece in its place.',
    hall: 'red', sun: [0.55, 0.60], her: { fill: [0, 1.0], glow: [0.40, 1.0] },
    from: { pos: [-4.7, 2.3, 3.5], look: [-5.62, 2.45, 0], fov: 38 }, to: { pos: [-5.35, 2.5, 2.75], look: [-5.65, 2.42, 0], fov: 38 },
  },
  {
    text: 'All day she watched the colours cross the floor. She was made of light, and had never once stood in it.',
    hall: 'red', sun: [0.44, 0.74], her: { fill: [1, 1], glow: [0.8, 0.8] },
    from: { pos: [-5.6, 3.1, 0.9], look: [0.2, 0, 3.0], fov: 58 }, to: { pos: [-5.3, 2.9, 1.0], look: [-1.6, 0, 3.2], fov: 54 },
  },
  {
    text: 'One morning the sun leaned in close, and the lead let go. She stepped out of the glass, and left a hole the shape of her.',
    hall: 'red', sun: [0.50, 0.54], her: { emerge: [0, 1] }, near: true, lamp: 0.75,
    from: { pos: [-5.0, 2.62, 3.1], look: [-5.62, 2.45, 0.1], fov: 38 }, to: { pos: [-4.35, 2.55, 2.75], look: [-5.60, 2.42, 0.3], fov: 36 },
  },
  {
    text: 'Red light lay on the floor below. It was her own colour, and when she stood in it, it held her up.',
    hall: 'red', sun: [0.44, 0.50], her: { at: [8.05, 2.1], yaw: 0.75, gaze: [2.4, 1.6, 4.0] }, near: true,
    from: { pos: [2.5, 1.10, 4.3], look: [-1.3, 1.30, 1.4], fov: 40 }, to: { pos: [1.75, 1.25, 3.85], look: [-1.0, 1.36, 1.5], fov: 38 },
  },
  {
    text: 'Glass stands only in light of its own colour. In any other, it cracks.',
    hall: 'red', sun: [0.50, 0.57], her: { at: [7.55, 2.7], yaw: -0.5, gaze: [-1.6, 0, 4.2] }, near: true,
    from: { pos: [-3.4, 0.62, 6.7], look: [-0.1, 0.72, 2.7], fov: 36 }, to: { pos: [-2.5, 0.52, 6.2], look: [-0.2, 0.74, 2.7], fov: 35 },
  },
  {
    text: 'At noon the light came in white. White light holds everyone, so she walked on, much too far.',
    hall: 'noon', sun: [0.40, 0.30], her: { walk: [[6.6, 3.1], [12.6, 4.3]] },
    from: { pos: [-4.6, 1.5, 6.4], look: [-1.0, 0.9, 3.1], fov: 46 }, to: { pos: [0.6, 1.5, 7.0], look: [4.4, 0.8, 4.2], fov: 46 },
  },
  {
    text: 'Then the sun went down. Across the hall her place in the window stood dark, and only the candles kept her whole.',
    hall: 'noon', sun: [0.94, 1.0], night: [0, 1], her: { at: [13.5, 4.5], yaw: -1.95, gaze: [-5.95, 2.5, 0], glow: [0.12, 0.12] },
    from: { pos: [6.6, 1.55, 7.9], look: [1.7, 1.25, 2.6], fov: 44 }, to: { pos: [7.0, 1.50, 8.3], look: [0.9, 1.50, 1.9], fov: 40 },
  },
  {
    text: 'In the morning the colours will cross the floor again. Walk home inside them, and step back into the glass before the sun sets.',
    hall: 'red', sun: [0.02, 0.10], her: { at: [13.5, 4.5], yaw: -1.35, gaze: [-1.0, 1.0, 2.0] }, near: true,
    from: { pos: [3.7, 1.22, 5.5], look: [5.5, 1.02, 4.5], fov: 36 }, to: { pos: [4.35, 1.26, 5.15], look: [5.5, 1.12, 4.5], fov: 34 },
  },
];
/* The tale is told in the first hour's hall before the furniture came: she and the camera need the floor */
const TALE_HALL = { ...LEVELS[0], things: [] };
const TALE_INKS = ['gold', 'ruby', 'violet', 'ruby', 'emerald', 'ruby', 'gold', 'sapphire', 'ruby'];

/* Behind the title she steps out of her window, stands a while on its ledge, and goes back in */
const TITLE_SCENE = {
  hall: 'red', sun: [0.455, 0.53], her: { emerge: [0, 1] }, near: true, lamp: 1.25,
  from: { pos: [-4.45, 2.50, 3.75], look: [-5.60, 2.36, 0.15], fov: 34 }, to: { pos: [-5.15, 2.58, 3.65], look: [-5.62, 2.36, 0.15], fov: 34 },
};
const TITLE_TURN = { out: 1.6, stand: 7.6, bow: 9.4, back: 31, end: 36.5 };       // seconds

/* How far out of the glass she is at this moment of the title */
function titleStep(t, calm) {
  if (calm) return 1;
  const c = t % TITLE_TURN.end, T = TITLE_TURN;
  return c < T.stand ? clamp((c - T.out) / (T.stand - T.out), 0, 1) : 1 - clamp((c - T.back) / (T.end - 0.8 - T.back), 0, 1);
}

/* Out of the wall, u from 0 to 1. She begins behind the glass, so the wall itself hides
 * whatever has not come through yet; as she goes, her place in the window falls empty. */
function comeOut(state, u) {
  const w = herWindow(state.level);
  state.x = w.x; state.y = -0.27 + 0.62 * smoothstepJS(0.04, 0.70, u);
  state.perch = w.feet; state.yaw = 0; state.moving = false;
  state.inWindow = u <= 0;
  state.glassy = 1 - smoothstepJS(0.46, 0.96, u);
  state.windowFill = 1 - smoothstepJS(0.26, 0.60, u);
  state.windowGlow = 0.72 + 0.35 * smoothstepJS(0, 0.25, u) - 0.62 * smoothstepJS(0.40, 0.95, u);
}

const mixTo = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
const easeInOut = k => k * k * (3 - 2 * k);

/* Set the hall as a scene wants it at moment k (0..1); returns the camera shot. step
 * sets how far out of the window she is, where a scene does not leave that to k. */
function stageScene(scene, k, state, statue, aspect, cut, step) {
  const h = scene.her, e = easeInOut(k);
  state.t = scene.sun[0] + (scene.sun[1] - scene.sun[0]) * e;
  const span = r => r[0] + (r[1] - r[0]) * e;
  state.night = scene.night ? span(scene.night) : 0;
  state.inWindow = Boolean(h.fill);
  state.windowFill = h.fill ? span(h.fill) : 0;
  state.windowGlow = h.glow ? span(h.glow) : 0;
  state.glassy = undefined; state.perch = 0;
  state.moving = Boolean(h.walk);
  if (h.fill) { state.x = 8; state.y = 30; }                   // she is in the glass, or not made yet
  if (h.emerge) comeOut(state, step === undefined ? h.emerge[0] + (h.emerge[1] - h.emerge[0]) * k : step);
  if (h.at) { [state.x, state.y] = h.at; state.yaw = h.yaw; }
  if (h.walk) {
    const [a, b] = h.walk;
    state.x = a[0] + (b[0] - a[0]) * k; state.y = a[1] + (b[1] - a[1]) * k;
    state.yaw = Math.atan2(b[0] - a[0], b[1] - a[1]);
  }
  state.underLight = h.fill || h.emerge ? state.color : lightAt(state.level, state.x, state.y, state.t);
  statue.gaze = h.gaze ? new THREE.Vector3(...h.gaze) : null;

  const pos = mixTo(scene.from.pos, scene.to.pos, e), look = mixTo(scene.from.look, scene.to.look, e);
  const fov = scene.from.fov + (scene.to.fov - scene.from.fov) * e;
  // With the window behind her she would be a silhouette: hold a candle beside the camera
  let lamp = null;
  if (scene.near) {
    const x = state.x - 8, z = state.y, a = Math.atan2(pos[0] - x, pos[2] - z) + (scene.lampSide || 0.95), s = scene.lamp || 1;
    lamp = [x + Math.sin(a) * 1.25, 1.95 + state.perch, z + Math.cos(a) * 1.25, 0, 1.75 * s, 1.12 * s, 0.62 * s];
  }
  // The words cover the foot of the picture, so aim lower and she stands higher in it
  if (scene !== TITLE_SCENE) {
    const d = Math.hypot(look[0] - pos[0], look[2] - pos[2]);
    look[1] -= d * Math.tan(fov * Math.PI / 360) * (aspect < 1 ? 0.45 : 0.30);
  }
  const focus = h.at || h.walk || h.emerge ? [state.x - 8, 1.05 + state.perch, Math.max(0, state.y)] : null;
  return { key: 'scene', cut, pos, look, fov, focus, lamp, aperture: scene.near ? 1.5 : 0, base: scene.near ? 0.8 : 1.4 };
}

/* Turns the pages. The hall is redrawn by the main loop, which calls step(). */
class TaleTeller {
  constructor({ onPage, onEnd, calm }) {
    this.onPage = onPage; this.onEnd = onEnd; this.calm = calm;
    this.ui = document.getElementById('tale-ui');
    this.text = document.getElementById('tale-text');
    this.count = document.getElementById('tale-count');
    this.back = document.getElementById('tale-back');
    this.fwd = document.getElementById('tale-next');
    this.back.onclick = () => this.turn(-1);
    this.fwd.onclick = () => this.turn(1);
    document.getElementById('tale-skip').onclick = () => this.onEnd();
    this.page = 0; this.time = 0; this.leaving = null;
  }

  start() { this.leaving = null; this.show(0); this.fwd.focus({ preventScroll: true }); }

  show(i) {
    const p = TALE[i];
    this.page = i; this.time = 0;
    this.seconds = 3.2 + p.text.split(' ').length * 0.34;        // slow reading pace
    this.text.textContent = p.text;
    this.text.dataset.ink = TALE_INKS[i];
    this.text.classList.remove('turned'); void this.text.offsetWidth; this.text.classList.add('turned');
    this.count.textContent = `${i + 1} of ${TALE.length}`;
    this.back.disabled = i === 0;
    this.fwd.textContent = i === TALE.length - 1 ? 'Begin the walk' : 'Next';
    this.onPage(p);
  }

  turn(by) {
    if (this.leaving) return;
    if (this.page + by < 0) return;
    this.leaving = { by, t: 0 };
  }

  step(dt) {
    this.time += dt;
    if (!this.leaving && !this.calm() && this.time > this.seconds) this.turn(1);
    if (!this.leaving) return;
    this.leaving.t += dt;
    if (this.leaving.t < 0.4) return;
    const to = this.page + this.leaving.by;
    this.leaving = null;
    if (to >= TALE.length) this.onEnd(); else this.show(to);
  }

  get progress() { return this.calm() ? 1 : clamp(this.time / (this.seconds + 0.4), 0, 1); }
  get fade() { return this.leaving ? 1 - this.leaving.t / 0.4 : clamp(this.time / 0.5, 0, 1); }
}
