'use strict';

/* Collects static pieces and merges them into one mesh per material, so the
 * whole nave costs a dozen draw calls however many passes look at it. */
class GeometryBatch {
  constructor() { this.parts = new Map(); }

  add(material, geometry, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
      new THREE.Vector3(s, s, s)
    );
    const g = (geometry.index ? geometry.toNonIndexed() : geometry.clone()).applyMatrix4(m);
    if (!this.parts.has(material)) this.parts.set(material, []);
    this.parts.get(material).push(g);
    return this;
  }

  build(parent) {
    const meshes = [];
    for (const [material, list] of this.parts) {
      const count = list.reduce((n, g) => n + g.attributes.position.count, 0);
      const out = new THREE.BufferGeometry();
      for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2]]) {
        const data = new Float32Array(count * size);
        let o = 0;
        for (const g of list) { data.set(g.attributes[name].array, o); o += g.attributes[name].array.length; }
        out.setAttribute(name, new THREE.BufferAttribute(data, size));
      }
      list.forEach(g => g.dispose());
      const mesh = new THREE.Mesh(out, material);
      parent.add(mesh);
      meshes.push(mesh);
    }
    this.parts.clear();
    return meshes;
  }
}

/* Box with its edges knocked off: real stone and timber never have sharp ones. */
function chamferBox(w, h, d, c = 0.012) {
  c = Math.min(c, w * 0.3, h * 0.3, d * 0.3);
  const x = w / 2 - c, y = h / 2 - c;
  const s = new THREE.Shape([[-x, -y], [x, -y], [x, y], [-x, y]].map(p => new THREE.Vector2(...p)));
  const g = new THREE.ExtrudeGeometry(s, {
    depth: d - 2 * c, bevelEnabled: true, bevelThickness: c, bevelSize: c, bevelSegments: 1, curveSegments: 1,
  });
  g.translate(0, 0, -(d - 2 * c) / 2);
  return g;
}

/* Lathe with extra rings beside every corner, so smooth normals round the edge
 * instead of smearing across the whole face. */
function lathe(pts, seg = 20) {
  const out = [new THREE.Vector2(...pts[0])];
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
    const k = Math.min(0.3, 0.006 / Math.max(1e-6, Math.hypot(x1 - x0, y1 - y0)));
    for (const t of [k, 1 - k, 1]) out.push(new THREE.Vector2(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t));
  }
  return new THREE.LatheGeometry(out, seg);
}

function tubeThrough(points, radius, seg = 24, sides = 8) {
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), seg, radius, sides, false);
}

/* Pointed (equilateral-ish) arch, s in 0..1 from crown to springing, height 1..0. */
function pointedArch(s) {
  const c = 0.55, R = 1 + c;
  return Math.sqrt(Math.max(0, R * R - (s + c) ** 2)) / Math.sqrt(R * R - c * c);
}

/* Outline of an arched opening: half-width w, springing at y1, apex at y2. */
function archOutline(w, y0, y1, y2, seg = 10) {
  const pts = [[-w, y0], [w, y0]];
  for (let i = 0; i <= seg; i++) pts.push([w * (1 - i / seg), y1 + (y2 - y1) * pointedArch(1 - i / seg)]);
  for (let i = 1; i <= seg; i++) pts.push([-w * (i / seg), y1 + (y2 - y1) * pointedArch(i / seg)]);
  return pts;
}

const signedArea = p => p.reduce((a, [x, y], i) => { const [u, v] = p[(i + 1) % p.length]; return a + x * v - u * y; }, 0) / 2;

/* Grow a convex outline by d with mitred corners. */
function offsetOutline(poly, d) {
  const p = signedArea(poly) < 0 ? [...poly].reverse() : poly, n = p.length;
  return p.map((v, i) => {
    const a = p[(i + n - 1) % n], b = p[(i + 1) % n];
    const e0 = [v[0] - a[0], v[1] - a[1]], e1 = [b[0] - v[0], b[1] - v[1]];
    const l0 = Math.hypot(...e0), l1 = Math.hypot(...e1);
    const n0 = [e0[1] / l0, -e0[0] / l0], n1 = [e1[1] / l1, -e1[0] / l1];
    const k = d / (1 + n0[0] * n1[0] + n0[1] * n1[1]);
    return [v[0] + (n0[0] + n1[0]) * k, v[1] + (n0[1] + n1[1]) * k];
  });
}

/* A moulding between two offsets of an outline, standing proud by depth. */
function mouldingRing(poly, d0, d1, depth, bevel = 0.015) {
  const V = q => q.map(p => new THREE.Vector2(...p));
  bevel = Math.min(bevel, (d1 - d0) * 0.35);
  const s = new THREE.Shape(V(offsetOutline(poly, d1 - bevel)));
  s.holes.push(new THREE.Path(V(offsetOutline(poly, d0 + bevel))));
  return new THREE.ExtrudeGeometry(s, {
    depth: depth - bevel, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 1,
  });
}

/* Flat wall with openings cut through it, extruded to a thickness. */
function piercedWall(w, h, holes, depth) {
  const s = new THREE.Shape([[0, 0], [w, 0], [w, h], [0, h]].map(p => new THREE.Vector2(...p)));
  holes.forEach(q => s.holes.push(new THREE.Path(q.map(p => new THREE.Vector2(...p)))));
  return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 2, curveSegments: 1 });
}

/* One mesh for any number of candle flames; wicks are [x, y, z, size]. */
function flameMesh(wicks, material) {
  const n = wicks.length, pos = [], wick = [], info = [], index = [];
  wicks.forEach(([x, y, z, size = 0.034], i) => {
    for (const [a, b] of [[-1.6, -1.2], [1.6, -1.2], [1.6, 3.6], [-1.6, 3.6]]) { pos.push(a, b, 0); wick.push(x, y, z); info.push(size, (i * 0.618034) % 1); }
    index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aWick', new THREE.Float32BufferAttribute(wick, 3));
  g.setAttribute('aFlame', new THREE.Float32BufferAttribute(info, 2));
  g.setIndex(index);
  const m = new THREE.Mesh(g, material);
  m.frustumCulled = false; m.renderOrder = 4; m.visible = n > 0;
  m.layers.set(LAYER_CLEAR);
  return m;
}

/* A candle that has been burning a while: uneven rim, wax run down one side. */
function candleGeometry(r, h, seed) {
  const rnd = seeded(seed * 97 + 13), g = lathe([[r * 1.02, 0], [r, h * 0.5], [r * 0.97, h * 0.93], [r * 0.80, h], [r * 0.45, h * 0.965], [0.0001, h * 0.955]], 18);
  const p = g.attributes.position, a0 = rnd() * 6.28, a1 = rnd() * 6.28;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x), t = y / h;
    const run = Math.max(0, Math.cos(a - a0)) ** 14 * 0.42 * (t > 0.25 ? 1 : t * 4) + Math.max(0, Math.cos(a - a1)) ** 20 * 0.34 * (t > 0.6 ? 1 : 0);
    p.setXYZ(i, x * (1 + run), y - (t > 0.9 ? 0.05 * h * (0.5 + 0.5 * Math.cos(a - a0)) : 0), z * (1 + run));
  }
  g.computeVertexNormals();
  return g;
}
