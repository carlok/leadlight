'use strict';

/* Cuts the figure's picture for her own window. Made once for each lady, from her resting pose. */
class HerWindow {
  constructor(gl, shared) {
    this.gl = gl;
    this.shared = shared;
    this.made = {};
  }

  /* Show the picture of this statue. False while her textures are still arriving. */
  show(id, statue) {
    if (this.now === id) return true;
    if (!statue.painted) return false;
    this.made[id] = this.made[id] || this.cut(statue);
    this.shared.tHerCol.value = this.made[id][0].texture;
    this.shared.tHerLead.value = this.made[id][1].texture;
    this.now = id;
    return true;
  }

  cut(statue) {
    const gl = this.gl, size = 1024, body = statue.bodyGroup, { root } = statue, home = root.parent;
    const raw = new THREE.WebGLRenderTarget(size, size, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    const camera = new THREE.OrthographicCamera(-HER.W / 2, HER.W / 2, HER.H - HER.DOWN, -HER.DOWN, 0.1, 8);
    camera.position.z = 4;
    camera.layers.enableAll();

    root.position.set(0, 0, 0); root.rotation.set(0, 0, 0); root.scale.set(1, 1, 1);
    const seen = [root.visible, body.visible];
    root.visible = body.visible = true;
    statue.pose({ stride: 0, walk: 0, time: 0, still: true, dt: 0 });
    const scene = new THREE.Scene(), kept = [], flat = new Map();
    scene.add(root);
    body.traverse(o => {
      if (!o.isMesh) return;
      if (!flat.has(o.material)) flat.set(o.material, statue.flatten(o.material));
      kept.push([o, o.material]);
      o.material = flat.get(o.material);
    });
    gl.setRenderTarget(raw);
    gl.setClearColor(0x000000, 0);
    gl.clear();
    gl.render(scene, camera);
    gl.setClearColor(0x000000, 1);
    kept.forEach(([o, m]) => { o.material = m; });
    flat.forEach(m => m.dispose());
    [root.visible, body.visible] = seen;
    if (home) home.add(root);

    const pass = new FullscreenPass(HER_BAKE_FS, { tRaw: { value: raw.texture }, uOut: { value: 0 } });
    const maps = [0, 1].map(out => {
      const rt = makeBakeTarget(size, size, gl);
      pass.uniforms.uOut.value = out;
      pass.render(gl, rt);
      return rt;
    });
    pass.dispose(); raw.dispose();
    gl.setRenderTarget(null);
    return maps;
  }
}

/* One part of a figure as flat paint for that picture */
function flatPane(pane, tone, { paint = {}, map = null, skinning = false } = {}) {
  return new THREE.ShaderMaterial({
    vertexShader: HER_RAW_VS, fragmentShader: `precision highp float;\n${HER_RAW_FS(paint)}`, side: THREE.DoubleSide, skinning,
    uniforms: { uPane: { value: pane }, uTone: { value: new THREE.Color(...tone) }, tColor: { value: map } },
  });
}

/* The stone round it, the ledge she steps down to, and the glass */
function buildHerWindow(group, batch, level, M, shared, own) {
  const w = herWindow(level), x = w.x - 8;
  const outline = archOutline(w.half, w.feet, w.spring, w.top, 14).map(([u, y]) => [u + x, y]);
  const shape = new THREE.Shape(outline.map(p => new THREE.Vector2(...p)));
  group.add(new THREE.Mesh(new THREE.ShapeGeometry(shape), own(litShader(HER_FS, shared, {
    uHerWin: { value: new THREE.Vector4(x, w.feet, w.half, w.spring - w.feet) }, uHerTop: { value: w.top - w.feet },
    uGoalCol: { value: lightColor(level.goal.mask) },
  }))));
  for (const [a, b, d] of [[0, 0.070, 0.10], [0.070, 0.130, 0.18], [0.130, 0.185, 0.25]]) batch.add(M.dressed, mouldingRing(outline, a, b, d), 0, 0, -0.02);
  for (const [wide, high, deep, y] of [[1.56, 0.10, 0.60, -0.05], [1.44, 0.06, 0.50, -0.13], [1.10, 0.11, 0.36, -0.215], [0.74, 0.12, 0.22, -0.33], [0.36, 0.12, 0.12, -0.45]])
    batch.add(M.dressed, chamferBox(wide, high, deep, 0.02), x, w.feet + y, deep / 2 - 0.02);
}
