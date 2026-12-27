'use strict';

/* The girl who came out of the window: her body, how she moves, and the shards
 * she breaks into. Shapes come from figure.js, surfaces from figure.glsl.js. */

function figureMaterial(shared, kind, color, rough, extra = {}) {
  const lin = hex => new THREE.Color(hex).convertSRGBToLinear();
  return litShader(FIGURE_FS, shared, {
    uKind: { value: kind },
    uColor: { value: lin(color) },
    uSkin: { value: lin(0xf0cbb6) },
    uHairCol: { value: lin(0x7a4526) },
    uRough: { value: rough },
    uGlow: { value: new THREE.Color(0, 0, 0) },
    uDanger: { value: new THREE.Color(0, 0, 0) },
    uSway: { value: new THREE.Vector4() }, uHeadTurn: { value: 0 },
  }, { vertexShader: FIGURE_VS, side: THREE.DoubleSide, ...extra });
}

/* Splinters of leaded glass: thin, irregular, no two alike. */
function shardGeometry(rnd, size) {
  const n = 3 + Math.floor(rnd() * 3), a0 = rnd() * 6.28, pts = [];
  for (let i = 0; i < n; i++) {
    const a = a0 + (i + rnd() * 0.55) / n * Math.PI * 2, r = size * (0.55 + 0.75 * rnd());
    pts.push(new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r * 0.8));
  }
  const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts), { depth: 0.006, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.004, bevelSegments: 1, curveSegments: 1 });
  g.center();
  return g;
}

const SHARDS = 96;
const EYES_OPEN = 0.80;
const ELBOW = 0.34;        // how far the arms are bent when she stands

class CrystalStatue3D {
  constructor(shared) {
    this.root = new THREE.Group();
    this.bodyGroup = new THREE.Group();
    this.shardGroup = new THREE.Group();
    this.shardGroup.visible = false;
    this.root.add(this.bodyGroup, this.shardGroup);
    this.clock = 0;                                            // her own time: it stands still while she is glass
    this.awake = 1;

    this.pieces = [];
    this.mode = 'normal'; // 'normal' | 'fail'
    this.light = { color: new THREE.Color(), intensity: 0 };   // the glow she gives off
    this.gaze = null;                                          // a world point to look at, or null
    this.skins = [];                                           // meshes bent by bones: only the Queen has any

    this.makeMaterials(shared);
    this.buildBody();
    this.buildHead();
    this.buildShards();
    this.root.traverse(o => { if (o.isMesh) { o.layers.enable(LAYER_FIGURE); o.frustumCulled = false; } });

    // What trails behind her: hem, hair, and the turn of the skirt
    this.lag = { x: 0, z: 0, vx: 0, vz: 0, twist: 0, vt: 0, hx: 0, hz: 0, hvx: 0, hvz: 0 };
    this.was = null;
    this.blink = { next: 2.5, at: -1 };
    this.lean = 0; this.headYaw = 0; this.headPitch = 0;
  }

  makeMaterials(shared) {
    const F = FIGURE;
    this.faceMat = figureMaterial(shared, F.FACE, 0xffffff, 0.44);
    this.lidMat = figureMaterial(shared, F.LID, 0xffffff, 0.44);
    this.skinMat = figureMaterial(shared, F.SKIN, 0xffffff, 0.48);
    this.eyeMat = figureMaterial(shared, F.EYE, 0x5c9466, 0.1);
    this.hairMat = figureMaterial(shared, F.HAIR, 0xffffff, 0.5);
    this.gownMat = figureMaterial(shared, F.GOWN, 0xd4142a, 0.55);
    this.sleeveMat = figureMaterial(shared, F.SLEEVE, 0xd4142a, 0.55);
    this.torsoMat = figureMaterial(shared, F.TORSO, 0xd4142a, 0.55);
    this.linenMat = figureMaterial(shared, F.LINEN, 0xe9dfcf, 0.7);
    this.lashMat = new THREE.MeshBasicMaterial({ color: 0x120a08, side: THREE.DoubleSide });   // lashes stay dark in any light
    this.trimMat = surface(shared, SURFACE.METAL, 0xf0c060, 0.30, { metal: 0.62 });
    this.haloMat = surface(shared, SURFACE.METAL, 0xf0c060, 0.35, { metal: 0.5, emissive: new THREE.Color(0.85, 0.50, 0.17), emissiveIntensity: 0.42 });
    this.shoeMat = surface(shared, SURFACE.PLAIN, 0x3a2018, 0.42);
    this.gemMat = surface(shared, SURFACE.PLAIN, 0xd4142a, 0.06);
    this.shardMat = surface(shared, SURFACE.PLAIN, 0xd4142a, 0.08, { facets: true });
    this.cloth = [this.gownMat, this.sleeveMat, this.torsoMat];
    this.living = [this.faceMat, this.lidMat, this.skinMat, this.eyeMat, this.hairMat, this.linenMat, ...this.cloth];
  }

  /* Whether her textures have arrived, so that her picture can be taken */
  get painted() { return true; }

  /* A material as flat paint, for her picture in the window */
  flatten(m) {
    const tones = new Map([
      [this.faceMat, [PANE.SKIN, [0.95, 0.80, 0.70]]], [this.lidMat, [PANE.SKIN, [0.88, 0.70, 0.60]]], [this.skinMat, [PANE.SKIN, [0.95, 0.80, 0.70]]],
      [this.eyeMat, [PANE.SKIN, [0.22, 0.30, 0.22]]], [this.lashMat, [PANE.SKIN, [0.06, 0.04, 0.03]]], [this.hairMat, [PANE.HAIR, [0.80, 0.45, 0.24]]],
      [this.linenMat, [PANE.LINEN, [0.92, 0.90, 0.84]]], [this.shoeMat, [PANE.LINEN, [0.40, 0.26, 0.18]]], [this.torsoMat, [PANE.FRONT, [0.95, 0.95, 0.95]]],
      [this.gemMat, [PANE.JEWEL, [1, 1, 1]]], [this.trimMat, [PANE.GOLD, [1.0, 0.80, 0.34]]], [this.haloMat, [PANE.GOLD, [1.0, 0.80, 0.34]]],
    ]);
    return flatPane(...(tones.get(m) || [PANE.CLOTH, [0.80, 0.80, 0.80]]));
  }

  mesh(parent, geometry, material, x = 0, y = 0, z = 0) {
    const m = new THREE.Mesh(geometry, material);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  }

  buildBody() {
    const body = this.bodyGroup;
    this.torso = new THREE.Group();
    body.add(this.torso);
    this.mesh(this.torso, polygonize(torsoSdf, [-0.17, 0.60, -0.12], [0.17, 1.14, 0.12], 0.0078), this.torsoMat);
    this.gown = new Gown();
    this.mesh(body, this.gown.grid.geometry, this.gownMat);
    this.gown.drape({ x: 0, z: 0 }, 0, [[-0.055, 0], [0.055, 0]], 0);

    const slipper = new THREE.SphereGeometry(1, 20, 16);
    const leg = x => {
      const hip = new THREE.Group();
      hip.position.set(x, 0.62, 0);
      this.mesh(hip, new THREE.CylinderGeometry(0.030, 0.019, 0.56, 16), this.linenMat, 0, -0.30, 0);
      this.mesh(hip, slipper, this.shoeMat, 0, -0.598, 0.030).scale.set(0.025, 0.021, 0.068);
      this.mesh(hip, slipper, this.shoeMat, 0, -0.600, 0.082).scale.set(0.012, 0.012, 0.030);
      body.add(hip);
      return hip;
    };
    this.leftLeg = leg(-0.052);
    this.rightLeg = leg(0.052);

    const hand = polygonize(handSdf, [-0.034, -0.136, -0.028], [0.022, 0.030, 0.036], 0.0021);
    const upper = turned([[0.0001, 0.036], [0.020, 0.031], [0.032, 0.016], [0.036, -0.006], [0.0345, -0.040], [0.0300, -0.100], [0.0275, -0.170], [0.0260, -0.186], [0.0001, -0.196]], 26);
    const fore = turned([[0.0001, 0.020], [0.022, 0.010], [0.0240, -0.030], [0.0200, -0.100], [0.0155, -0.158], [0.0165, -0.164], [0.0150, -0.166]], 22);
    const wide = sleeveGeometry(ELBOW);
    const arm = side => {
      const shoulder = new THREE.Group(), elbow = new THREE.Group(), wrist = new THREE.Group();
      shoulder.position.set(side * 0.118, 0.998, -0.012);
      this.mesh(shoulder, upper, this.sleeveMat);
      const cuff = this.mesh(shoulder, new THREE.TorusGeometry(0.0288, 0.0034, 10, 32), this.trimMat, 0, -0.176, 0);
      cuff.rotation.x = Math.PI / 2;
      elbow.position.y = -0.182;
      this.mesh(elbow, fore, this.linenMat);
      this.mesh(elbow, wide, this.sleeveMat);
      wrist.position.y = -0.160;
      wrist.scale.x = side;
      this.mesh(wrist, hand, this.skinMat);
      elbow.add(wrist); shoulder.add(elbow); this.torso.add(shoulder);
      return { shoulder, elbow, wrist, side };
    };
    this.leftArm = arm(-1);
    this.rightArm = arm(1);
  }

  buildHead() {
    const neck = this.neck = new THREE.Group();
    neck.position.set(0, 1.075, -0.006);
    this.torso.add(neck);
    const head = this.head = new THREE.Group();
    head.position.set(0, EYE_HEIGHT - 1.075, 0.018);
    head.scale.setScalar(HEAD);
    neck.add(head);

    this.mesh(head, polygonize(headSdf, [-0.38, -0.53, -0.50], [0.38, 0.53, 0.49], 0.0105), this.faceMat);
    const ball = new THREE.SphereGeometry(EYE.r, 36, 28);
    this.eyes = [-1, 1].map(side => {
      const socket = new THREE.Group();
      socket.position.set(side * EYE.x, EYE.y, EYE.z);
      socket.rotation.y = side * 0.13;
      const eye = this.mesh(socket, ball, this.eyeMat);
      const lids = [true, false].map(upper => ({ upper, grid: new ClothGrid(26, 9, false) }));
      lids.forEach(l => this.mesh(socket, l.grid.geometry, this.lidMat));
      const lashes = new THREE.BufferGeometry();
      for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2]]) lashes.setAttribute(name, new THREE.BufferAttribute(new Float32Array(42 * 3 * size), size));
      for (let i = 0; i < 42 * 3; i++) lashes.attributes.normal.setXYZ(i, 0, 0.5, 0.85);
      this.mesh(socket, lashes, this.lashMat);
      head.add(socket);
      return { side, eye, lids, lashes };
    });
    this.openEyes(EYES_OPEN);
    this.mesh(head, hairGeometry(), this.hairMat);

    // A thin gold circlet with one stone, and the ring of light the window gave her
    const band = [];
    for (let i = 0; i <= 48; i++) { const a = i / 48 * Math.PI * 2; band.push([Math.sin(a) * 0.368, 0.272 - 0.030 * Math.cos(a), -0.072 + Math.cos(a) * (Math.cos(a) > 0 ? 0.434 : 0.478)]); }
    this.mesh(head, roundTube(band, 0.0085, 120, 8), this.trimMat);
    const setting = this.mesh(head, new THREE.SphereGeometry(1, 18, 14), this.trimMat, 0, 0.236, 0.362);
    setting.scale.set(0.028, 0.034, 0.014);
    const gem = this.mesh(head, new THREE.SphereGeometry(1, 18, 14), this.gemMat, 0, 0.236, 0.372);
    gem.scale.set(0.019, 0.025, 0.013);
    this.haloMesh = new THREE.Group();
    this.haloMesh.position.set(0, 0.12, -0.60);
    this.mesh(this.haloMesh, new THREE.TorusGeometry(0.74, 0.013, 10, 96), this.haloMat);
    this.mesh(this.haloMesh, new THREE.TorusGeometry(0.66, 0.0085, 8, 96), this.haloMat);
    head.add(this.haloMesh);
  }

  openEyes(open) {
    if (open === this.opened) return;
    this.opened = open;
    for (const e of this.eyes) {
      e.lids.forEach(l => shapeLid(l.grid, l.upper, open, e.side));
      shapeLashes(e.lashes, open, e.side);
    }
  }

  buildShards() {
    const rnd = seeded(77);
    for (let i = 0; i < SHARDS; i++) {
      const yFrac = (i + 0.5) / SHARDS, a = i * 2.39996;
      const rad = yFrac < 0.62 ? 0.23 - 0.24 * yFrac : 0.09;
      const homePos = new THREE.Vector3(Math.cos(a) * rad, 0.05 + yFrac * 1.22, Math.sin(a) * rad);
      const mesh = new THREE.Mesh(shardGeometry(rnd, 0.034 + 0.040 * rnd()), i % 9 === 0 ? this.trimMat : this.shardMat);
      mesh.position.copy(homePos);
      this.shardGroup.add(mesh);
      this.pieces.push({
        mesh, homePos,
        homeRot: new THREE.Euler(i * 0.4, i * 0.7, 0),
        wPos: new THREE.Vector3(), vel: new THREE.Vector3(), angVel: new THREE.Vector3(), rot: new THREE.Euler(),
      });
    }
  }

  /* Seen through her own eyes the body is not drawn, but it still casts its
   * shadow and still shows in the polished floor. */
  hideFromCamera(hidden) {
    if (hidden === this.hidden) return;
    this.hidden = hidden;
    this.bodyGroup.traverse(o => { if (o.isMesh) { if (hidden) o.layers.disable(0); else o.layers.enable(0); } });
  }

  setColor(mask, safe, dangerNorm) {
    const base = lightColor(mask), flash = clamp(dangerNorm, 0, 1), hot = new THREE.Color(1.0, 0.62, 0.30);
    const cloth = base.clone().multiplyScalar(0.34).addScalar(0.004);
    const beat = 0.5 + 0.5 * Math.sin(performance.now() * 0.0016);
    for (const m of this.cloth) {
      m.uniforms.uColor.value.copy(cloth);
      m.uniforms.uGlow.value.copy(base).multiplyScalar((safe ? 0.30 + 0.05 * beat : 0.08) + flash * 0.8);
    }
    for (const m of this.living) m.uniforms.uDanger.value.copy(base).lerp(hot, 0.6).multiplyScalar(flash * flash * 0.9);
    this.gemMat.color.copy(cloth);
    this.gemMat.emissive.copy(base); this.gemMat.emissiveIntensity = safe ? 0.5 : 0.15;
    this.shardMat.color.copy(cloth);
    this.shardMat.emissive.copy(base).lerp(hot, flash * 0.4);
    this.shardMat.emissiveIntensity = 0.5;
    this.light.color.copy(base).lerp(hot, flash * 0.7);
    this.light.intensity = (safe ? 0.42 : 0.10) + flash * 0.5;
  }

  /* Where a splinter sits when she faces this way, and the way it flies when she breaks: out from her middle */
  splinter(p, yaw, i) {
    const c = Math.cos(yaw), s = Math.sin(yaw), x = p.homePos.x * c + p.homePos.z * s, z = p.homePos.z * c - p.homePos.x * s;
    return { x, z, away: Math.atan2(z, x) + ((i * 37) % 11 - 5) * 0.09, far: 0.62 + ((i * 29) % 13) * 0.06 };
  }

  launchFailBreak(state) {
    this.mode = 'fail';
    this.bodyGroup.visible = false;
    this.shardGroup.visible = true;
    const cx = state.x - 8.0, cz = state.y;
    this.root.position.set(0, 0, 0);
    this.root.rotation.set(0, 0, 0);
    this.root.scale.set(1, 1, 1);

    this.pieces.forEach((p, idx) => {
      const { x, z, away: ang } = this.splinter(p, state.yaw, idx);
      p.wPos.set(cx + x, p.homePos.y + state.jumpHeight, cz + z);
      const spd = 1.2 + ((idx * 29) % 11) * 0.24;
      p.vel.set(Math.cos(ang) * spd, 1.6 + ((idx * 17) % 10) * 0.34, Math.sin(ang) * spd);
      p.angVel.set(
        (idx % 2 ? 1 : -1) * (4.0 + (idx % 5)),
        (idx % 3 ? 1 : -1) * (3.5 + (idx % 4)),
        (idx % 2 ? -1 : 1) * (4.5 + (idx % 3))
      );
      p.rot.copy(p.homeRot);
      p.mesh.position.copy(p.wPos);
      p.mesh.rotation.copy(p.rot);
      p.mesh.scale.set(1, 1, 1);
    });
  }

  stepFailPhysics(dt) {
    for (const p of this.pieces) {
      p.vel.y -= 11.5 * dt;
      p.wPos.addScaledVector(p.vel, dt);
      if (p.wPos.y < 0.055) {
        p.wPos.y = 0.055;
        if (Math.abs(p.vel.y) > 0.35) {
          p.vel.y = -p.vel.y * 0.42;
          p.vel.x *= 0.72;
          p.vel.z *= 0.72;
          p.angVel.multiplyScalar(0.65);
        } else {
          p.vel.set(p.vel.x * 0.85, 0, p.vel.z * 0.85);
          p.angVel.multiplyScalar(0.80);
        }
      }
      p.rot.x += p.angVel.x * dt;
      p.rot.y += p.angVel.y * dt;
      p.rot.z += p.angVel.z * dt;
      p.mesh.position.copy(p.wPos);
      p.mesh.rotation.copy(p.rot);
    }
    this.light.intensity = Math.max(0.15, this.light.intensity * (1 - dt * 1.4));
  }

  /* Springs for everything loose. Velocities are in her own frame. */
  trail(state, dt) {
    const L = this.lag, x = state.x, z = state.y, yaw = state.yaw + state.jumpSpin;
    const w = this.was || { x, z, yaw };
    let vx = 0, vz = 0, turn = 0;
    if (dt > 1e-4 && Math.hypot(x - w.x, z - w.z) < 0.6) {
      const wx = (x - w.x) / dt, wz = (z - w.z) / dt, c = Math.cos(yaw), s = Math.sin(yaw);
      vx = wx * c - wz * s; vz = wx * s + wz * c;
      turn = Math.atan2(Math.sin(yaw - w.yaw), Math.cos(yaw - w.yaw)) / dt;
    }
    this.was = { x, z, yaw };
    const step = Math.min(dt, 0.033) / 2;
    for (let i = 0; i < 2; i++) {
      const pull = (p, v, to, k, d) => v + ((to - p) * k - v * d) * step;
      L.vx = pull(L.x, L.vx, -vx * 0.036, 90, 11); L.x += L.vx * step;
      L.vz = pull(L.z, L.vz, -vz * 0.036, 90, 11); L.z += L.vz * step;
      L.vt = pull(L.twist, L.vt, clamp(-turn * 0.075, -0.9, 0.9), 70, 9); L.twist += L.vt * step;
      L.hvx = pull(L.hx, L.hvx, clamp(-vx * 0.10 - turn * 0.05, -0.5, 0.5), 60, 7); L.hx += L.hvx * step;
      L.hvz = pull(L.hz, L.hvz, clamp(-vz * 0.10, -0.4, 0.2), 60, 7); L.hz += L.hvz * step;
    }
  }

  update(state, dt, reducedMotion) {
    if (this.mode === 'fail') {
      this.stepFailPhysics(dt);
      return;
    }

    const safe = supports(state.underLight, state.color);
    const dangerNorm = state.dangerTime / GRACE_TIME;
    this.setColor(state.color, safe, dangerNorm);

    const px = state.x - 8.0;
    const pz = state.y;
    const home = herWindow(state.level);

    if (state.inWindow) {                   // she is the glass: see her-window.js
      this.root.visible = false;
      return;
    }

    if (state.won) {
      this.bodyGroup.visible = false;
      this.shardGroup.visible = true;
      const winP = clamp(state.winTime / 1.35, 0, 1);
      const ease = winP * winP * (3 - 2 * winP);
      const arc = Math.sin(winP * Math.PI) * (reducedMotion ? 0.35 : 1.4);
      const ox = state.winOrigin.x - 8.0, oz = state.winOrigin.y;
      const rx = home.x - 8.0, rz = 0.06;
      this.root.position.set(0, 0, 0);
      this.root.rotation.set(0, 0, 0);
      this.root.scale.set(1, 1, 1);
      this.root.visible = state.winTime < 1.38;
      this.pieces.forEach((p, idx) => {      // every splinter to its own place in the lead
        const { x, z, away, far } = this.splinter(p, state.yaw * (1 - ease), idx), spread = Math.sin(winP * Math.PI) * far;
        p.mesh.position.set(
          ox + (rx - ox) * ease + x + Math.cos(away) * spread,
          p.homePos.y + home.feet * ease + arc,
          oz + (rz - oz) * ease + z * (1 - ease) + Math.sin(away) * spread * 0.6
        );
        p.mesh.rotation.set(p.homeRot.x + (1 - ease) * idx * 0.6, p.homeRot.y + (1 - ease) * 4.5, p.homeRot.z);
        p.mesh.scale.set(1, 1, 1 - ease * 0.6);
      });
      return;
    }

    this.root.visible = true;

    if (state.shatterTime > 0) {
      this.bodyGroup.visible = false;
      this.shardGroup.visible = true;
      const shP = 1.0 - state.shatterTime / SHATTER_TIME;
      const burst = Math.sin(shP * Math.PI);
      const ease = shP * shP * (3 - 2 * shP);
      const ox = state.shatterOrigin.x - 8.0, oz = state.shatterOrigin.y;
      const cx = state.checkpoint.x - 8.0, cz = state.checkpoint.y;
      this.root.position.set(0, 0, 0);
      this.root.rotation.set(0, 0, 0);
      this.root.scale.set(1, 1, 1);
      this.pieces.forEach((p, idx) => {
        const { x, z, away, far } = this.splinter(p, state.yaw, idx), radSp = burst * (reducedMotion ? 0.35 : far);
        p.mesh.position.set(
          ox + (cx - ox) * ease + x + Math.cos(away) * radSp,
          Math.max(0.06, p.homePos.y + Math.sin(burst * Math.PI * 0.8) * 0.48 - burst * 0.2),
          oz + (cz - oz) * ease + z + Math.sin(away) * radSp
        );
        p.mesh.rotation.set(p.homeRot.x + burst * (idx % 2 ? 3.2 : -3.2), p.homeRot.y + burst * 4.0, p.homeRot.z + burst * 2.1);
        p.mesh.scale.set(1, 1, 1);
      });
      return;
    }

    // Alive: walking, standing, or the Easter-egg jump
    this.bodyGroup.visible = true;
    this.shardGroup.visible = false;
    this.awake = state.glassy === undefined ? 1 : 1 - smoothstepJS(0.10, 0.75, state.glassy);
    this.clock = this.awake > 0 ? this.clock + dt * this.awake : 0;
    const time = this.clock, jumping = state.jumpHeight > 0.02;
    const walk = state.moving && !jumping ? 1 : 0;
    this.gait = (this.gait || 0) + (walk - (this.gait || 0)) * (1 - Math.exp(-dt * 9));
    const bob = reducedMotion ? 0 : this.gait * (Math.abs(Math.cos(state.walkPhase)) - 0.6) * 0.012;
    const shudder = (dangerNorm > 0.02 && !reducedMotion) ? (Math.random() - 0.5) * 0.020 * dangerNorm : 0;
    this.root.position.set(px + shudder, bob + state.jumpHeight + (state.perch || 0), pz);
    this.root.rotation.set(0, state.yaw + state.jumpSpin, 0);
    this.root.scale.set(1, 1, 1);
    this.trail(state, dt);
    this.pose({ stride: reducedMotion ? 0 : Math.sin(state.walkPhase) * this.gait, walk: this.gait, phase: reducedMotion ? null : state.walkPhase, time, jumping, dt, yaw: state.yaw + state.jumpSpin, x: px, z: pz });
  }

  /* Where she looks: idle drift, or turned towards whatever has her attention.
   * Eases headYaw and headPitch there and returns the target, which the eyes reach first. */
  aimHead({ walk, time, still, dt, yaw, x, z }) {
    let ty = still ? 0 : Math.sin(time * 0.43) * 0.10 * (1 - walk), tp = still ? 0 : 0.015 + 0.02 * Math.sin(time * 0.31);
    if (walk > 0.5) tp = 0.07;                      // eyes on the floor, where the light is
    if (this.gaze && !still) {
      const gx = this.gaze.x - x, gz = this.gaze.z - z, d = Math.hypot(gx, gz);
      ty = clamp(Math.atan2(Math.sin(Math.atan2(gx, gz) - yaw), Math.cos(Math.atan2(gx, gz) - yaw)), -1.05, 1.05);
      tp = clamp(-Math.atan2(this.gaze.y - EYE_HEIGHT - this.root.position.y, d), -0.55, 0.45);
    }
    ty *= this.awake; tp *= this.awake;
    const ease = still ? 1 : 1 - Math.exp(-dt * 4);
    this.headYaw += (ty - this.headYaw) * ease;
    this.headPitch += (tp - this.headPitch) * ease;
    return [ty, tp];
  }

  /* How far the lids are up: 1, except for a blink every few seconds */
  blinkOpen(time) {
    const b = this.blink;
    if (time > b.next || b.next > time + 9) { b.at = time; b.next = time + 2.2 + Math.random() * 3.6; }
    const q = (time - b.at) / 0.16;
    return q >= 0 && q < 1 ? Math.round(Math.abs(q * 2 - 1) * 8) / 8 : 1;
  }

  pose({ stride, walk, time, jumping = false, still = false, dt, yaw = 0, x = 0, z = 0 }) {
    const L = this.lag, breath = still ? 0 : Math.sin(time * 1.5);
    const swing = jumping ? 0.30 : stride * 0.40;
    this.leftLeg.rotation.x = -swing;
    this.rightLeg.rotation.x = jumping ? 0.24 : swing;
    this.torso.rotation.set(walk * 0.035, stride * 0.045, stride * 0.012);
    this.torso.position.y = breath * 0.0012;

    for (const a of [this.leftArm, this.rightArm]) {
      const s = a.side, drift = still ? 0 : Math.sin(time * 0.8 + s) * 0.012;
      if (jumping) { a.shoulder.rotation.set(-0.5, 0, s * 1.0); a.elbow.rotation.x = -0.25; }
      else {
        a.shoulder.rotation.set(-0.02 + s * stride * -0.26 + drift, 0, s * (0.115 + 0.02 * walk));
        a.elbow.rotation.x = -ELBOW - 0.12 * walk + s * stride * -0.10;
      }
      a.wrist.rotation.set(0.10, 0, 0);
    }

    const [ty, tp] = this.aimHead({ walk, time, still, dt, yaw, x, z });
    this.neck.rotation.set(this.headPitch * 0.8, this.headYaw * 0.85, this.headYaw * -0.05);
    for (const e of this.eyes) e.eye.rotation.set((tp - this.headPitch) * 0.5 + this.headPitch * 0.15, -e.side * 0.10 + (ty - this.headYaw) * 0.7 + this.headYaw * 0.12, 0);

    this.openEyes(still ? EYES_OPEN : this.blinkOpen(time) * EYES_OPEN);

    const sway = still ? 0 : 1;
    this.hairMat.uniforms.uSway.value.set(L.hx * sway + breath * 0.01, -Math.abs(L.hz) * 0.12, L.hz * sway + (jumping ? -0.3 : 0), 1);
    this.hairMat.uniforms.uHeadTurn.value = this.headYaw * 0.85;
    this.haloMesh.rotation.z = still ? 0 : time * 0.05;
    const foot = Math.sin(swing) * 0.60;
    this.gown.drape({ x: L.x * sway, z: L.z * sway }, L.twist * sway, [[-0.052, foot], [0.052, jumping ? -0.14 : -foot]], time);
  }
}
