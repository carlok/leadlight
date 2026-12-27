'use strict';

/* Runs a fragment shader over a full-screen triangle pair. */
class FullscreenPass {
  constructor(fragmentShader, uniforms, extra = {}) {
    this.material = new THREE.ShaderMaterial({
      vertexShader: QUAD_VS, fragmentShader: `precision highp float;\n${fragmentShader}`,
      uniforms, depthTest: false, depthWrite: false, ...extra,
    });
    this.scene = new THREE.Scene();
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material);
    quad.frustumCulled = false;
    this.scene.add(quad);
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.uniforms = this.material.uniforms;
  }
  render(gl, target) {
    gl.setRenderTarget(target);
    gl.render(this.scene, this.camera);
  }
  dispose() { this.material.dispose(); }
}

function makeBakeTarget(w, h, gl, repeat = false) {
  const wrap = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  return new THREE.WebGLRenderTarget(w, h, {
    format: THREE.RGBAFormat, type: THREE.UnsignedByteType,
    minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter,
    wrapS: wrap, wrapT: wrap, generateMipmaps: true, depthBuffer: false,
    anisotropy: Math.min(8, gl.capabilities.getMaxAnisotropy()),
  });
}

function bakeStone(gl) {
  const rt = makeBakeTarget(1024, 1024, gl, true);
  const pass = new FullscreenPass(BAKE_STONE_FS, {});
  pass.render(gl, rt);
  pass.dispose();
  return rt.texture;
}

function bakeFloor(gl) {
  const pass = new FullscreenPass(BAKE_FLOOR_FS, { uOut: { value: 0 } });
  const maps = [0, 1].map(out => {
    const rt = ON_PHONE ? makeBakeTarget(2048, 1152, gl) : makeBakeTarget(3072, 1728, gl);
    pass.uniforms.uOut.value = out;
    pass.render(gl, rt);
    return rt.texture;
  });
  pass.dispose();
  return { albedo: maps[0], relief: maps[1] };
}

const maskBits = m => new THREE.Vector3((m >> 2) & 1, (m >> 1) & 1, m & 1);

/* Region uniforms for up to two panels, shared by the floor and the baker. */
function makeRegionUniforms() {
  return {
    uPoly: { value: Array.from({ length: 2 * MAX_REGIONS * REGION_VERTS }, () => new THREE.Vector2()) },
    uRegBits: { value: Array.from({ length: 2 * MAX_REGIONS }, () => new THREE.Vector3()) },
    uRegOn: { value: new Array(2 * MAX_REGIONS).fill(0) },
    uPanelClear: { value: [0, 1] },
  };
}

function fillRegionUniforms(u, panels) {
  for (let p = 0; p < 2; p++) {
    const panel = panels[p];
    u.uPanelClear.value[p] = !panel ? 1 : (panel.outside === 'clear' ? 1 : 0);
    for (let r = 0; r < MAX_REGIONS; r++) {
      const reg = panel && panel.regions[r];
      const k = p * MAX_REGIONS + r;
      u.uRegOn.value[k] = reg ? 1 : 0;
      if (!reg) continue;
      if (reg.poly.length > REGION_VERTS) throw new Error(`Region has more than ${REGION_VERTS} corners`);
      u.uRegBits.value[k].copy(maskBits(reg.mask));
      for (let i = 0; i < REGION_VERTS; i++) {
        const [x, z] = reg.poly[Math.min(i, reg.poly.length - 1)];
        u.uPoly.value[k * REGION_VERTS + i].set(x, z);
      }
    }
  }
}

function polyBounds(poly) {
  const us = poly.map(v => v[0]), zs = poly.map(v => v[1]);
  return { minU: Math.min(...us), maxU: Math.max(...us), minZ: Math.min(...zs), maxZ: Math.max(...zs) };
}

class PanelBaker {
  constructor(gl) {
    this.gl = gl;
    this.pass = new FullscreenPass(BAKE_PANEL_FS, {
      ...makeRegionUniforms(),
      uOut: { value: 0 }, uSeed: { value: 0 }, uWall: { value: 1 },
      uBox: { value: Array.from({ length: MAX_REGIONS }, () => new THREE.Vector4()) },
    });
  }
  bake(panel) {
    const u = this.pass.uniforms;
    fillRegionUniforms(u, [panel]);
    panel.regions.forEach((r, i) => {
      const b = polyBounds(r.poly);
      u.uBox.value[i].set(b.minU, b.maxU, b.minZ, b.maxZ);
    });
    u.uSeed.value = Math.round(panel.y * 100);
    u.uWall.value = panel.y === 0 ? 1 : 0;
    const trans = makeBakeTarget(1024, 384, this.gl);
    const glass = makeBakeTarget(3072, 1152, this.gl);
    u.uOut.value = 0; this.pass.render(this.gl, trans);
    u.uOut.value = 1; this.pass.render(this.gl, glass);
    return { trans, glass, dispose() { trans.dispose(); glass.dispose(); } };
  }
}

function solidTexture(v) {
  const t = new THREE.DataTexture(new Uint8Array([v, v, v, 255]), 1, 1, THREE.RGBAFormat);
  t.needsUpdate = true;
  return t;
}
