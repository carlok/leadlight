'use strict';

/* Dust in the beams, sparks and bursts. */

const PARTICLE_VS = `
attribute vec3 aCol;
attribute float aSize;
attribute float aAlpha;
varying vec3 vCol;
varying float vAlpha;
uniform float uScale;
void main() {
  vCol = aCol; vAlpha = aAlpha;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = max(1.5, aSize * uScale / max(1.0, -mv.z));
  gl_Position = projectionMatrix * mv;
}`;

const PARTICLE_FS = `
precision highp float;
varying vec3 vCol;
varying float vAlpha;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  float a = exp(-d * d * 4.5) * smoothstep(1.0, 0.8, d);
  gl_FragColor = vec4(vCol * vAlpha * a, 1.0);
}`;

const MAX_PARTICLES = 420;
const MOTES = 300;

class Particles {
  constructor(scene) {
    this.motes = Array.from({ length: MOTES }, () => ({
      x: Math.random() * 16, y: 0.3 + Math.random() * 8.4, z: 0.1 + Math.random() * 5.3,
      vx: (Math.random() - 0.5) * 0.07, vz: -0.02 + Math.random() * 0.06,
      size: 0.5 + Math.random() ** 3 * 1.3, phase: Math.random() * 6.28,
    }));
    this.sparks = [];
    this.trailAcc = 0;
    const attr = n => new THREE.BufferAttribute(new Float32Array(MAX_PARTICLES * n), n);
    const g = this.geom = new THREE.BufferGeometry();
    g.setAttribute('position', attr(3));
    g.setAttribute('aCol', attr(3));
    g.setAttribute('aSize', attr(1));
    g.setAttribute('aAlpha', attr(1));
    this.mat = new THREE.ShaderMaterial({
      vertexShader: PARTICLE_VS, fragmentShader: PARTICLE_FS,
      transparent: true, depthWrite: false, blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      uniforms: { uScale: { value: 40 } },
    });
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
    this.points.layers.set(LAYER_CLEAR);
    scene.add(this.points);
  }

  spark(p) { if (this.sparks.length < MAX_PARTICLES - MOTES - 4) this.sparks.push(p); }

  burst(wx, wy, wz, mask, n, speed = 1.9) {
    const c = lightColor(mask);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, sp = (0.35 + Math.random() * 0.85) * speed;
      this.spark({
        x: wx + (Math.random() - 0.5) * 0.25, y: wy + Math.random() * 0.45, z: wz + (Math.random() - 0.5) * 0.25,
        vx: Math.cos(a) * sp, vy: 0.7 + Math.random() * 1.4, vz: Math.sin(a) * sp, g: -3.2,
        r: c.r * 5 + 0.3, gr: c.g * 5 + 0.3, b: c.b * 5 + 0.3,
        size: 0.8 + Math.random() * 0.9, life: 0.55 + Math.random() * 0.65, maxLife: 1.2,
      });
    }
  }

  update(dt, state, reducedMotion) {
    const lvl = state.level, s = sun(state.t);
    const tanAz = Math.tan(s.az), k = Math.tan(s.el) / Math.cos(s.az);

    if (!reducedMotion && lvl.kilns.length && Math.random() < dt * 9) {
      const q = lvl.kilns[Math.floor(Math.random() * lvl.kilns.length)], c = lightColor(q.mask);
      this.spark({
        x: q.x - 8 + (Math.random() - 0.5) * 0.2, y: 0.3, z: q.y + (Math.random() - 0.5) * 0.2,
        vx: (Math.random() - 0.5) * 0.16, vy: 0.5 + Math.random() * 0.5, vz: (Math.random() - 0.5) * 0.16, g: 0,
        r: c.r * 4 + 0.4, gr: c.g * 4 + 0.2, b: c.b * 4 + 0.1, size: 0.55 + Math.random() * 0.4,
        life: 0.6 + Math.random() * 0.6, maxLife: 1.2,
      });
    }
    if (state.moving && !reducedMotion && state.shatterTime <= 0 && !state.won && !state.sunsetFailed) {
      this.trailAcc += dt;
      if (this.trailAcc > 0.12) {
        this.trailAcc = 0;
        const c = lightColor(state.color);
        this.spark({
          x: state.x - 8 + (Math.random() - 0.5) * 0.2, y: 0.1 + state.jumpHeight + Math.random() * 0.3, z: state.y + (Math.random() - 0.5) * 0.2,
          vx: (Math.random() - 0.5) * 0.1, vy: 0.15 + Math.random() * 0.15, vz: (Math.random() - 0.5) * 0.1, g: 0,
          r: c.r * 1.6, gr: c.g * 1.6, b: c.b * 1.6, size: 0.5 + Math.random() * 0.4, life: 0.6, maxLife: 0.6,
        });
      }
    }

    const { position, aCol, aSize, aAlpha } = this.geom.attributes;
    let n = 0;
    const put = (x, y, z, r, g, b, size, alpha) => {
      position.setXYZ(n, x, y, z); aCol.setXYZ(n, r, g, b); aSize.setX(n, size); aAlpha.setX(n, alpha); n++;
    };
    for (const m of this.motes) {
      m.phase += dt * 0.7;
      m.x = (m.x + (m.vx + Math.sin(m.phase) * 0.02) * dt + 16) % 16;
      m.z += m.vz * dt;
      if (m.z > 5.6) { m.z = 0.1; m.x = Math.random() * 16; m.y = 0.3 + Math.random() * 8.4; }
      let mask = 7;
      for (const p of lvl.panels) {
        const d = m.y - p.y;
        if (d <= 0) continue;
        const hit = p.regions.find(r => inPoly(r.poly, m.x + d * tanAz, m.z + d * k));
        mask &= hit ? hit.mask : (p.outside === 'clear' ? 7 : 0);
      }
      if (!mask) continue;
      const c = LIGHT_RGB[mask], tw = 0.55 + 0.45 * Math.sin(m.phase * 1.9);
      put(m.x - 8, m.z, m.y, c[0] * 2.2 + 0.05, c[1] * 2.2 + 0.05, c[2] * 2.2 + 0.05, m.size, 0.5 * tw * tw);
    }
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const p = this.sparks[i];
      p.life -= dt;
      if (p.life <= 0) { this.sparks.splice(i, 1); continue; }
      p.vy += p.g * dt;
      p.x += p.vx * dt; p.y = Math.max(0.02, p.y + p.vy * dt); p.z += p.vz * dt;
      const a = clamp(p.life / p.maxLife, 0, 1);
      put(p.x, p.y, p.z, p.r, p.gr, p.b, p.size * (0.5 + 0.5 * a), a);
    }
    this.geom.setDrawRange(0, n);
    for (const a of [position, aCol, aSize, aAlpha]) a.needsUpdate = true;
  }
}
