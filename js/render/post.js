'use strict';

/* Draw the scene with one material for everything. A material that replaces all others
 * cannot bend with bones, so a boned figure is left out and then drawn on its own. */
function drawPlain(gl, scene, camera, plain, boned, skins) {
  const seen = skins.filter(m => m.layers.test(camera.layers));
  seen.forEach(m => { m.visible = false; });
  scene.overrideMaterial = plain;
  gl.render(scene, camera);
  if (seen.length) {
    const mask = camera.layers.mask, clear = gl.autoClear;
    seen.forEach(m => { m.visible = true; });
    scene.overrideMaterial = boned;
    camera.layers.set(LAYER_BONES); gl.autoClear = false;
    gl.render(scene, camera);
    camera.layers.mask = mask; gl.autoClear = clear;
  }
  scene.overrideMaterial = null;
}

/* Render targets and the order they are filled in. */
class PostPipeline {
  constructor(gl, shared) {
    this.gl = gl;
    this.shared = shared;
    const v2 = () => ({ value: new THREE.Vector2() }), tex = () => ({ value: null }), mat = () => ({ value: new THREE.Matrix4() });
    this.camUniforms = { tDepth: tex(), uInvProj: mat(), uProj: mat(), uCamWorld: mat() };
    const P = SHADER_PRECISION, C = this.camUniforms;
    this.ao = new FullscreenPass(P + AO_FS, { ...C, tNormal: tex() });
    this.blur = new FullscreenPass(P + BLUR_FS, { ...C, tSrc: tex(), uStep: v2() });
    this.shafts = new FullscreenPass(P + SHAFTS_FS, { ...shared, ...C, uDensity: { value: 0.05 } });
    this.down = new FullscreenPass(DOWN_FS, { tSrc: tex(), uTexel: v2(), uFirst: { value: 0 } });
    this.up = new FullscreenPass(UP_FS, { tSrc: tex(), uTexel: v2(), uGain: { value: 1 } }, {
      transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
    });
    this.grade = new FullscreenPass(GRADE_FS, {
      tScene: tex(), tShafts: tex(), tBloom: tex(), uExposure: { value: 1 }, uBloom: { value: 0.06 },
      uGrain: { value: 0.02 }, uTime: { value: 0 }, uRes: v2(),
      tLens: tex(), uLens: { value: 0 }, uCrack: { value: new THREE.Vector4() },
    });
    this.lens = new FullscreenPass(P + LENS_FS, { ...C, tScene: tex(), uFocus: { value: 5 }, uAperture: { value: 0 }, uTexel: v2() });
    this.normals = new THREE.MeshNormalMaterial({ side: THREE.DoubleSide });
    this.normalsBoned = new THREE.MeshNormalMaterial({ side: THREE.DoubleSide, skinning: true });
    this.targets = [];
  }

  target(w, h, opts = {}) {
    const { samples, ...rest } = opts;
    const o = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, ...rest };
    w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h));
    const Multi = THREE.WebGLMultisampleRenderTarget;
    const rt = samples && this.gl.capabilities.isWebGL2 ? new Multi(w, h, o) : new THREE.WebGLRenderTarget(w, h, o);
    if (samples) rt.samples = samples;
    this.targets.push(rt);
    return rt;
  }

  resize(w, h) {
    this.targets.forEach(t => { if (t.depthTexture) t.depthTexture.dispose(); t.dispose(); });
    this.targets = [];
    const hw = w / 2, hh = h / 2;
    this.scene = this.target(w, h, { samples: ON_PHONE ? 2 : 4, depthBuffer: true });
    this.pre = this.target(hw, hh, { type: THREE.UnsignedByteType, depthBuffer: true, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    this.pre.depthTexture = new THREE.DepthTexture(this.pre.width, this.pre.height, THREE.UnsignedIntType);
    this.pre.depthTexture.minFilter = this.pre.depthTexture.magFilter = THREE.NearestFilter;
    const soft = ON_PHONE ? 0.3 : 0.4;                 // shafts and reflections are blurred anyway
    this.half = [0, 1].map(() => this.target(w * soft, h * soft));
    this.aoRT = this.target(hw, hh, { type: THREE.UnsignedByteType });
    this.aoTmp = this.target(hw, hh, { type: THREE.UnsignedByteType });
    this.reflect = this.target(w * soft, h * soft, { depthBuffer: true, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    this.lensRT = this.target(hw, hh);
    this.chain = [];
    for (let i = 0, cw = hw, ch = hh; i < 6 && ch > 8; i++, cw /= 2, ch /= 2) this.chain.push(this.target(cw, ch));
    this.shared.tAO.value = this.aoRT.texture;
    this.shared.uInvRes.value.set(1 / w, 1 / h);
    this.grade.uniforms.uRes.value.set(w, h);
  }

  setCamera(camera) {
    const c = this.camUniforms;
    c.tDepth.value = this.pre.depthTexture;
    c.uProj.value.copy(camera.projectionMatrix);
    c.uInvProj.value.copy(camera.projectionMatrixInverse);
    c.uCamWorld.value.copy(camera.matrixWorld);
    this.shafts.camera.position.copy(camera.position);   // the shader reads cameraPosition
    this.shafts.camera.updateMatrixWorld();
  }

  blurPair(src, tmp) {
    const u = this.blur.uniforms;
    u.tSrc.value = src.texture; u.uStep.value.set(1 / src.width, 0); this.blur.render(this.gl, tmp);
    u.tSrc.value = tmp.texture; u.uStep.value.set(0, 1 / src.height); this.blur.render(this.gl, src);
  }

  depthAndAO(scene, camera, skins) {
    camera.layers.set(0);
    this.gl.setRenderTarget(this.pre);
    this.gl.clear();
    drawPlain(this.gl, scene, camera, this.normals, this.normalsBoned, skins);
    this.setCamera(camera);
    this.ao.uniforms.tNormal.value = this.pre.texture;
    this.ao.render(this.gl, this.aoRT);
    this.blurPair(this.aoRT, this.aoTmp);
  }

  finish(time, exposure, grain, { focus, aperture, danger, dangerCol }) {
    const gl = this.gl;
    const sharp = !(focus && aperture);
    this.grade.uniforms.uLens.value = sharp ? 0 : 1;
    this.grade.uniforms.uCrack.value.set(dangerCol.r, dangerCol.g, dangerCol.b, danger);
    if (!sharp) {
      const l = this.lens.uniforms;
      l.tScene.value = this.scene.texture; l.uFocus.value = focus; l.uAperture.value = aperture;
      l.uTexel.value.set(1 / this.lensRT.width, 1 / this.lensRT.height).multiplyScalar(this.lensRT.height / 450);
      this.lens.render(gl, this.lensRT);
      this.grade.uniforms.tLens.value = this.lensRT.texture;
    }
    this.shafts.render(gl, this.half[0]);
    this.blurPair(this.half[0], this.half[1]);

    let src = this.scene;
    const d = this.down.uniforms;
    this.chain.forEach((rt, i) => {
      d.tSrc.value = src.texture; d.uTexel.value.set(1 / src.width, 1 / src.height); d.uFirst.value = i ? 0 : 1;
      this.down.render(gl, rt); src = rt;
    });
    const u = this.up.uniforms, auto = gl.autoClear;
    gl.autoClear = false;
    for (let i = this.chain.length - 1; i > 0; i--) {
      const s = this.chain[i];
      u.tSrc.value = s.texture; u.uTexel.value.set(1 / s.width, 1 / s.height); u.uGain.value = 0.9;
      this.up.render(gl, this.chain[i - 1]);
    }
    gl.autoClear = auto;

    const g = this.grade.uniforms;
    g.tScene.value = this.scene.texture; g.tShafts.value = this.half[0].texture; g.tBloom.value = this.chain[0].texture;
    g.uExposure.value = exposure; g.uTime.value = time % 97; g.uGrain.value = grain;
    this.grade.render(gl, null);
  }
}
