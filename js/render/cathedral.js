'use strict';

/* The building around the playing floor. The floor is a dais two steps above the
 * nave, which marks where the walkable area ends without any drawn border. */

const NAVE = { half: 8.0, bay: 2.88, z0: 0.22, bays: 8, low: -0.32, spring: 7.0, crown: 10.6, end: 23.6 };
const SCONCES = [];
for (let i = 0; i < 3; i++) for (const side of [-1, 1]) SCONCES.push({ x: side * 7.50, y: 3.16, z: NAVE.z0 + NAVE.bay * (i + 0.5), side });

/* Height of the vault over the middle of a bay edge, its lowest line at this x. */
const vaultHeight = x => NAVE.spring + (NAVE.crown - NAVE.spring) * pointedArch(Math.min(1, Math.abs(x) / NAVE.half));

function buildCathedral(scene, M) {
  const b = new GeometryBatch(), top = new GeometryBatch();
  const { half, bay, z0, bays, low, spring, crown, end } = NAVE;
  const doorWicks = [];
  const pierZ = Array.from({ length: bays + 1 }, (_, i) => z0 + bay * i);

  // Nave paving and the steps up to the dais
  const paving = new THREE.PlaneGeometry(2 * half + 1.2, end - 9.0);
  b.add(M.paving, paving, 0, low, (end + 9.0) / 2, -Math.PI / 2);
  b.add(M.dressed, chamferBox(2 * half, 0.16, 0.46, 0.02), 0, low + 0.08, 9.17 + 0.2);
  b.add(M.dressed, chamferBox(2 * half, 0.17, 0.10, 0.02), 0, -0.087, 9.05);

  // Side walls: blind arcade below, blind lancets above
  for (const side of [-1, 1]) {
    const holes = [];
    for (let i = 0; i < bays; i++) {
      const c = bay * (i + 0.5);
      holes.push(archOutline(1.02, 0.75 - low, 3.9 - low, 5.3 - low, 12).map(([x, y]) => [x + c, y]));
      for (const o of [-0.46, 0.46]) holes.push(archOutline(0.27, 6.95 - low, 8.3 - low, 9.0 - low, 8).map(([x, y]) => [x + c + o, y]));
    }
    const wall = piercedWall(bay * bays, 11 - low, holes, 0.34);
    // Extrusion runs along +z; turn it so it faces into the nave
    if (side < 0) b.add(M.ashlar, wall, -half - 0.40, low, z0 + bay * bays, 0, Math.PI / 2);
    else b.add(M.ashlar, wall, half + 0.40, low, z0, 0, -Math.PI / 2);
    b.add(M.ashlar, new THREE.PlaneGeometry(bay * bays + 1, 11.4), side * (half + 0.36), 5.2, z0 + bay * bays / 2, 0, -side * Math.PI / 2);

    // String course and skirting
    for (const [y, r] of [[6.12, 0.085], [0.62, 0.06]])
      b.add(M.dressed, new THREE.CylinderGeometry(r, r, bay * bays, 8), side * (half - 0.02), y, z0 + bay * bays / 2, Math.PI / 2);
    b.add(M.dressed, chamferBox(0.22, 0.10, bay * bays, 0.02), side * (half - 0.03), 6.22, z0 + bay * bays / 2);
  }

  // Compound piers: a core and five shafts, moulded bases, bell capitals
  const shaft = (r, y0, y1) => lathe([
    [r * 1.75, y0], [r * 1.75, y0 + r * 0.5], [r * 1.35, y0 + r * 0.7], [r * 1.5, y0 + r * 1.1], [r * 1.05, y0 + r * 1.5], [r, y0 + r * 2.0],
    [r, 3.52], [r * 1.22, 3.56], [r * 1.22, 3.64], [r, 3.68],
    [r, y1 - r * 3.6], [r * 1.25, y1 - r * 3.4], [r * 1.02, y1 - r * 3.1], [r * 1.25, y1 - r * 1.6], [r * 1.95, y1 - r * 0.45], [r * 2.0, y1],
  ], 18);
  const core = shaft(0.21, 0.42, spring), thin = shaft(0.085, 0.42, spring);
  for (const cz of pierZ) {
    const foot = cz < 9.0 ? 0 : low;
    for (const side of [-1, 1]) {
      const x = side * (half - 0.05);
      b.add(M.dressed, core, x, 0, cz);
      for (const a of [-1.35, -0.7, 0, 0.7, 1.35]) b.add(M.dressed, thin, x - side * Math.cos(a) * 0.27, 0, cz + Math.sin(a) * 0.27);
      b.add(M.plinth, chamferBox(0.98, 0.30, 0.98, 0.03), x, foot + 0.15, cz);
      b.add(M.plinth, chamferBox(0.88, 0.18 - foot, 0.88, 0.03), x, foot + 0.30 + (0.18 - foot) / 2, cz);
      b.add(M.dressed, chamferBox(0.90, 0.13, 0.96, 0.03), x, spring + 0.06, cz);
    }
  }

  // Vault: two crossing pointed barrels per bay. Same profile both ways, so the
  // groins fall exactly on the diagonals and the ribs sit on them.
  const rise = crown - spring;
  const vaultY = (sx, sz) => spring + 0.1 + rise * Math.max(pointedArch(Math.abs(sx)), pointedArch(Math.abs(sz)));
  for (let i = 0; i < bays; i++) {
    const zc = pierZ[i] + bay / 2;
    const g = new THREE.PlaneGeometry(2, 2, 48, 20), p = g.attributes.position;
    for (let k = 0; k < p.count; k++) {
      const sx = p.getX(k), sz = p.getY(k);
      p.setXYZ(k, sx * half, vaultY(sx, sz), zc + sz * bay / 2);
    }
    g.computeVertexNormals();
    top.add(M.vault, g);
    for (const d of [-1, 1]) {
      const pts = [];
      for (let k = -12; k <= 12; k++) { const s = k / 12; pts.push(new THREE.Vector3(s * half, vaultY(s, s) - 0.05, zc + d * s * bay / 2)); }
      top.add(M.dressed, tubeThrough(pts, 0.085, 48));
    }
    top.add(M.gold, lathe([[0.0001, -0.10], [0.10, -0.09], [0.19, -0.03], [0.21, 0.04], [0.10, 0.10]], 16), 0, crown - 0.02, zc);
  }
  for (const cz of pierZ) {
    const pts = [];
    for (let k = -14; k <= 14; k++) { const s = k / 14; pts.push(new THREE.Vector3(s * half, spring + 0.02 + rise * pointedArch(Math.abs(s)), cz)); }
    top.add(M.dressed, tubeThrough(pts, 0.15, 56, 10));
    top.add(M.dressed, tubeThrough(pts.map(v => v.clone().setY(v.y - 0.12)), 0.075, 56, 8));
  }

  // North wall: plain ashlar behind the windows, a gallery of little arches above
  b.add(M.ashlar, new THREE.PlaneGeometry(2 * half + 1, 11.5), 0, 5.6, -0.03);
  const galleryHoles = [];
  const n = 20, step = 2 * half / n;
  for (let i = 0; i < n; i++) galleryHoles.push(archOutline(step * 0.34, 0.16, 1.0, 1.42, 8).map(([x, y]) => [x + step * (i + 0.5), y]));
  b.add(M.dressed, piercedWall(2 * half, 1.72, galleryHoles, 0.20), -half, 6.30, 0.0);
  const colonnette = lathe([[0.055, 0], [0.055, 0.04], [0.036, 0.07], [0.030, 0.10], [0.030, 0.74], [0.044, 0.77], [0.036, 0.80], [0.062, 0.88], [0.062, 0.92]], 12);
  for (let i = 0; i <= n; i++) b.add(M.dressed, colonnette, -half + step * i, 6.44, 0.27);
  for (const [y, h, d] of [[6.24, 0.12, 0.42], [6.14, 0.08, 0.30], [8.10, 0.12, 0.40], [0.90, 0.09, 0.20]])
    b.add(M.dressed, chamferBox(2 * half, h, d, 0.025), 0, y, d / 2 - 0.03);
  b.add(M.plinth, chamferBox(2 * half, 0.26, 0.20, 0.03), 0, 0.13, 0.06);

  // The entrance wall at the far end: a stepped portal, oak doors, a dark rose above
  const face = end - 0.05, portal = archOutline(1.55, 0, 2.9, 4.5, 14);
  b.add(M.ashlar, new THREE.PlaneGeometry(2 * half + 1, 11.4), 0, 5.2, face, 0, Math.PI);
  for (const [d0, d1, z] of [[0.00, 0.16, 0.18], [0.16, 0.34, 0.34], [0.34, 0.54, 0.50]]) b.add(M.dressed, mouldingRing(portal, d0, d1, z), 0, low, face, 0, Math.PI);
  b.add(M.dressed, chamferBox(3.6, 0.14, 0.9, 0.02), 0, low + 0.07, face - 0.45);
  const doors = new THREE.Shape(portal.map(([x, y]) => new THREE.Vector2(x, y)));
  b.add(M.pew, new THREE.ExtrudeGeometry(doors, { depth: 0.08, bevelEnabled: false }), 0, low, face - 0.11);
  b.add(M.wick, chamferBox(0.02, 4.4, 0.02, 0.003), 0, low + 2.2, face - 0.11);
  for (const side of [-1, 1]) {
    for (let i = 1; i < 5; i++) {                       // seams between the planks
      const x = side * i * 0.31, h = 2.9 + 1.6 * pointedArch(Math.abs(x) / 1.55) - 0.10;
      b.add(M.wick, chamferBox(0.012, h, 0.012, 0.002), x, low + h / 2, face - 0.112);
    }
    for (const y of [0.55, 1.75, 2.95]) {
      b.add(M.iron, chamferBox(1.36, 0.075, 0.02, 0.006), side * 0.80, low + y, face - 0.12);
      for (let i = 0; i < 6; i++) b.add(M.iron, new THREE.SphereGeometry(0.022, 8, 6), side * (0.24 + i * 0.22), low + y, face - 0.135);
    }
    b.add(M.iron, new THREE.TorusGeometry(0.075, 0.012, 8, 24), side * 0.20, low + 1.42, face - 0.135);
    // Standing candle trees beside the door
    const cx = side * 2.35, cz = end - 1.0, foot = lathe([[0.24, 0], [0.24, 0.03], [0.08, 0.07], [0.035, 0.16], [0.028, 0.9], [0.05, 0.95], [0.028, 1.0], [0.024, 2.55], [0.10, 2.62], [0.12, 2.66], [0.0001, 2.66]], 18);
    b.add(M.iron, foot, cx, low, cz);
    for (let i = 0; i < 5; i++) {
      const a = i / 4 * Math.PI * 2, r = i < 4 ? 0.09 : 0;
      b.add(M.wax, candleGeometry(0.022, 0.20 + 0.05 * (i % 3), i + 30 + side), cx + Math.cos(a) * r, low + 2.66, cz + Math.sin(a) * r);
      doorWicks.push([cx + Math.cos(a) * r, low + 2.88 + 0.05 * (i % 3), cz + Math.sin(a) * r, 0.034]);
    }
  }
  for (const [r, t, z] of [[1.42, 0.09, 0.10], [1.22, 0.06, 0.05], [0.42, 0.05, 0.05]]) b.add(M.dressed, new THREE.TorusGeometry(r, t, 10, 64), 0, 7.2, face - z);
  for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; b.add(M.dressed, chamferBox(0.055, 0.80, 0.08, 0.012), Math.sin(a) * 0.82, 7.2 + Math.cos(a) * 0.82, face - 0.05, 0, 0, -a); }

  // Oak pews down the nave, a clear aisle between them
  for (let i = 0; i < 7; i++) for (const side of [-1, 1]) {
    const z = 12.9 + i * 1.28, x = side * 3.75, w = 4.4;
    b.add(M.pew, chamferBox(w, 0.05, 0.40, 0.012), x, low + 0.46, z);
    b.add(M.pew, chamferBox(w, 0.46, 0.045, 0.012), x, low + 0.74, z + 0.20, 0.10);
    b.add(M.pew, chamferBox(w, 0.055, 0.09, 0.015), x, low + 0.985, z + 0.225);
    for (const e of [-w / 2, w / 2]) {
      b.add(M.pew, chamferBox(0.07, 1.02, 0.50, 0.02), x + e, low + 0.51, z + 0.03);
      b.add(M.pew, new THREE.SphereGeometry(0.055, 12, 10), x + e, low + 1.07, z + 0.20);
    }
  }

  // Tapestries, benches and iron sconces beside the playing floor, sparser beyond
  const iron = tubeThrough([[0, -0.30, 0], [0.10, -0.28, 0], [0.24, -0.14, 0], [0.30, 0.0, 0]].map(v => new THREE.Vector3(...v)), 0.016, 14, 6);
  const cup = lathe([[0.0001, 0], [0.05, 0.005], [0.085, 0.05], [0.09, 0.07], [0.08, 0.07], [0.045, 0.02]], 16);
  for (let i = 0; i < bays - 1; i++) {
    const zc = pierZ[i] + bay / 2, ground = zc < 9 ? 0 : low;
    for (const side of [-1, 1]) {
      const wx = side * (half + 0.26);
      if (i < 5) {
        b.add(M.tapestry, new THREE.PlaneGeometry(1.32, 2.35), wx, 3.05, zc, 0, -side * Math.PI / 2);
        b.add(M.brass, new THREE.CylinderGeometry(0.026, 0.026, 1.62, 10), wx - side * 0.03, 4.25, zc, Math.PI / 2);
        for (const e of [-0.83, 0.83]) b.add(M.brass, new THREE.SphereGeometry(0.05, 12, 10), wx - side * 0.03, 4.25, zc + e);
      }
      b.add(M.pew, chamferBox(0.34, 0.055, 1.96, 0.012), side * 7.90, ground + 0.44, zc);
      b.add(M.pew, chamferBox(0.045, 0.62, 1.96, 0.012), side * 8.06, ground + 0.70, zc);
      for (const e of [-0.88, 0, 0.88]) b.add(M.pew, chamferBox(0.28, 0.42, 0.06, 0.012), side * 7.90, ground + 0.21, zc + e);
      b.add(M.cushion, chamferBox(0.28, 0.05, 1.80, 0.022), side * 7.88, ground + 0.488, zc);
      if (i < 3) {
        const sx = side * 7.80;
        b.add(M.iron, iron, sx, 3.02, zc, 0, side > 0 ? Math.PI : 0);
        b.add(M.brass, cup, side * 7.50, 3.00, zc);
        b.add(M.wax, candleGeometry(0.030, 0.17, i * 2 + side), side * 7.50, 3.02, zc);
        b.add(M.wick, new THREE.CylinderGeometry(0.003, 0.003, 0.03, 5), side * 7.50, 3.195, zc);
        b.add(M.iron, chamferBox(0.04, 0.34, 0.10, 0.01), side * 7.82, 2.86, zc);
        b.add(M.iron, new THREE.BoxGeometry(0.52, 0.025, 0.025), side * 8.06, 2.86, zc);
      }
    }
  }
  b.build(scene);
  const roof = new THREE.Group();
  top.build(roof);
  scene.add(roof);

  scene.add(flameMesh([...SCONCES.map(s => [s.x, 3.205, s.z, 0.040]), ...doorWicks], M.flame));

  // The secret brick, one loose slab at the south-east corner of the dais
  const brick = new THREE.Mesh(chamferBox(0.56, 0.22, 0.40, 0.03), M.plinth);
  brick.position.set(7.68, 0.11, 8.76);
  scene.add(brick);
  return { brick, roof };
}
