'use strict';

/* Everything that changes from level to level: windows, the hanging screens in
 * their half-built wall, lamps, kilns and the empty roundel. */

const LAMP_Y = 3.1;         // the ring of the chandeliers

/* A wrought-iron crown of candles: a riveted hoop with eight lights, a smaller
 * one above it with four, and chains up to the vault. */
function hangChandelier(b, M, wicks, x, z, seed) {
  const R = 0.46, r = 0.215, y = LAMP_Y, y2 = y + 0.34, top = y + 0.98;
  const hoop = (rad, h) => lathe([[rad, -h], [rad + 0.007, -h], [rad + 0.010, -h * 0.72], [rad + 0.005, -h * 0.6], [rad + 0.005, h * 0.6], [rad + 0.010, h * 0.72], [rad + 0.007, h], [rad, h], [rad - 0.004, 0], [rad, -h]], 64);
  const pan = lathe([[0.0001, -0.018], [0.016, -0.014], [0.022, -0.002], [0.050, 0.004], [0.057, 0.014], [0.053, 0.014], [0.026, 0.006], [0.0001, 0.006]], 20);
  const leaf = new THREE.Shape([[0, 0], [0.016, 0.016], [0.034, 0.030], [0.022, 0.044], [0.012, 0.040], [0, 0.074], [-0.012, 0.040], [-0.022, 0.044], [-0.034, 0.030], [-0.016, 0.016]].map(p => new THREE.Vector2(...p)));
  const lily = new THREE.ExtrudeGeometry(leaf, { depth: 0.004, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.003, bevelSegments: 1 });
  const link = new THREE.TorusGeometry(0.017, 0.0042, 6, 12);
  link.scale(0.72, 1.35, 1);
  const chain = (from, to) => {
    const d = to.clone().sub(from), n = Math.max(1, Math.round(d.length() / 0.036)), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()), turn = new THREE.Matrix4().makeRotationFromQuaternion(q);
    for (let i = 0; i <= n; i++) {
      const p = from.clone().addScaledVector(d, i / n), g = link.clone().rotateY(i % 2 ? Math.PI / 2 : 0).applyMatrix4(turn);
      b.add(M.iron, g, p.x, p.y, p.z);
    }
  };
  const light = (px, py, pz, size, s) => {
    const h = 0.105 + 0.045 * ((s * 0.618) % 1);
    b.add(M.iron, pan, px, py, pz);
    b.add(M.wax, candleGeometry(0.0165 * size, h, s + 3), px, py + 0.006, pz);
    b.add(M.wick, new THREE.CylinderGeometry(0.0018, 0.0018, 0.018, 5), px, py + h + 0.006, pz);
    wicks.push([px, py + h + 0.014, pz, 0.029 * size]);
  };

  b.add(M.iron, hoop(R, 0.034), x, y, z);
  b.add(M.iron, hoop(r, 0.022), x, y2, z);
  b.add(M.iron, new THREE.TorusGeometry(0.030, 0.007, 8, 20), x, top, z);
  b.add(M.gold, new THREE.SphereGeometry(0.026, 16, 12), x, top - 0.045, z);
  const V = (rad, a, h) => new THREE.Vector3(x + Math.cos(a) * rad, h, z + Math.sin(a) * rad);
  for (let i = 0; i < 8; i++) {
    const a = (i + 0.5) / 8 * Math.PI * 2, p = V(R + 0.018, a, y + 0.052);
    light(p.x, p.y, p.z, 1.1, seed * 11 + i);
    const m = V(R + 0.004, i / 8 * Math.PI * 2, y + 0.030);
    b.add(M.gold, lily, m.x, m.y, m.z, 0, Math.PI / 2 - i / 8 * Math.PI * 2);
    const o = V(R + 0.011, a, y);
    b.add(M.gold, new THREE.SphereGeometry(0.010, 10, 8), o.x, o.y, o.z);
  }
  for (let i = 0; i < 4; i++) {
    const a = i / 4 * Math.PI * 2, p = V(r + 0.012, a + Math.PI / 4, y2 + 0.036);
    light(p.x, p.y, p.z, 0.95, seed * 7 + i + 40);
    // An S of iron between the two hoops, and the chain that carries both
    b.add(M.iron, tubeThrough([V(R, a, y + 0.02), V(R * 0.86, a, y + 0.13), V(r * 1.75, a, y + 0.14), V(r * 1.42, a, y + 0.25), V(r, a, y2)], 0.0075, 22, 6));
    chain(V(r, a, y2 + 0.02), V(0.030, a, top - 0.01));
  }
  // A cross of iron through the lower hoop
  for (const a of [0, Math.PI / 2]) b.add(M.iron, chamferBox(R * 2, 0.014, 0.012, 0.003), x, y - 0.012, z, 0, a);
  chain(new THREE.Vector3(x, top + 0.03, z), new THREE.Vector3(x, y + 1.75, z));
  b.add(M.iron, new THREE.CylinderGeometry(0.006, 0.006, 5.8, 6), x, y + 1.75 + 2.9, z);
}

function buildLevelSet(group, level, baked, M, shared) {
  const b = new GeometryBatch();
  const out = { kilns: [], disposables: [] };
  const own = m => { out.disposables.push(m); return m; };

  // Great windows
  const wall = level.panels[0];
  if (wall) {
    const boxes = wall.regions.map(r => polyBounds(r.poly)).sort((p, q) => p.minU - q.minU);
    let gap = 0.60;
    for (let i = 1; i < boxes.length; i++) gap = Math.min(gap, boxes[i].minU - boxes[i - 1].maxU);
    const w = gap / 2 - 0.004;
    for (const reg of wall.regions) {
      const shape = new THREE.Shape(reg.poly.map(([u, z]) => new THREE.Vector2(u - 8, z)));
      group.add(new THREE.Mesh(new THREE.ShapeGeometry(shape), own(litShader(WINDOW_FS, shared, { uGlassCol: { value: lightColor(reg.mask) } }))));
      const at = reg.poly.map(([u, z]) => [u - 8, z]);
      b.add(M.dressed, mouldingRing(at, 0.0, w * 0.40, 0.11), 0, 0, -0.02);
      b.add(M.dressed, mouldingRing(at, w * 0.40, w * 0.74, 0.20), 0, 0, -0.02);
      b.add(M.dressed, mouldingRing(at, w * 0.74, w, 0.28), 0, 0, -0.02);

      // Stone mullions and a small oculus, standing in front of the glass
      const bb = polyBounds(reg.poly), wide = bb.maxU - bb.minU, lights = Math.max(1, Math.round(wide / 1.45));
      const top = bb.maxZ - 1.05;
      for (let i = 1; i < lights; i++)
        b.add(M.dressed, chamferBox(0.075, top - bb.minZ, 0.13, 0.028), bb.minU - 8 + wide * i / lights, (top + bb.minZ) / 2, 0.055);
      const lw = wide / lights / 2;
      for (let i = 0; i < lights; i++) {
        const c = bb.minU - 8 + wide * (i + 0.5) / lights, pts = [];
        for (let k = -8; k <= 8; k++) pts.push(new THREE.Vector3(c + lw * k / 8, top - 0.42 + 0.42 * pointedArch(Math.abs(k / 8)), 0.05));
        if (lights > 1) b.add(M.dressed, tubeThrough(pts, 0.032, 24, 8));
      }
    }
  }

  // Empty roundel
  const ro = getRoundelPos(level);
  const rose = new THREE.Mesh(new THREE.CircleGeometry(ro.r + 0.02, 48), own(litShader(ROSE_FS, shared, {
    uRose: { value: new THREE.Vector3(ro.x, ro.z, ro.r) },
    uRoseCol: { value: lightColor(level.goal.mask) },
  })));
  rose.position.set(ro.x - 8, ro.z, 0.005);
  group.add(rose);
  for (const [r, t, z] of [[0.05, 0.055, 0.03], [0.14, 0.060, 0.09], [0.235, 0.050, 0.05]])
    b.add(M.dressed, new THREE.TorusGeometry(ro.r + r, t, 12, 56), ro.x - 8, ro.z, z);

  // Screens
  const screen = level.panels[1];
  if (screen) screen.regions.forEach((reg, i) => {
    const bb = polyBounds(reg.poly), py = screen.y;
    const w = bb.maxU - bb.minU, h = bb.maxZ - bb.minZ, cx = (bb.minU + bb.maxU) / 2 - 8, cy = (bb.minZ + bb.maxZ) / 2;
    const L = bb.minU - 8, R = bb.maxU - 8;
    const col = lightColor(reg.mask);
    for (const add of [0, 1]) {
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(w, h), own(litShader(SCREEN_FS, shared, {
        tPane: { value: baked[1].glass.texture }, uPaneCol: { value: col }, uAdd: { value: add },
      }, {
        transparent: true, depthWrite: false, side: THREE.DoubleSide,
        blending: add ? THREE.AdditiveBlending : THREE.MultiplyBlending,
      })));
      pane.position.set(cx, cy, py);
      pane.renderOrder = 1 + add;
      pane.layers.set(LAYER_CLEAR);
      group.add(pane);
    }

    // Frame: stone sill, oak head and posts
    b.add(M.dressed, chamferBox(w + 0.50, 0.14, 0.36, 0.02), cx, bb.minZ - 0.07, py);
    b.add(M.pine, chamferBox(w + 0.24, 0.10, 0.14, 0.012), cx, bb.maxZ + 0.05, py);
    b.add(M.pine, chamferBox(0.10, h, 0.13, 0.012), L - 0.05, cy, py);
    b.add(M.pine, chamferBox(0.10, h, 0.13, 0.012), R + 0.05, cy, py);

    // The wall being raised under it. Courses are uneven on purpose.
    let seed = 7 + i * 31;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const courses = 8, ch = (bb.minZ - 0.14) / courses;
    for (let row = 0; row < courses; row++) {
      const span = (courses - 1 - row) * 0.06 + 0.16;
      let x = L - span + (row % 2) * 0.16;
      while (x < R + span - 0.12) {
        const len = Math.min(0.36 + rnd() * 0.16, R + span - x);
        const mat = rnd() > 0.55 ? M.cutStone : M.brick;
        b.add(mat, chamferBox(len - 0.012, ch - 0.012, 0.25 + rnd() * 0.02, 0.014), x + len / 2, (row + 0.5) * ch, py + (rnd() - 0.5) * 0.018, 0, (rnd() - 0.5) * 0.03);
        x += len;
      }
      b.add(M.cutStone, new THREE.BoxGeometry(R - L + span * 1.6, ch, 0.20), cx, (row + 0.5) * ch, py);
    }
    const inner = i < screen.regions.length - 1 && screen.regions[i + 1];
    for (const side of [-1, 1]) {
      const n = side < 0 ? 5 + (i % 2) * 3 : 8 - (i % 2) * 3;
      if (side > 0 && inner) continue;                      // neighbours share a jamb
      for (let c = 0; c < n; c++) {
        const len = 0.30 + (c % 2) * 0.12;
        b.add(c % 3 ? M.cutStone : M.brick, chamferBox(len, 0.19, 0.24, 0.014),
          (side < 0 ? L - 0.10 - len / 2 : R + 0.10 + len / 2), bb.minZ + 0.10 + c * 0.198, py + (rnd() - 0.5) * 0.02, 0, (rnd() - 0.5) * 0.05);
      }
    }
    // Mason's trestle and a few loose bricks
    const out_ = i % 2 === 0 && screen.regions.length > 1 ? (screen.regions[0].poly[0][0] > screen.regions[1].poly[0][0] ? 1 : -1) : -1;
    const sx = out_ > 0 ? R + 0.62 : L - 0.62, ph = bb.minZ + 1.5;
    for (const dx of [-0.26, 0.26]) for (const dz of [-0.20, 0.20])
      b.add(M.pine, new THREE.CylinderGeometry(0.026, 0.030, ph, 8), sx + dx, ph / 2, py + dz);
    b.add(M.pine, chamferBox(0.72, 0.045, 0.24, 0.008), sx, bb.minZ + 0.02, py - 0.10);
    b.add(M.pine, chamferBox(0.72, 0.045, 0.24, 0.008), sx, bb.minZ + 0.02, py + 0.15);
    for (let k = 0; k < 7; k++) {
      const level_ = k < 3 ? 0 : (k < 5 ? 1 : 0);
      const bx = k < 5 ? sx + ((k % 3) - 1) * 0.17 : cx + (k - 5.5) * w * 0.5;
      b.add(k % 2 ? M.brick : M.cutStone, chamferBox(0.30, 0.12, 0.15, 0.012), bx, 0.06 + level_ * 0.12, py + (k < 5 ? 0.36 : 0.30), 0, (rnd() - 0.5) * 1.1);
    }
  });

  // Chandeliers: each white circle on the floor has one hanging over it
  const wicks = [];
  level.candles.forEach((c, i) => hangChandelier(b, M, wicks, c.x - 8, c.y, i));
  if (wicks.length) {
    const flames = flameMesh(wicks, M.flame);
    group.add(flames);
    out.disposables.push(flames.geometry);
  }

  // Kilns: a brass brazier with a lump of molten glass
  const bowl = lathe([[0.17, 0.0], [0.17, 0.02], [0.06, 0.05], [0.045, 0.10], [0.07, 0.13], [0.17, 0.18], [0.215, 0.25], [0.20, 0.25], [0.15, 0.19], [0.0001, 0.17]], 28);
  level.kilns.forEach(k => {
    b.add(M.brass, bowl, k.x - 8, 0, k.y);
    const c = lightColor(k.mask);
    const mat = own(glowMaterial(c.r * 2.4 + 0.12, c.g * 2.4 + 0.12, c.b * 2.4 + 0.12, 1.4));
    const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.13, 1), mat);
    core.position.set(k.x - 8, 0.27, k.y);
    group.add(core);
    out.kilns.push({ core, x: k.x - 8, z: k.y, color: c });
  });

  b.build(group).forEach(m => out.disposables.push(m.geometry));
  return out;
}
