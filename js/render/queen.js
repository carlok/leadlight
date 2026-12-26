'use strict';

/* The Queen: the figure modelled outside the game (js/assets/queen.glb.js), standing in
 * for the sculpted girl. Same state, same shards, same glow; only the body differs.
 * To go back, choose the sculpted girl in Settings, or see LADIES in renderer.js. */

const LAYER_BONES = 3;                       // boned meshes, drawn alone where a pass swaps every material
const QUEEN_EYES = 1.570, QUEEN_SCALE = EYE_HEIGHT / QUEEN_EYES;
const WALK_STEP = Math.PI * 2;               // walkPhase runs through this much in two steps

class QueenStatue3D extends CrystalStatue3D {
  makeMaterials(shared) {
    super.makeMaterials(shared);             // the shards are the same glass
    const glb = this.glb = readGlb(QUEEN_GLB), plain = solidTexture(255);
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
    this.body.scale.setScalar(QUEEN_SCALE);
    this.body.add(root);
    this.bodyGroup.add(this.body);
    this.bodyGroup.updateMatrixWorld(true);
    this.skins = glb.json.meshes[0].primitives.map(p => {
      const g = new THREE.BufferGeometry(), a = p.attributes;
      g.setIndex(new THREE.BufferAttribute(glb.accessor(p.indices).array, 1));
      for (const [name, i] of [['position', a.POSITION], ['normal', a.NORMAL], ['uv', a.TEXCOORD_0], ['skinIndex', a.JOINTS_0], ['skinWeight', a.WEIGHTS_0]]) g.setAttribute(name, glb.attribute(i));
      const shade = glb.accessor(a.COLOR_0), rgb = new Uint8Array(shade.count * 3);
      for (let i = 0; i < shade.count; i++) for (let c = 0; c < 3; c++) rgb[i * 3 + c] = shade.array[i * shade.size + c];
      g.setAttribute('aShade', new THREE.BufferAttribute(rgb, 3, true));
      const m = new THREE.SkinnedMesh(g, this.parts[p.material]);
      this.body.add(m);
      m.bind(skeleton, new THREE.Matrix4());
      m.layers.enable(LAYER_BONES);
      return m;
    });

    this.mixer = new THREE.AnimationMixer(root);
    const clips = glbClips(glb);
    this.clips = {};
    for (const name of ['Idle', 'Walk', 'Curtsy']) {
      const c = this.clips[name] = this.mixer.clipAction(clips[name]);
      c.play(); c.timeScale = 0; c.setEffectiveWeight(name === 'Idle' ? 1 : 0);
    }
    this.bow = -1;                           // when the curtsy began, or -1

    // Skirt bones stand in a ring: each with the angle it hangs at
    this.skirt = [['F', 0], ['FL', 1], ['L', 2], ['BL', 3], ['B', 4], ['BR', 5], ['R', 6], ['FR', 7]]
      .map(([n, i]) => ({ upper: byName[`skirt_${n}1`], lower: byName[`skirt_${n}2`], s: Math.sin(i * Math.PI / 4), c: Math.cos(i * Math.PI / 4) }));
    // Bones moved by hand after the clip has posed them, with the pose the clip gave them
    this.moved = [...this.skirt.flatMap(k => [k.upper, k.lower]), ...['neck', 'head', 'eye_L', 'eye_R', 'chest', 'upperArm_L', 'upperArm_R', 'lowerArm_L', 'lowerArm_R',
      'sleeve_L1', 'sleeve_R1', 'braid_L2', 'braid_R2'].map(n => byName[n])].map(bone => ({ bone, clean: bone.quaternion.clone() }));
    this.turn = new THREE.Quaternion(); this.euler = new THREE.Euler();
  }

  buildHead() {}

  curtsy() { if (this.bow < 0) this.bow = performance.now() * 0.001; }

  /* Add a turn to what the clip already did, in the space of the parent bone */
  twist(bone, x, y, z) { bone.quaternion.premultiply(this.turn.setFromEuler(this.euler.set(x, y, z))); }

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
    Walk.time = phase === null ? 0 : (phase / WALK_STEP % 1) * Walk.getClip().duration;
    Walk.setEffectiveWeight(go * (1 - bow)); Curtsy.setEffectiveWeight(bow); Idle.setEffectiveWeight((1 - go) * (1 - bow));
    for (const m of this.moved) m.bone.quaternion.copy(m.clean);
    this.mixer.update(0);
    for (const m of this.moved) m.clean.copy(m.bone.quaternion);

    // Head and eyes
    const [ty, tp] = this.aimHead({ walk, time, still, dt, yaw, x, z });
    const free = 1 - bow;
    this.twist(B.neck, this.headPitch * 0.35 * free, this.headYaw * 0.40 * free, 0);
    this.twist(B.head, this.headPitch * 0.50 * free, this.headYaw * 0.45 * free, this.headYaw * -0.05);
    for (const e of [B.eye_L, B.eye_R]) this.twist(e, clamp((tp - this.headPitch) * 0.5 + this.headPitch * 0.12, -0.25, 0.25), clamp((ty - this.headYaw) * 0.7 + this.headYaw * 0.12, -0.4, 0.4), 0);
    this.skinPart.uniforms.uBlink.value = still ? 0 : 1 - this.blinkOpen(time);
    if (still) {                             // back in the round window, lit from behind like the glass around her
      for (const p of this.parts) p.uniforms.uGlow.value.multiplyScalar(4.5);
      return;
    }

    // Skirt, sleeves and braids trail behind her
    for (const k of this.skirt) {
      const swirl = L.twist * 0.32, ahead = L.z < 0 ? 1 - 0.55 * Math.max(k.c, 0) : 1;       // the front lies against her legs
      const dx = L.x + swirl * k.c, dz = L.z * ahead - swirl * k.s;
      this.twist(k.upper, -dz * 0.55, 0, dx * 0.55);
      this.twist(k.lower, -dz * 0.75, 0, dx * 0.75);
    }
    for (const s of [B.sleeve_L1, B.sleeve_R1]) this.twist(s, -L.hz * 0.5, 0, L.hx * 0.5);
    for (const b of [B.braid_L2, B.braid_R2]) this.twist(b, -L.hz * 0.15, 0, L.hx * 0.2);
    if (jumping) {
      this.twist(B.upperArm_L, -0.4, 0, 0.95); this.twist(B.upperArm_R, -0.4, 0, -0.95);
    }
  }
}
