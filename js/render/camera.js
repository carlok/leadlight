'use strict';

/* Where the picture is taken from. Four ways to play:
 *   nave, gallery  the whole floor from a fixed place, turned a little by dragging
 *   behind         a few steps behind her
 *   eyes           through her own eyes
 * plus two that only scenes use: a scripted shot, and the close-up when she breaks. */
const VIEWS = [
  { id: 'nave',    name: 'From the nave',    pitch: 0.42, dist: 16.4, lookY: 1.75, lookZ: 3.95 },
  { id: 'gallery', name: 'From the gallery', pitch: 0.66, dist: 16.6, lookY: 1.05, lookZ: 4.35 },
  { id: 'behind',  name: 'Behind her',       personal: true, pitch: 0.36 },
  { id: 'eyes',    name: 'Through her eyes', personal: true, pitch: 0.24 },
];

const turnTo = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

class CameraRig {
  constructor(camera) {
    this.camera = camera;
    this.view = VIEWS[0];
    this.aspect = 16 / 9;
    this.orbit = { yaw: 0, pitch: VIEWS[0].pitch, dist: VIEWS[0].dist };          // where the drag has put it
    this.now = { ...this.orbit, look: new THREE.Vector3(0, VIEWS[0].lookY, VIEWS[0].lookZ) };
    this.gaze = { yaw: -Math.PI * 0.6, pitch: 0.24, touched: -10 };                // personal views
    this.boom = 3.3;
    this.pos = new THREE.Vector3(0, 8, 19);
    this.look = this.now.look.clone();
    this.fov = 42;
    this.shot = null;
    this.blend = { t: 1, pos: new THREE.Vector3(), look: new THREE.Vector3(), fov: 42 };
    this.key = '';
    this.time = 0;
  }

  get personal() { return Boolean(this.view.personal) && !this.shot; }
  get inHead() { return this.view.id === 'eyes' && !this.shot && this.key === 'eyes' && this.blend.t > 0.72; }

  setView(id) {
    this.view = VIEWS.find(v => v.id === id) || VIEWS[0];
    this.home();
    return this.view;
  }
  next() { return this.setView(VIEWS[(VIEWS.indexOf(this.view) + 1) % VIEWS.length].id); }

  /* Back to the view's own framing */
  home() {
    const v = this.view;
    if (v.personal) this.gaze.pitch = v.pitch;
    else Object.assign(this.orbit, { yaw: 0, pitch: v.pitch, dist: v.dist });
  }

  /* At the start of an hour: look towards the light, not at a wall */
  face(state) { this.gaze.yaw = Math.atan2(8 - state.x, 1.6 - state.y); this.gaze.pitch = this.view.pitch || 0.24; }

  drag(dx, dy) {
    if (this.personal) return this.turn(-dx * 0.0042, dy * 0.0034);
    this.orbit.yaw = clamp(this.orbit.yaw - dx * 0.0055, -0.58, 0.58);
    this.orbit.pitch = clamp(this.orbit.pitch + dy * 0.0045, 0.08, 0.92);
  }
  turn(dyaw, dpitch = 0) {
    this.gaze.yaw += dyaw;
    this.gaze.pitch = clamp(this.gaze.pitch + dpitch, this.view.id === 'eyes' ? -1.1 : -0.15, this.view.id === 'eyes' ? 1.25 : 1.1);
    this.gaze.touched = this.time;
  }
  pan(amount) {
    if (this.personal) this.turn(-amount * 2.2);
    else this.orbit.yaw = clamp(this.orbit.yaw + amount * 0.85, -0.62, 0.62);
  }
  zoom(delta) {
    if (this.view.id === 'behind') this.boom = clamp(this.boom + delta * 0.003, 1.7, 5.2);
    else this.orbit.dist = clamp(this.orbit.dist + delta * 0.008, 12.2, 21.5);
  }

  /* "Forward" means away from the camera in the personal views, north in the others */
  steer(vx, vy) {
    if (!this.personal || (!vx && !vy)) return { vx, vy };
    const s = Math.sin(this.gaze.yaw), c = Math.cos(this.gaze.yaw);
    return { vx: -c * vx - s * vy, vy: s * vx - c * vy };
  }

  /* Wide pictures see more at the sides; narrow ones must not see less */
  fit(fov, base = 1.749) {
    const half = Math.tan(fov * Math.PI / 360);
    return this.aspect >= base ? fov : Math.min(96, Math.atan(half * base / this.aspect) * 360 / Math.PI);
  }

  update(state, dt, { cutscene, following, calm }) {
    this.time += dt;
    const pos = this.want || (this.want = new THREE.Vector3()), look = this.wantLook || (this.wantLook = new THREE.Vector3());
    let fov = 42, near = 0.3, key;
    const x = state.x - 8, z = state.y;

    if (this.shot) {
      key = this.shot.key; near = 0.08;
      pos.fromArray(this.shot.pos); look.fromArray(this.shot.look); fov = this.fit(this.shot.fov, this.shot.base);
    } else if (cutscene && cutscene.type === 'fail') {
      key = 'fail'; near = 0.1;
      const a = 0.35 + Math.sin(cutscene.time * 0.45) * 0.25;
      look.set(x, 0.72, z);
      pos.set(x + Math.sin(a) * 3.9, 1.9, z + Math.cos(a) * 3.9);
      this.keepInside(look, pos);
    } else if (cutscene && cutscene.type === 'ending') {
      // Home: close on her in the window, then back until the whole hall is in the picture
      key = 'ending'; near = 0.1;
      const w = herWindow(state.level), rx = w.x - 8, y = w.feet + 0.78, k = calm ? 0.55 : smoothstepJS(1.2, 17, cutscene.time);
      const drift = calm ? 0 : Math.sin(cutscene.time * 0.12) * 0.25 * k;
      pos.set(rx + 0.55 + 5.75 * k + drift, y + 0.10 + 0.35 * k, 2.9 + 6.4 * k);
      const aside = this.aspect > 1.95 ? 0.85 * (1 - k) : 0;           // a very wide picture has its words on the right
      look.set(rx + 3.4 * k + aside, y + 0.06 - 0.30 * k, 0);
      fov = this.fit(38 + 12 * k);
    } else if (this.view.personal) {
      key = this.view.id;
      const g = this.gaze;
      if (following) g.yaw += turnTo(g.yaw, state.yaw) * (1 - Math.exp(-dt * 2.6));       // the solver leads
      if (key === 'eyes') { near = 0.05; fov = this.fit(62, 1.3); this.throughHerEyes(state, dt, pos, look, calm); }
      else { near = 0.12; fov = this.fit(50, 1.3); this.behindHer(state, dt, pos, look); }
    } else {
      key = 'orbit';
      const o = this.orbit, n = this.now, k = 1 - Math.exp(-dt * 6.5), v = this.view;
      n.yaw += (o.yaw - n.yaw) * k; n.pitch += (o.pitch - n.pitch) * k; n.dist += (o.dist - n.dist) * k;
      n.look.lerp(look.set(0, v.lookY, v.lookZ), k);
      const cp = Math.cos(n.pitch);
      look.copy(n.look);
      pos.set(clamp(look.x + Math.sin(n.yaw) * cp * n.dist, -6.9, 6.9), Math.max(0.6, look.y + Math.sin(n.pitch) * n.dist), Math.min(23, look.z + Math.cos(n.yaw) * cp * n.dist));
      fov = this.fit(42);
      this.homeward(state, pos, look, calm);
    }

    // Glide from the last kind of view to the next. Scripted shots cut or glide as they ask.
    const b = this.blend;
    if (key !== this.key) {
      const cut = !this.key || calm || key === 'ending' || (this.shot && this.shot.cut);
      this.key = key;
      b.t = cut ? 1 : 0; b.pos.copy(this.pos); b.look.copy(this.look); b.fov = this.fov;
    }
    b.t = Math.min(1, b.t + dt / 0.95);
    const e = b.t * b.t * b.t * (b.t * (b.t * 6 - 15) + 10);
    this.pos.lerpVectors(b.pos, pos, e);
    this.look.lerpVectors(b.look, look, e);
    this.fov = b.fov + (fov - b.fov) * e;

    const c = this.camera;
    c.position.copy(this.pos);
    c.lookAt(this.look);
    c.near = near;
    c.fov = this.fov;
    c.aspect = this.aspect;
    const aside = (this.shot && this.shot.shift) || 0;       // the picture moved to the left, as a share of its width
    if (aside) c.setViewOffset(this.aspect, 1, aside * this.aspect, 0, this.aspect, 1);
    else { if (c.view) c.clearViewOffset(); c.updateProjectionMatrix(); }
    c.updateMatrixWorld();
  }

  throughHerEyes(state, dt, pos, look, calm) {
    const g = this.gaze;
    let x = state.x, z = state.y, y = EYE_HEIGHT + state.jumpHeight, yaw = g.yaw, pitch = g.pitch;
    this.stride = (this.stride || 0) + ((state.moving ? 1 : 0) - (this.stride || 0)) * (1 - Math.exp(-dt * 8));
    if (!calm) y += Math.sin(state.walkPhase * 2) * 0.011 * this.stride;
    if (state.shatterTime > 0) {                      // carried back to the last candles with the splinters
      const p = 1 - state.shatterTime / SHATTER_TIME, e = p * p * (3 - 2 * p);
      x = state.shatterOrigin.x + (state.checkpoint.x - state.shatterOrigin.x) * e;
      z = state.shatterOrigin.y + (state.checkpoint.y - state.shatterOrigin.y) * e;
      y -= 0.55 * Math.sin(p * Math.PI);
    }
    if (state.won) {                                  // look up at the window she is flying to
      const w = herWindow(state.level), k = smoothstepJS(0.0, 1.0, state.winTime);
      yaw += turnTo(yaw, Math.atan2(w.x - x, -z)) * k;
      pitch += (-Math.atan2(w.feet + 0.9 - y, Math.hypot(w.x - x, z)) - pitch) * k;
    }
    const cp = Math.cos(pitch);
    pos.set(x - 8 + Math.sin(yaw) * 0.05, y, z + Math.cos(yaw) * 0.05);
    look.set(pos.x + Math.sin(yaw) * cp * 4, pos.y - Math.sin(pitch) * 4, pos.z + Math.cos(yaw) * cp * 4);
  }

  behindHer(state, dt, pos, look) {
    const g = this.gaze;
    // Swing round behind her as she walks, unless the player is holding the view
    if (state.moving && this.time - g.touched > 0.9) {
      const d = turnTo(g.yaw, state.yaw);
      g.yaw += Math.sin(d) * (1 - Math.exp(-dt * 1.1));
    }
    const at = state.won ? state.winOrigin : state, cp = Math.cos(g.pitch);
    const up = state.won ? 2.6 * smoothstepJS(0.1, 1.3, state.winTime) : 0;
    const f = this.follow || (this.follow = new THREE.Vector3(at.x - 8, 1.0, at.y));
    if (Math.hypot(f.x - at.x + 8, f.z - at.y) > 6) f.set(at.x - 8, 1.0, at.y);
    f.lerp(look.set(at.x - 8, 1.02 + state.jumpHeight * 0.5 + up, at.y), 1 - Math.exp(-dt * 11));
    look.copy(f);
    pos.set(f.x - Math.sin(g.yaw) * cp * this.boom, f.y + Math.sin(g.pitch) * this.boom - up * 0.6, f.z - Math.cos(g.yaw) * cp * this.boom);
    this.keepInside(look, pos);
    this.homeward(state, pos, look, false);
  }

  /* Won: follow the splinters to her window, to see her light up in it */
  homeward(state, pos, look, calm) {
    if (!state.won || calm) return;
    const w = herWindow(state.level), k = smoothstepJS(0.1, 1.8, state.winTime), v = this.near || (this.near = new THREE.Vector3());
    pos.lerp(v.set(w.x - 8 + 1.1, w.feet + 0.7, 3.8), k);
    look.lerp(v.set(w.x - 8 + 0.1, w.feet + 0.8, 0), k);
  }

  /* Shorten the line from her to the camera so that it stops short of walls and floor */
  keepInside(from, pos) {
    let t = 1;
    for (const [axis, lo, hi] of [['x', -7.15, 7.15], ['y', 0.28, 6.5], ['z', 0.45, 22.6]]) {
      const d = pos[axis] - from[axis];
      if (d > 0) t = Math.min(t, (hi - from[axis]) / d); else if (d < 0) t = Math.min(t, (lo - from[axis]) / d);
    }
    pos.lerpVectors(from, pos.clone(), clamp(t, 0.05, 1));
  }
}
