'use strict';

const LAYER_CLEAR = 1;    // panes and particles: skipped by the depth pre-pass
const LAYER_FIGURE = 2;   // the only thing that casts a sun shadow, see drawShadow()

const SUN_POWER = 6.4;

/* Who walks the hall. The first is the default; if she cannot be loaded the sculpted
 * girl takes her place. To go back for good, put another first. */
const LADIES = {
  queen: shared => new (GuestStatue3D.of(readGlb(LADY_GLB), { kinds: [], eyes: 0, turn: 0, sway: 0.5, stroll: 2.0, hue: 1 }))(shared),
  first: shared => new QueenStatue3D(shared),
  glass: shared => new CrystalStatue3D(shared),
};

/* The first Queen is a large file, fetched only for those who choose her */
const LADY_FILES = { first: 'js/assets/queen.glb.js' }, ladiesComing = {};
function fetchLady(id) {
  if (!LADY_FILES[id]) return Promise.resolve();
  return ladiesComing[id] || (ladiesComing[id] = new Promise((done, fail) => {
    const s = document.createElement('script');
    s.src = LADY_FILES[id]; s.onload = done; s.onerror = () => { delete ladiesComing[id]; fail(new Error(`${LADY_FILES[id]} is missing`)); };
    document.head.append(s);
  }));
}

/* Draws a sim state. Reads it, never changes it.
 *
 * Per frame: figure shadow -> half-res depth/normals and AO -> mirrored view for
 * the floor -> the scene in HDR with 4x MSAA -> light shafts -> bloom -> grade. */
class CathedralRenderer {
  constructor(canvas, lady) {
    const gl = this.gl = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    gl.toneMapping = THREE.NoToneMapping;          // done in the final grade
    gl.outputEncoding = THREE.LinearEncoding;
    gl.setClearColor(0x000000, 1);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(42, 16 / 9.15, 0.3, 60);
    this.mirrorCam = new THREE.PerspectiveCamera();
    this.sunCam = new THREE.OrthographicCamera(-1.5, 1.5, 1.5, -1.5, 0.1, 14);
    this.sunCam.layers.set(LAYER_FIGURE);

    this.rig = new CameraRig(this.camera);

    const V3 = (n, C = THREE.Vector3) => ({ value: Array.from({ length: n }, () => new C()) });
    this.black = solidTexture(0);
    this.white = solidTexture(255);
    this.shared = {
      tTrans0: { value: this.black }, tTrans1: { value: this.white }, tGlass0: { value: this.black },
      tStone: { value: bakeStone(gl) }, tShadow: { value: null }, tAO: { value: this.white },
      uHasPanel1: { value: 0 }, uPanel1Y: { value: 1.2 },
      uSun: { value: new THREE.Vector4() }, uSunCol: { value: new THREE.Vector3() }, uSkyLum: { value: 2.6 },
      uPal: { value: LIGHT_RGB.map(c => new THREE.Vector3(...c)) }, uMoonlit: { value: 0 },
      uAmbUp: { value: new THREE.Vector3() }, uAmbDown: { value: new THREE.Vector3() },
      uBouncePos: V3(BOUNCE_CELLS), uBounceCol: V3(BOUNCE_CELLS),
      uWin: V3(MAX_REGIONS, THREE.Vector4), uWinCol: V3(MAX_REGIONS),
      uLightCount: { value: 0 }, uLightPos: V3(MAX_LIGHTS, THREE.Vector4), uLightCol: V3(MAX_LIGHTS), uLightReach: { value: new Array(MAX_LIGHTS).fill(0) },
      uShadowMat: { value: new THREE.Matrix4() }, uShadowAt: { value: new THREE.Vector3() },
      uInvRes: { value: new THREE.Vector2(1, 1) }, uMirror: { value: 0 }, uFlags: { value: new THREE.Vector4(0, 0, 0, 1) },
      uNearFade: { value: 0 },
      tHerCol: { value: this.black }, tHerLead: { value: this.black }, uHer: { value: new THREE.Vector4() },
      uGlassy: { value: new THREE.Vector4() }, uHerCol: { value: new THREE.Color() },
    };
    this.regionUniforms = makeRegionUniforms();

    this.materials = makeArchitectureMaterials(this.shared);
    const built = buildCathedral(this.scene, this.materials);
    this.cornerBrick = built.brick;
    this.roof = built.roof;

    const maps = bakeFloor(gl);
    this.floorMat = litShader(FLOOR_FS, this.shared, {
      ...this.regionUniforms,
      tFloorA: { value: maps.albedo }, tFloorB: { value: maps.relief },
      tReflect: { value: this.black }, uReflectMat: { value: new THREE.Matrix4() },
      uCandleCount: { value: 0 }, uCandles: V3(MAX_CANDLES),
      uKilnCount: { value: 0 }, uKilns: V3(MAX_KILNS, THREE.Vector4),
      uThingCount: { value: 0 }, uThings: V3(MAX_THINGS, THREE.Vector4), uThingTurn: V3(MAX_THINGS, THREE.Vector2),
      uGoal: { value: new THREE.Vector4() }, uProbe: { value: 0 },
    });
    this.floor = new THREE.Mesh(new THREE.PlaneGeometry(16, 9), this.floorMat);
    this.floor.rotation.x = -Math.PI / 2;
    this.floor.position.z = 4.5;
    this.scene.add(this.floor);

    this.levelGroup = new THREE.Group();
    this.scene.add(this.levelGroup);
    this.levelSet = { kilns: [], disposables: [] };
    this.baker = new PanelBaker(gl);
    this.baked = [];

    this.ladies = {};
    this.setLady(lady);
    this.herWindow = new HerWindow(gl, this.shared);
    this.particles = new Particles(this.scene);

    const shadow = this.shadowRT = new THREE.WebGLRenderTarget(1024, 1024, { type: THREE.UnsignedByteType });
    shadow.depthTexture = new THREE.DepthTexture(1024, 1024, THREE.UnsignedIntType);
    shadow.depthTexture.minFilter = shadow.depthTexture.magFilter = THREE.NearestFilter;
    this.shared.tShadow.value = shadow.depthTexture;
    this.depthOnly = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
    this.depthOnlyBoned = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, skinning: true });

    this.post = new PostPipeline(gl, this.shared);
    this.focusAt = new THREE.Vector3();
    this.raycaster = new THREE.Raycaster();
    this.w = 0; this.h = 0; this.frame = 0;
  }

  /* Returns the lady who actually came */
  setLady(id) {
    if (!LADIES[id]) id = Object.keys(LADIES)[0];
    try { this.ladies[id] = this.ladies[id] || LADIES[id](this.shared); }
    catch (e) { console.warn('The model could not be used, the sculpted girl stands in.', e); id = 'glass'; this.ladies[id] = this.ladies[id] || LADIES[id](this.shared); }
    const next = this.ladies[id], last = this.statue;
    if (last && last !== next) { this.scene.remove(last.root); next.gaze = last.gaze; next.mode = 'normal'; }
    this.statue = next;
    this.scene.add(next.root);
    return this.lady = id;
  }

  spawnBurst3D(...a) { this.particles.burst(...a); }

  setLevel(level) {
    this.level = level;
    while (this.levelGroup.children.length) this.levelGroup.remove(this.levelGroup.children[0]);
    this.levelSet.disposables.forEach(d => d.dispose());
    this.baked.forEach(b => b.dispose());
    this.particles.sparks.length = 0;
    this.statue.mode = 'normal';

    this.baked = level.panels.map(p => this.baker.bake(p));
    fillRegionUniforms(this.regionUniforms, level.panels);
    const u = this.shared, f = this.floorMat.uniforms, second = level.panels[1];
    u.tTrans0.value = this.baked[0] ? this.baked[0].trans.texture : this.black;
    u.tGlass0.value = this.baked[0] ? this.baked[0].glass.texture : this.black;
    u.tTrans1.value = this.baked[1] ? this.baked[1].trans.texture : this.white;
    u.uHasPanel1.value = second ? 1 : 0;
    u.uPanel1Y.value = second ? second.y : 1.2;
    u.uMoonlit.value = level.moonlit ? 1 : 0;

    f.uCandleCount.value = level.candles.length;
    level.candles.forEach((c, i) => f.uCandles.value[i].set(c.x, c.y, c.r));
    f.uKilnCount.value = level.kilns.length;
    level.kilns.forEach((k, i) => f.uKilns.value[i].set(k.x, k.y, k.r, k.mask));
    f.uGoal.value.set(level.goal.x, level.goal.y, level.goal.r, level.goal.mask);

    const things = (level.things || []).slice(0, MAX_THINGS);
    f.uThingCount.value = things.length;
    things.forEach((t, i) => {
      const { half, round } = FURNITURE[t.kind], a = (t.turn || 0) * Math.PI / 180;
      f.uThings.value[i].set(t.x, t.y, half ? half[0] : round, half ? half[1] : 0);
      f.uThingTurn.value[i].set(Math.cos(a), Math.sin(a));
    });

    this.levelSet = buildLevelSet(this.levelGroup, level, this.baked, this.materials, u);
    this.frame = 0;
  }

  resize(w, h) {
    if (this.w === w && this.h === h) return;
    this.w = w; this.h = h;
    this.gl.setSize(w, h, false);
    this.rig.aspect = w / Math.max(1, h);
    this.post.resize(w, h);
    this.floorMat.uniforms.tReflect.value = this.post.reflect.texture;
    this.particles.mat.uniforms.uScale.value = h * 0.055;
  }

  pickStageClick(ndcX, ndcY, level) {
    this.camera.layers.enableAll();
    this.raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), this.camera);
    if (this.raycaster.intersectObject(this.cornerBrick).length) return { type: 'brick' };
    const hit = this.raycaster.intersectObject(this.floor)[0];
    if (hit) {
      const gx = hit.point.x + 8, gy = hit.point.z;
      if (level.kilns.some(k => Math.hypot(gx - k.x, gy - k.y) <= Math.max(k.r * 2.2, 0.95))) return { type: 'kiln' };
    }
    return null;
  }

  moveCamera(state, dt, scene) {
    this.rig.update(state, dt, scene);
    const p = this.camera.position;
    // Seen from high up the roof would be in the way, so lift it off
    this.roof.visible = p.y < vaultHeight(p.x) - 0.7;
    this.statue.hideFromCamera(this.rig.inHead);
    this.shared.uNearFade.value = this.rig.personal ? 1 : 0;       // walls she brushes past dissolve
  }

  /* Colours and strengths of everything that shines. */
  updateLights(state, time, winGlow, failDim) {
    const u = this.shared, lvl = state.level, t = state.t, moon = lvl.moonlit;
    const s = sun(t), tanAz = Math.tan(s.az), k = Math.tan(s.el) / Math.cos(s.az);
    u.uSun.value.set(tanAz, k, t, time);

    const mix3 = (a, b, x) => a.map((v, i) => v + (b[i] - v) * x);
    const key = moon
      ? mix3([0.80, 0.92, 1.18], [0.90, 0.98, 1.22], Math.sin(Math.PI * t))
      : t < 0.4 ? mix3([1.10, 0.90, 0.78], [1.04, 1.02, 0.98], smoothstepJS(0, 0.4, t))
        : mix3([1.04, 1.02, 0.98], [1.16, 0.74, 0.60], smoothstepJS(0.5, 1, t));
    const night = state.night || 0;                    // the tale lets the sun go right down
    const day = (1 - 0.38 * smoothstepJS(0.84, 1, t)) * failDim * (1 - 0.94 * night);
    const power = SUN_POWER * day * (moon ? 0.86 : 1) * (1 + winGlow * 0.35);
    u.uSunCol.value.set(...mix3(key, [0.62, 0.84, 1.40], night)).multiplyScalar(this.rig.shot && this.rig.shot.shade ? 0 : power);      // a portrait in the shade

    const amb = (moon ? 0.066 : 0.078) * (0.55 + 0.45 * day) * (1 + winGlow * 0.8);
    u.uAmbUp.value.set(...(moon ? [0.62, 0.80, 1.25] : [0.80, 0.92, 1.18])).multiplyScalar(amb);
    u.uAmbDown.value.set(...(moon ? [0.40, 0.46, 0.66] : [0.92, 0.76, 0.60])).multiplyScalar(amb * 0.8);

    // The windows as area lights
    const wall = lvl.panels[0];
    for (let i = 0; i < MAX_REGIONS; i++) {
      const r = wall && wall.regions[i];
      if (!r) { u.uWin.value[i].set(0, 0, 0, 0); continue; }
      const b = polyBounds(r.poly), c = LIGHT_RGB[r.mask];
      u.uWin.value[i].set((b.minU + b.maxU) / 2, (b.minZ + b.maxZ) / 2, Math.abs(signedArea(r.poly)), 0);
      u.uWinCol.value[i].set(c[0] * key[0], c[1] * key[1], c[2] * key[2]).multiplyScalar(0.55 * day * (1 + winGlow));
    }

    // Where sunlight lands, the floor becomes a lamp of that colour. Sampled with
    // lightAt() itself, so the bounce can never disagree with the pools.
    if (this.frame % 3 === 0) {
      const acc = Array.from({ length: BOUNCE_CELLS }, () => ({ n: 0, x: 0, y: 0, c: [0, 0, 0] }));
      const sunOnly = { panels: lvl.panels, candles: [] }, step = 0.5;
      for (let x = step / 2; x < 16; x += step) for (let y = step / 2; y < 9; y += step) {
        const m = lightAt(sunOnly, x, y, t);
        if (!m) continue;
        const a = acc[Math.min(3, x / 4 | 0) + (y < 3.2 ? 0 : 4)];
        a.n++; a.x += x; a.y += y;
        for (let j = 0; j < 3; j++) a.c[j] += LIGHT_RGB[m][j];
      }
      acc.forEach((a, i) => {
        if (a.n) u.uBouncePos.value[i].set(a.x / a.n - 8, 0.02, a.y / a.n);
        const g = 0.25 * power * 0.34 * step * step * 4;
        u.uBounceCol.value[i].set(a.c[0] * key[0], a.c[1] * key[1], a.c[2] * key[2]).multiplyScalar(g * 0.62);
      });
    }

    let n = 0;
    const put = (x, y, z, w, r, g, b) => {
      if (n >= MAX_LIGHTS) return;
      u.uLightPos.value[n].set(x, y, z, w); u.uLightCol.value[n].set(r, g, b);
      u.uLightReach.value[n] = Math.max(r, g, b) / 0.008; n++;
    };
    const st = this.statue, fig = st.light;
    const lift = state.jumpHeight + (state.perch || 0);
    const at = state.inWindow || state.won ? null : [state.x - 8, 0.55 + lift, state.y];
    if (at) put(at[0], at[1], at[2], 0, fig.color.r * fig.intensity, fig.color.g * fig.intensity, fig.color.b * fig.intensity);
    if (winGlow > 0.02) {                                                             // her window, when there is light in it
      const w = herWindow(lvl), c = lightColor(lvl.goal.mask), g = winGlow * 0.9;
      put(w.x - 8, w.feet + 0.9, 0.12, 0, (c.r * 0.7 + 0.35) * g, (c.g * 0.7 + 0.30) * g, (c.b * 0.7 + 0.22) * g);
    }
    SCONCES.forEach((c, i) => {
      const k_ = 0.92 + 0.05 * Math.sin(time * 8.3 + i * 2.1) + 0.03 * Math.sin(time * 19.7 + i);
      put(c.x, c.y + 0.12, c.z, 0, 1.55 * k_, 0.80 * k_, 0.30 * k_);
    });
    if (this.rig.shot && this.rig.shot.lamp) put(...this.rig.shot.lamp);             // a candle held just out of the picture
    for (const x of [-2.35, 2.35]) put(x, 2.75, NAVE.end - 1.0, 0, 3.4, 1.8, 0.72);     // either side of the great door
    const fire = 0.90 + 0.07 * Math.sin(time * 6.7) * Math.sin(time * 2.6) + 0.03 * Math.sin(time * 17.3);
    put(HEARTH.x, HEARTH.y + 0.62, HEARTH.z, 0, 5.2 * fire, 2.35 * fire, 0.72 * fire);
    this.levelSet.kilns.forEach((q, i) => {
      const p = 0.75 + 0.18 * Math.sin(time * 2.4 + i * 1.7);
      q.core.rotation.y = time * 0.5 + i;
      put(q.x, 0.42, q.z, 0, q.color.r * p + 0.03, q.color.g * p + 0.03, q.color.b * p + 0.03);
    });
    for (const c of lvl.candles) {
      const f = 0.96 + 0.04 * Math.sin(time * 6.1 + c.x * 5) * Math.sin(time * 2.3 + c.x);
      put(c.x - 8, LAMP_Y, c.y, c.r, 15 * f, 9.6 * f, 4.9 * f);              // down onto whoever stands below
      put(c.x - 8, LAMP_Y + 0.42, c.y, 0, 2.6 * f, 1.42 * f, 0.56 * f);       // round the hall
      put(c.x - 8, 0.25, c.y, 0, 0.42, 0.28, 0.15);                          // and back up off the marble
    }
    u.uLightCount.value = n;
  }

  /* Only the figure casts a shadow. The slender columns under the screens do not,
   * because lightAt() lets light through there and the floor must agree with it. */
  drawShadow(state) {
    const u = this.shared, s = u.uSun.value;
    const at = u.uShadowAt.value.set(state.x - 8, 0, state.y);
    const dir = new THREE.Vector3(s.x, s.y, -1).normalize(), c = this.sunCam;
    const middle = 0.6 + state.jumpHeight + (state.perch || 0);
    c.position.set(at.x, middle, at.z).addScaledVector(dir, 7);
    c.up.set(0, 1, 0);
    c.lookAt(at.x, middle, at.z);
    c.updateMatrixWorld();
    c.matrixWorldInverse.copy(c.matrixWorld).invert();
    u.uShadowMat.value.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse);
    this.gl.setRenderTarget(this.shadowRT);
    this.gl.clear();
    drawPlain(this.gl, this.scene, c, this.depthOnly, this.depthOnlyBoned, this.statue.skins);
  }

  drawReflection() {
    const m = this.mirrorCam, c = this.camera, look = this.rig.look;
    m.position.set(c.position.x, -c.position.y, c.position.z);
    m.up.set(0, -1, 0);
    m.lookAt(look.x, -look.y, look.z);
    m.projectionMatrix.copy(c.projectionMatrix);
    m.projectionMatrixInverse.copy(c.projectionMatrixInverse);
    m.updateMatrixWorld();
    m.matrixWorldInverse.copy(m.matrixWorld).invert();
    m.layers.enable(LAYER_CLEAR); m.layers.enable(LAYER_FIGURE);      // she sees herself in the floor
    this.floorMat.uniforms.uReflectMat.value
      .set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
      .multiply(m.projectionMatrix).multiply(m.matrixWorldInverse);

    // Bend the near plane onto the floor so nothing below it shows in the mirror
    const q = new THREE.Plane().setFromNormalAndCoplanarPoint(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0.002, 0)).applyMatrix4(m.matrixWorldInverse);
    const clip = new THREE.Vector4(q.normal.x, q.normal.y, q.normal.z, q.constant), e = m.projectionMatrix.elements;
    const corner = new THREE.Vector4((Math.sign(clip.x) + e[8]) / e[0], (Math.sign(clip.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
    clip.multiplyScalar(2 / clip.dot(corner));
    e[2] = clip.x; e[6] = clip.y; e[10] = clip.z + 1; e[14] = clip.w;

    this.floor.visible = false;
    this.shared.uMirror.value = 1;
    this.gl.setRenderTarget(this.post.reflect);
    this.gl.clear();
    this.gl.render(this.scene, m);
    this.shared.uMirror.value = 0;
    this.floor.visible = true;
  }

  draw(state, opts, timeSec, dtSec, fade, cutscene, following = false) {
    this.moveCamera(state, dtSec, { cutscene, following, calm: opts.reducedMotion });
    const winGlow = state.windowGlow !== undefined
      ? state.windowGlow : (state.won ? clamp((state.winTime - 0.9) / 0.9, 0, 1) : 0);
    const fill = state.windowFill !== undefined ? state.windowFill : state.inWindow ? 1 : state.won ? clamp((state.winTime - 0.85) / 0.75, 0, 1) : 0;
    // Her empty place glimmers once she is made of the colour it needs
    const calling = !state.won && !this.rig.shot && state.color === state.level.goal.mask ? (opts.reducedMotion ? 0.7 : 0.6 + 0.4 * Math.sin(timeSec * 2.1)) : 0;
    this.herWindow.show(this.lady, this.statue);
    this.shared.uHer.value.set(fill, winGlow, calling, timeSec);
    this.shared.uGlassy.value.set(state.x - 8, state.perch || 0, state.glassy || 0, Math.max(0.35, winGlow));
    this.shared.uHerCol.value.copy(lightColor(state.color));
    const failDim = cutscene && cutscene.type === 'fail' ? clamp(1 - cutscene.time * 0.45, 0.14, 1) : 1;
    this.shared.uFlags.value.set(opts.boldMotifs ? 1 : 0, opts.debug ? 1 : 0, winGlow, failDim);

    this.statue.update(state, dtSec, opts.reducedMotion);
    this.particles.update(dtSec, state, opts.reducedMotion);
    this.updateLights(state, timeSec, winGlow, failDim);
    this.materials.flame.uniforms.uTime.value = timeSec;
    this.materials.flame.uniforms.uStill.value = opts.reducedMotion ? 1 : 0;

    this.drawShadow(state);
    this.post.depthAndAO(this.scene, this.camera, this.statue.skins);
    this.drawReflection();
    this.camera.layers.enable(LAYER_CLEAR);
    this.gl.setRenderTarget(this.post.scene);
    this.gl.clear();
    this.gl.render(this.scene, this.camera);
    const shot = this.rig.shot, danger = this.rig.inHead ? clamp(state.dangerTime / GRACE_TIME, 0, 1) : 0;
    this.post.finish(timeSec, 1.12 * fade, opts.reducedMotion ? 0 : 0.014, {
      focus: shot && shot.focus ? this.camera.position.distanceTo(this.focusAt.fromArray(shot.focus)) : 0,
      aperture: shot ? shot.aperture || 0 : 0,
      danger, dangerCol: lightColor(state.color),
    });
    this.frame++;
  }

  /* For tests: the light bits the floor shader sees, row by row. Returns masks. */
  probeFloor(w = 320, h = 180) {
    const rt = new THREE.WebGLRenderTarget(w, h, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    const cam = new THREE.OrthographicCamera(-8, 8, 4.5, -4.5, 0.1, 20);
    cam.position.set(0, 10, 4.5); cam.up.set(0, 0, -1); cam.lookAt(0, 0, 4.5);
    const s = new THREE.Scene(), mesh = this.floor.clone();
    s.add(mesh);
    this.floorMat.uniforms.uProbe.value = 1;
    this.gl.setRenderTarget(rt); this.gl.clear(); this.gl.render(s, cam);
    const px = new Uint8Array(w * h * 4);
    this.gl.readRenderTargetPixels(rt, 0, 0, w, h, px);
    this.floorMat.uniforms.uProbe.value = 0;
    rt.dispose();
    return { w, h, mask: (i, j) => { const k = ((h - 1 - j) * w + i) * 4; return (px[k] > 127 ? 4 : 0) | (px[k + 1] > 127 ? 2 : 0) | (px[k + 2] > 127 ? 1 : 0); } };
  }
}
