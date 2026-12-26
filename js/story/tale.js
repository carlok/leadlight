'use strict';

/* THE TALE OF THE GIRL AND THE LIGHT
 * Eight pages, played in the hall itself: each page sets the sun, puts her
 * somewhere and moves the camera from one framing to another while it is read.
 * Positions are [x, height, z] with x = 0 in the middle of the hall. */
const TALE = [
  {
    text: 'A glazier once made a great window for this hall. He kept his best pieces of glass back, and told nobody.',
    hall: 'noon', sun: [0.40, 0.46], her: { away: true },
    from: { pos: [-3.4, 1.3, 9.6], look: [-0.6, 3.2, 0], fov: 46 }, to: { pos: [-1.6, 2.2, 6.6], look: [0.2, 3.5, 0], fov: 42 },
  },
  {
    text: 'Out of ruby, lead and a little fire he made a girl. He set her in the round window, high up on the wall.',
    hall: 'red', sun: [0.55, 0.60], her: { framed: true, glow: [0.35, 1.0] },
    from: { pos: [-3.2, 3.0, 4.2], look: [-5.5, 4.1, 0], fov: 40 }, to: { pos: [-4.6, 3.8, 2.7], look: [-5.62, 4.2, 0], fov: 38 },
  },
  {
    text: 'From up there she watched the colours cross the floor, every day, and never touched them.',
    hall: 'red', sun: [0.44, 0.74], her: { framed: true, glow: [0.8, 0.8] },
    from: { pos: [-5.9, 4.7, 1.1], look: [0.2, 0, 3.0], fov: 58 }, to: { pos: [-5.5, 4.5, 1.2], look: [-1.6, 0, 3.2], fov: 54 },
  },
  {
    text: 'One morning she climbed down and stood in the red light. It held her up, as if it knew her.',
    hall: 'red', sun: [0.44, 0.50], her: { at: [8.05, 2.1], yaw: 0.35, gaze: [0.9, 2.3, 0.2] }, near: true,
    from: { pos: [1.35, 1.05, 4.6], look: [0.05, 0.86, 2.1], fov: 36 }, to: { pos: [0.95, 1.25, 3.75], look: [0.05, 1.05, 2.1], fov: 32 },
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
    text: 'Then the sun went down. Her window stood dark across the hall, and only the candles kept her whole.',
    hall: 'noon', sun: [0.80, 0.985], her: { at: [13.5, 4.5], yaw: -1.75, gaze: [-5.9, 4.2, 0] },
    from: { pos: [7.0, 1.75, 6.9], look: [3.4, 0.8, 3.6], fov: 46 }, to: { pos: [6.95, 1.65, 6.2], look: [-0.6, 0.9, 1.6], fov: 50 },
  },
  {
    text: 'In the morning the colours will cross the floor again. Walk home inside them, before the sun sets.',
    hall: 'red', sun: [0.02, 0.10], her: { at: [13.5, 4.5], yaw: -1.35, gaze: [-1.0, 1.0, 2.0] }, near: true,
    from: { pos: [3.7, 1.22, 5.5], look: [5.5, 1.02, 4.5], fov: 36 }, to: { pos: [4.35, 1.26, 5.15], look: [5.5, 1.12, 4.5], fov: 34 },
  },
];

/* Behind the title she stands in her own light and the sun drifts to and fro */
const TITLE_SCENE = {
  hall: 'red', sun: [0.455, 0.53], her: { at: [8.05, 2.15], yaw: 0.25 }, near: true,
  from: { pos: [0.62, 1.16, 4.35], look: [0.02, 0.96, 2.15], fov: 34 }, to: { pos: [-0.35, 1.22, 4.25], look: [0.02, 0.98, 2.15], fov: 34 },
};

const mixTo = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
const easeInOut = k => k * k * (3 - 2 * k);

/* Set the hall as a scene wants it at moment k (0..1); returns the camera shot */
function stageScene(scene, k, state, statue, aspect, cut) {
  const h = scene.her, e = easeInOut(k);
  state.t = scene.sun[0] + (scene.sun[1] - scene.sun[0]) * e;
  state.inRoundel = Boolean(h.framed);
  state.roundelGlow = h.glow ? h.glow[0] + (h.glow[1] - h.glow[0]) * e : 0;
  state.moving = Boolean(h.walk);
  if (h.away) { state.x = 8; state.y = 30; }                   // not made yet
  if (h.at) { [state.x, state.y] = h.at; state.yaw = h.yaw; }
  if (h.walk) {
    const [a, b] = h.walk;
    state.x = a[0] + (b[0] - a[0]) * k; state.y = a[1] + (b[1] - a[1]) * k;
    state.yaw = Math.atan2(b[0] - a[0], b[1] - a[1]);
  }
  state.underLight = h.framed || h.away ? state.color : lightAt(state.level, state.x, state.y, state.t);
  statue.gaze = h.gaze ? new THREE.Vector3(...h.gaze) : null;

  const pos = mixTo(scene.from.pos, scene.to.pos, e), look = mixTo(scene.from.look, scene.to.look, e);
  const fov = scene.from.fov + (scene.to.fov - scene.from.fov) * e;
  // With the window behind her she would be a silhouette: hold a candle beside the camera
  let lamp = null;
  if (scene.near) {
    const x = state.x - 8, z = state.y, a = Math.atan2(pos[0] - x, pos[2] - z) + (scene.lampSide || 0.95), s = scene.lamp || 1;
    lamp = [x + Math.sin(a) * 1.25, 1.95, z + Math.cos(a) * 1.25, 0, 1.75 * s, 1.12 * s, 0.62 * s];
  }
  // The words cover the foot of the picture, so aim lower and she stands higher in it
  if (scene !== TITLE_SCENE) {
    const d = Math.hypot(look[0] - pos[0], look[2] - pos[2]);
    look[1] -= d * Math.tan(fov * Math.PI / 360) * (aspect < 1 ? 0.45 : 0.30);
  }
  const focus = h.at || h.walk ? [state.x - 8, 1.05, state.y] : null;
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
    this.text.dataset.ink = ['ruby', 'gold', 'emerald', 'ruby', 'violet', 'gold', 'sapphire', 'ruby'][i];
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
