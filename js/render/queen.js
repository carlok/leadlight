'use strict';

/* The Queen: the figure modelled outside the game (js/assets/queen.glb.js), standing in
 * for the sculpted girl. Same state, same shards, same glow; only the body differs.
 * To go back, choose the sculpted girl in Settings, or see LADIES in renderer.js. */

const LAYER_BONES = 3;                       // boned meshes, drawn alone where a pass swaps every material
const QUEEN_EYES = 1.570, QUEEN_SCALE = EYE_HEIGHT / QUEEN_EYES;
const WALK_STEP = Math.PI * 2;               // walkPhase runs through this much in two steps

class QueenStatue3D extends CrystalStatue3D {
  get file() { return QUEEN_GLB; }
  get scale() { return QUEEN_SCALE; }

  makeMaterials(shared) {
    super.makeMaterials(shared);             // the shards are the same glass
    const glb = this.glb = readGlb(this.file), plain = solidTexture(255);
    const kinds = { skin: 'SKIN', hair: 'HAIR', linen: 'LINEN', velvet: 'VELVET', damask: 'DAMASK', trim: 'TRIM', props: 'PROPS' };
    this.parts = glb.json.materials.map(d => {
      const p = d.pbrMetallicRoughness, orm = p.metallicRoughnessTexture, relief = d.normalTexture;
      return litShader(QUEEN_FS, shared, {
        uKind: { value: QUEEN[kinds[d.name]] },
        uColor: { value: new THREE.Color() }, uGlow: { value: new THREE.Color(0, 0, 0) }, uDanger: { value: new THREE.Color(0, 0, 0) },
        uRough: { value: p.roughnessFactor === undefined ? 1 : p.roughnessFactor }, uBlink: { value: 0 },
        tColor: { value: glb.texture(p.baseColorTexture.index) },
        tRelief: { value: relief ? glb.texture(relief.index) : plain },
        tOrm: { value: orm ? glb.texture(orm.index) : plain },
        uHas: { value: new THREE.Vector2(relief ? 1 : 0, orm ? 1 : 0) },
      }, { vertexShader: QUEEN_VS, side: THREE.DoubleSide, skinning: true });
    });
    this.cloth = this.living = this.parts;
    this.skinPart = this.parts[glb.json.materials.findIndex(d => d.name === 'skin')];
  }

  buildBody() {
    const glb = this.glb, { root, skeleton, byName } = glbBones(glb);
    this.bones = byName;
    this.body = new THREE.Group();
    this.body.scale.setScalar(this.scale);
    this.body.add(root);
    this.bodyGroup.add(this.body);
    this.bodyGroup.updateMatrixWorld(true);
    this.skins = glb.json.meshes[0].primitives.map(p => {
      const g = new THREE.BufferGeometry(), a = p.attributes;
      g.setIndex(new THREE.BufferAttribute(glb.accessor(p.indices).array, 1));
      for (const [name, i] of [['position', a.POSITION], ['normal', a.NORMAL], ['uv', a.TEXCOORD_0], ['skinIndex', a.JOINTS_0], ['skinWeight', a.WEIGHTS_0]]) g.setAttribute(name, glb.attribute(i));
      g.setAttribute('aShade', glb.attribute(a.COLOR_0));
      if (a.TANGENT !== undefined && glb.json.accessors[a.TANGENT].type === 'VEC3') g.setAttribute('aStrand', glb.attribute(a.TANGENT));       // hair only: the way it runs
      const m = new THREE.SkinnedMesh(g, this.parts[p.material]);
      this.body.add(m);
      m.bind(skeleton, new THREE.Matrix4());
      m.layers.enable(LAYER_BONES);
      return m;
    });

    this.rig(root, byName, glbClips(glb));
  }

  /* Everything that moves her: the clips, and the bones turned by hand on top of them */
  rig(root, byName, clips) {
    this.mixer = new THREE.AnimationMixer(root);
    this.clips = {};
    this.stride = { count: 1, from: 0 };     // strides in the walk clip, and where in it the left foot is furthest forward
    for (const name of ['Idle', 'Walk', 'Curtsy']) {
      const c = this.clips[name] = this.mixer.clipAction(clips[name]);
      c.play(); c.timeScale = 0; c.setEffectiveWeight(name === 'Idle' ? 1 : 0);
    }
    this.bow = -1;                           // when the curtsy began, or -1

    // Skirt bones stand in a ring: each with the angle it hangs at
    this.skirt = [['F', 0], ['FL', 1], ['L', 2], ['BL', 3], ['B', 4], ['BR', 5], ['R', 6], ['FR', 7]]
      .map(([n, i]) => ({ upper: byName[`skirt_${n}1`], lower: byName[`skirt_${n}2`], s: Math.sin(i * Math.PI / 4), c: Math.cos(i * Math.PI / 4) })).filter(k => k.upper && k.lower);
    // Bones moved by hand after the clip has posed them, with the pose the clip gave them
    this.moved = [...this.skirt.flatMap(k => [k.upper, k.lower]), ...['hips', 'spine', 'upperLeg_L', 'upperLeg_R', 'neck', 'head', 'eye_L', 'eye_R', 'chest', 'upperArm_L', 'upperArm_R', 'lowerArm_L', 'lowerArm_R', 'hand_L', 'hand_R',
      'sleeve_L1', 'sleeve_R1', 'braid_L2', 'braid_R2'].map(n => byName[n]).filter(Boolean)].map(bone => ({ bone, clean: bone.quaternion.clone() }));
    this.hipsAt = byName.hips.position.clone();
    this.turn = new THREE.Quaternion(); this.euler = new THREE.Euler();
  }

  /* Lashes: the model has none. They stand along the edge of each upper lid and dip with a blink. */
  buildHead() {
    const g = this.skins.find(m => m.material === this.skinPart).geometry, P = g.attributes.position, U = g.attributes.uv;
    const inverse = this.skins[0].skeleton.boneInverses[this.skins[0].skeleton.bones.indexOf(this.bones.head)];
    this.lashes = [-1, 1].map(side => {
      const rim = [];
      for (let i = 0; i < P.count; i++) {
        const u = side < 0 ? U.getX(i) : 0.965 - U.getX(i);
        if (Math.abs(U.getY(i) - 0.1978) < 0.003 && u > 0.20 && u < 0.386 && P.getX(i) * side > 0) rim.push(new THREE.Vector3().fromBufferAttribute(P, i));
      }
      rim.sort((a, b) => (a.x - b.x) * side);
      const edge = new THREE.CatmullRomCurve3(rim), at = [], lid = new THREE.Vector3(side * 0.0315, 1.5692, 0.072), rnd = seeded(31);
      for (let i = 0; i < 34; i++) {
        const k = 0.10 + 0.86 * i / 33, from = edge.getPoint(k), long = (0.0028 + 0.0046 * Math.pow(k, 1.3)) * (0.8 + 0.4 * rnd()), out = side * (k - 0.35) * 0.85 + (rnd() - 0.5) * 0.2;
        const mid = from.clone().add(new THREE.Vector3(out * long * 0.45, long * 0.10, long * 0.62)), tip = from.clone().add(new THREE.Vector3(out * long, long * 0.62, long * 0.95));
        const wide = new THREE.Vector3(0.00026, 0, 0);
        for (const v of [from.clone().sub(wide), from.clone().add(wide), mid.clone().add(wide), from.clone().sub(wide), mid.clone().add(wide), mid.clone().sub(wide), mid.clone().sub(wide), mid.clone().add(wide), tip]) at.push(v.x - lid.x, v.y - lid.y, v.z - lid.z);
      }
      const fringe = new THREE.BufferGeometry();
      fringe.setAttribute('position', new THREE.BufferAttribute(new Float32Array(at), 3));
      fringe.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(at.length).fill(0.577), 3));
      return this.mesh(this.bones.head, fringe, this.lashMat, ...lid.applyMatrix4(inverse).toArray());
    });
  }

  curtsy() { if (this.bow < 0) this.bow = this.clock; }

  get painted() { return this.glb.painted(); }
  flatten(m) {
    if (m === this.lashMat) return super.flatten(m);
    const kind = m.uniforms.uKind.value, { SKIN, HAIR, LINEN, VELVET, DAMASK } = QUEEN;
    const pane = { [SKIN]: PANE.SKIN, [HAIR]: PANE.HAIR, [LINEN]: PANE.LINEN, [VELVET]: PANE.CLOTH, [DAMASK]: PANE.FRONT }[kind] || PANE.GOLD;
    const flat = flatPane(pane, [1, 1, 1], { paint: QUEEN_PAINT, map: m.uniforms.tColor.value, skinning: true });
    flat.uniforms.uKind = { value: kind };
    return flat;
  }

  /* Move a bone, in metres of the model */
  shift(bone, x, y, z) { bone.position.x += x; bone.position.y += y; bone.position.z += z; }

  /* Add a turn to what the clip already did, in the space of the parent bone */
  twist(bone, x, y, z) { if (bone) bone.quaternion.premultiply(this.turn.setFromEuler(this.euler.set(x, y, z))); }

  /* The clips walk her stiffly. Over the leg that carries her the hip rises and moves out, the
   * shoulders answer the other way, and her feet fall on one line. Standing, she rests on one
   * leg and now and then on the other. a: angle in the stride, the left foot down up to half way.
   * free: how much of this while she walks; calm: while she stands. */
  sway(a, go, free, rest, calm = free) {
    const B = this.bones, over = Math.sin(a) * go * free, lead = Math.cos(a) * go * free, lean = rest * (1 - go) * calm;
    const roll = 0.088 * over + 0.050 * lean, turn = -0.085 * lead + 0.035 * lean;
    this.shift(B.hips, 0.022 * over + 0.018 * lean, 0, 0);
    this.twist(B.hips, 0, turn, roll);
    this.twist(B.spine, -0.012 * go, -turn * 0.75, -roll * 0.70);
    this.twist(B.chest, 0.015 * go, -turn * 0.65, -roll * 0.55);
    this.twist(B.neck, 0, 0, roll * 0.10);
    this.twist(B.head, 0, 0, 0.045 * lean + 0.020 * over);
    const line = 0.062 * go * Math.min(free, 1.1);
    this.twist(B.upperLeg_L, 0, 0, -roll * 0.9 - line);
    this.twist(B.upperLeg_R, 0, 0, -roll * 0.9 + line);
    this.level = -roll * 0.45;               // the skirt hangs, it does not tilt as far as she does
    this.swish = -0.055 * lead;              // and its hem follows the hips a moment late
  }

  pose({ walk, phase = null, time, jumping = false, still = false, dt, yaw = 0, x = 0, z = 0 }) {
    const { Idle, Walk, Curtsy } = this.clips, B = this.bones, L = this.lag;
    let bow = 0;
    if (this.bow >= 0) {
      const t = time - this.bow, len = Curtsy.getClip().duration;
      if (still || walk > 0.3 || t >= len) this.bow = -1;
      else { bow = smoothstepJS(0, 0.25, t) * (1 - smoothstepJS(len - 0.35, len, t)); Curtsy.time = Math.min(t, len - 0.001); }
    }
    const go = phase === null ? 0 : walk;
    Idle.time = still ? 0 : time % Idle.getClip().duration;
    Walk.time = phase === null ? 0 : ((phase / WALK_STEP / this.stride.count + this.stride.from) % 1) * Walk.getClip().duration;
    Walk.setEffectiveWeight(go * (1 - bow)); Curtsy.setEffectiveWeight(bow); Idle.setEffectiveWeight((1 - go) * (1 - bow));
    for (const m of this.moved) m.bone.quaternion.copy(m.clean);
    B.hips.position.copy(this.hipsAt);
    this.mixer.update(0);
    for (const m of this.moved) m.clean.copy(m.bone.quaternion);
    this.hipsAt.copy(B.hips.position);
    this.sway(phase === null ? 0 : phase / WALK_STEP * Math.PI * 2, go, 1 - bow, Math.tanh(2.4 * Math.cos(time * 0.37)));

    // Head and eyes
    const [ty, tp] = this.aimHead({ walk, time, still, dt, yaw, x, z });
    const free = 1 - bow;
    this.twist(B.neck, this.headPitch * 0.35 * free, this.headYaw * 0.40 * free, 0);
    this.twist(B.head, this.headPitch * 0.50 * free, this.headYaw * 0.45 * free, this.headYaw * -0.05);
    for (const e of [B.eye_L, B.eye_R]) this.twist(e, clamp((tp - this.headPitch) * 0.5 + this.headPitch * 0.12, -0.25, 0.25), clamp((ty - this.headYaw) * 0.7 + this.headYaw * 0.12, -0.4, 0.4), 0);
    const shut = this.skinPart.uniforms.uBlink.value = still ? 0 : 1 - this.blinkOpen(time);
    for (const l of this.lashes) l.rotation.x = shut * 0.62;
    if (still) { for (const k of this.skirt) this.twist(k.upper, 0, 0, this.level); return; }     // for her picture in the glass

    // Skirt, sleeves and braids trail behind her
    for (const k of this.skirt) {
      const swirl = L.twist * 0.32, ahead = L.z < 0 ? 1 - 0.55 * Math.max(k.c, 0) : 1;       // the front lies against her legs
      const dx = L.x + swirl * k.c + this.swish, dz = L.z * ahead - swirl * k.s;
      this.twist(k.upper, -dz * 0.55, 0, dx * 0.55 + this.level);
      this.twist(k.lower, -dz * 0.75, 0, dx * 0.75);
    }
    for (const s of [B.sleeve_L1, B.sleeve_R1]) this.twist(s, -L.hz * 0.5, 0, L.hx * 0.5);
    for (const b of [B.braid_L2, B.braid_R2]) this.twist(b, -L.hz * 0.15, 0, L.hx * 0.2);
    if (jumping) {
      this.twist(B.upperArm_L, -0.4, 0, 0.95); this.twist(B.upperArm_R, -0.4, 0, -0.95);
    }
  }
}
