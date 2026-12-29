'use strict';

/* Everything that changes from level to level: windows, the stone screen with the
 * second layer of glass, lamps, furniture, kilns and her own window. */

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

/* The second layer of glass stands in a stone screen: slender columns carry a sill, the panes
 * stand on it between tall piers, and a row of lilies runs along the top. The screen is open
 * underneath, because sunlight that misses the glass there reaches the floor unchanged. */
function raiseScreen(b, M, regions, z) {
  const boxes = regions.map(r => polyBounds(r.poly)).sort((p, q) => p.minU - q.minU);
  const low = Math.min(...boxes.map(q => q.minZ)), high = Math.max(...boxes.map(q => q.maxZ));
  const RIM = 0.09, PIER = 0.075, sill = low - RIM, under = sill - 0.13, spring = under - 0.30;
  const flat = g => { const f = g.toNonIndexed(); f.computeVertexNormals(); return f; };
  const beam = (x0, x1, y, h, d) => b.add(M.dressed, chamferBox(x1 - x0, h, d, 0.014), (x0 + x1) / 2, y, z);
  const column = (x, r, y0, y1) => {
    const h = y1 - y0;
    b.add(M.dressed, lathe([[r * 1.75, 0], [r * 1.75, r * 0.7], [r * 1.35, r * 1.0], [r * 1.50, r * 1.3], [r * 1.08, r * 1.7], [r, r * 2.0],
      [r, h - r * 2.4], [r * 1.18, h - r * 2.2], [r * 1.02, h - r * 1.9], [r * 1.30, h - r * 1.0], [r * 1.70, h - r * 0.6], [r * 1.70, h]], 20), x, y0, z);
  };

  // Piers beside every pane; two neighbours share one
  const piers = [];
  for (const x of boxes.flatMap(q => [q.minU - 8 - RIM - PIER, q.maxU - 8 + RIM + PIER])) {
    if (piers.length && x - piers[piers.length - 1] < 0.3) piers[piers.length - 1] = (x + piers[piers.length - 1]) / 2;
    else piers.push(x);
  }
  const first = piers[0] - 0.15, last = piers[piers.length - 1] + 0.15;
  for (const x of piers) {
    column(x, PIER * 0.92, 0, under);
    column(x, PIER * 0.80, sill, high + RIM);
    b.add(M.dressed, chamferBox(0.17, 0.26, 0.17, 0.016), x, high + 0.31, z);
    b.add(M.dressed, chamferBox(0.21, 0.035, 0.21, 0.010), x, high + 0.455, z);
    b.add(M.dressed, flat(new THREE.CylinderGeometry(0.008, 0.112, 0.40, 4)), x, high + 0.67, z, 0, Math.PI / 4);
    b.add(M.gold, new THREE.SphereGeometry(0.026, 14, 10), x, high + 0.885, z);
  }
  beam(first, last, sill - 0.035, 0.07, 0.34);
  beam(first + 0.04, last - 0.04, sill - 0.10, 0.06, 0.25);
  beam(first, last, high + RIM + 0.03, 0.06, 0.28);
  beam(first + 0.04, last - 0.04, high + RIM + 0.075, 0.03, 0.20);

  // An arcade under the sill
  for (let i = 1; i < piers.length; i++) {
    const x0 = piers[i - 1], x1 = piers[i], n = Math.max(2, Math.round((x1 - x0) / 0.82)), bay = (x1 - x0) / n, w = bay / 2 - 0.045;
    const line = [[x0, spring]];
    for (let k = 0; k < n; k++) {
      const c = x0 + bay * (k + 0.5), arch = [];
      for (let j = -10; j <= 10; j++) arch.push([c + w * j / 10, spring + 0.255 * pointedArch(Math.abs(j / 10))]);
      line.push(...arch);
      for (const side of [-1, 1]) b.add(M.dressed, tubeThrough(arch.map(([x, y]) => new THREE.Vector3(x, y, side * 0.058)), 0.016, 24, 6), 0, 0, z);
      if (k) column(x0 + bay * k, 0.034, 0, spring);
    }
    line.push([x1, spring], [x1, under + 0.01], [x0, under + 0.01]);
    const web = new THREE.ExtrudeGeometry(new THREE.Shape(line.map(q => new THREE.Vector2(...q))), { depth: 0.09, bevelEnabled: true, bevelThickness: 0.010, bevelSize: 0.008, bevelSegments: 1, curveSegments: 1 });
    b.add(M.dressed, web, 0, 0, z - 0.045);
  }

  // A stone rim round each pane, and carved lilies along the top
  const leaf = [[0, 0], [0.016, 0.016], [0.034, 0.030], [0.022, 0.044], [0.012, 0.040], [0, 0.074], [-0.012, 0.040], [-0.022, 0.044], [-0.034, 0.030], [-0.016, 0.016]];
  const lily = new THREE.ExtrudeGeometry(new THREE.Shape(leaf.map(q => new THREE.Vector2(q[0] * 1.9, q[1] * 1.9))), { depth: 0.012, bevelEnabled: true, bevelThickness: 0.005, bevelSize: 0.004, bevelSegments: 1 });
  regions.forEach(r => {
    const at = r.poly.map(([u, y]) => [u - 8, y]), q = polyBounds(r.poly), wide = q.maxU - q.minU, n = Math.round(wide / 0.20);
    b.add(M.dressed, mouldingRing(at, 0, RIM * 0.5, 0.10), 0, 0, z - 0.05);
    b.add(M.dressed, mouldingRing(at, RIM * 0.5, RIM, 0.17), 0, 0, z - 0.085);
    for (let k = 0; k <= n; k++) {
      const mid = Math.abs(k - n / 2) < 0.6;
      b.add(M.dressed, lily, q.minU - 8 + wide * k / n, high + RIM + 0.088, z - 0.006, 0, 0, 0, mid ? 1.7 : 1);
    }
  });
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

  buildHerWindow(group, b, level, M, shared, own);

  // Screens
  const screen = level.panels[1];
  if (screen) screen.regions.forEach(reg => {
    const bb = polyBounds(reg.poly), w = bb.maxU - bb.minU, h = bb.maxZ - bb.minZ, col = lightColor(reg.mask);
    for (const add of [0, 1]) {
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(w, h), own(litShader(SCREEN_FS, shared, {
        tPane: { value: baked[1].glass.texture }, uPaneCol: { value: col }, uAdd: { value: add },
      }, {
        transparent: true, depthWrite: false, side: THREE.DoubleSide,
        blending: add ? THREE.AdditiveBlending : THREE.MultiplyBlending,
      })));
      pane.position.set((bb.minU + bb.maxU) / 2 - 8, (bb.minZ + bb.maxZ) / 2, screen.y);
      pane.renderOrder = 1 + add;
      pane.layers.set(LAYER_CLEAR);
      group.add(pane);
    }
  });
  if (screen) raiseScreen(b, M, screen.regions, screen.y);

  // Chandeliers: each white circle on the floor has one hanging over it
  const wicks = [];
  level.candles.forEach((c, i) => hangChandelier(b, M, wicks, c.x - 8, c.y, i));
  furnishLevel(b, M, wicks, level.things || []);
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
