'use strict';

/* A small clay kit. Shapes are written as signed distances (negative inside),
 * melted together with join(), hollowed with carve(), then skinned by
 * polygonize(). Everything the girl is made of starts here, no model files. */

function ell(x, y, z, cx, cy, cz, rx, ry, rz) {          // ellipsoid
  const a = (x - cx) / rx, b = (y - cy) / ry, c = (z - cz) / rz;
  const k0 = Math.sqrt(a * a + b * b + c * c);
  const k1 = Math.sqrt(a * a / (rx * rx) + b * b / (ry * ry) + c * c / (rz * rz));
  return k1 < 1e-9 ? -Math.min(rx, ry, rz) : k0 * (k0 - 1) / k1;
}

function limb(x, y, z, ax, ay, az, bx, by, bz, ra, rb) { // capsule that tapers from ra to rb
  const ux = bx - ax, uy = by - ay, uz = bz - az, px = x - ax, py = y - ay, pz = z - az;
  const h = Math.min(1, Math.max(0, (px * ux + py * uy + pz * uz) / (ux * ux + uy * uy + uz * uz)));
  const dx = px - ux * h, dy = py - uy * h, dz = pz - uz * h;
  return Math.sqrt(dx * dx + dy * dy + dz * dz) - (ra + (rb - ra) * h);
}

function join(a, b, k) {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
}
const carve = (a, b, k) => -join(-a, b, k);

/* Surface nets over a box with cell size h. Blocks far from the surface are
 * skipped, so the cost follows the skin, not the volume. */
function polygonize(sdf, lo, hi, h) {
  const B = 6;
  const n = [0, 1, 2].map(i => Math.ceil((hi[i] - lo[i]) / h / B) * B + 1);
  const [nx, ny, nz] = n, at = (i, j, k) => i + nx * (j + ny * k);
  const f = new Float32Array(nx * ny * nz).fill(1e3);
  const reach = B * h * 0.87 * 1.35;
  for (let k = 0; k + 1 < nz; k += B) for (let j = 0; j + 1 < ny; j += B) for (let i = 0; i + 1 < nx; i += B) {
    const mid = sdf(lo[0] + (i + B / 2) * h, lo[1] + (j + B / 2) * h, lo[2] + (k + B / 2) * h);
    const far = Math.abs(mid) > reach;
    for (let c = k; c <= k + B; c++) for (let b = j; b <= j + B; b++) for (let a = i; a <= i + B; a++) {
      const q = at(a, b, c);
      if (far) { if (f[q] === 1e3) f[q] = mid > 0 ? 999 : -999; }
      else if (Math.abs(f[q]) > 900) f[q] = sdf(lo[0] + a * h, lo[1] + b * h, lo[2] + c * h);
    }
  }

  const vert = new Int32Array(f.length).fill(-1), pos = [], index = [];
  const corner = [];
  for (let c = 0; c < 8; c++) corner.push([c & 1, (c >> 1) & 1, c >> 2]);
  for (let k = 0; k + 1 < nz; k++) for (let j = 0; j + 1 < ny; j++) for (let i = 0; i + 1 < nx; i++) {
    let inside = 0;
    for (let c = 0; c < 8; c++) if (f[at(i + corner[c][0], j + corner[c][1], k + corner[c][2])] < 0) inside++;
    if (inside === 0 || inside === 8) continue;
    let sx = 0, sy = 0, sz = 0, m = 0;
    for (let c = 0; c < 8; c++) for (let bit = 1; bit < 8; bit <<= 1) {
      if (c & bit) continue;
      const p = corner[c], q = corner[c | bit];
      const v0 = f[at(i + p[0], j + p[1], k + p[2])], v1 = f[at(i + q[0], j + q[1], k + q[2])];
      if (v0 < 0 === v1 < 0) continue;
      const t = v0 / (v0 - v1);
      sx += p[0] + (q[0] - p[0]) * t; sy += p[1] + (q[1] - p[1]) * t; sz += p[2] + (q[2] - p[2]) * t; m++;
    }
    vert[at(i, j, k)] = pos.length / 3;
    pos.push(lo[0] + (i + sx / m) * h, lo[1] + (j + sy / m) * h, lo[2] + (k + sz / m) * h);
  }
  const quad = (a, b, c, d, flip) => { if (flip) index.push(a, c, b, a, d, c); else index.push(a, b, c, a, c, d); };
  for (let k = 1; k + 1 < nz; k++) for (let j = 1; j + 1 < ny; j++) for (let i = 1; i + 1 < nx; i++) {
    const s = f[at(i, j, k)] < 0;
    if (s !== f[at(i + 1, j, k)] < 0) quad(vert[at(i, j - 1, k - 1)], vert[at(i, j, k - 1)], vert[at(i, j, k)], vert[at(i, j - 1, k)], !s);
    if (s !== f[at(i, j + 1, k)] < 0) quad(vert[at(i - 1, j, k - 1)], vert[at(i - 1, j, k)], vert[at(i, j, k)], vert[at(i, j, k - 1)], !s);
    if (s !== f[at(i, j, k + 1)] < 0) quad(vert[at(i - 1, j - 1, k)], vert[at(i, j - 1, k)], vert[at(i, j, k)], vert[at(i - 1, j, k)], !s);
  }

  // Slide each point onto the true surface, and take its normal from the distance itself
  const nor = new Float32Array(pos.length), e = h * 0.4;
  for (let i = 0; i < pos.length; i += 3) {
    for (let pass = 0; pass < 2; pass++) {
      const x = pos[i], y = pos[i + 1], z = pos[i + 2];
      const a = sdf(x + e, y - e, z - e), b = sdf(x - e, y - e, z + e), c = sdf(x - e, y + e, z - e), d = sdf(x + e, y + e, z + e);
      let gx = a - b - c + d, gy = -a - b + c + d, gz = -a + b - c + d;
      const l = Math.sqrt(gx * gx + gy * gy + gz * gz) || 1;
      gx /= l; gy /= l; gz /= l;
      nor[i] = gx; nor[i + 1] = gy; nor[i + 2] = gz;
      if (pass) break;
      const off = Math.max(-h, Math.min(h, (a + b + c + d) / 4));
      pos[i] -= gx * off; pos[i + 1] -= gy * off; pos[i + 2] -= gz * off;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(pos.length / 3 * 2), 2));
  g.setIndex(index);
  return g;
}

/* A grid of points, cols around by rows down, that can be bent every frame. */
class ClothGrid {
  constructor(cols, rows, closed) {
    this.cols = cols; this.rows = rows; this.closed = closed;
    const n = (cols + 1) * (rows + 1), uv = new Float32Array(n * 2), index = [];
    this.p = new Float32Array(n * 3);
    this.n = new Float32Array(n * 3);
    for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
      const k = j * (cols + 1) + i;
      uv[k * 2] = i / cols; uv[k * 2 + 1] = j / rows;
      if (i < cols && j < rows) index.push(k, k + cols + 1, k + 1, k + 1, k + cols + 1, k + cols + 2);
    }
    const g = this.geometry = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(index);
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.4, 0), 2);
  }

  set(i, j, x, y, z) {
    const k = (j * (this.cols + 1) + i) * 3;
    this.p[k] = x; this.p[k + 1] = y; this.p[k + 2] = z;
  }

  /* Normals from the neighbours, wrapping round when the cloth is closed */
  finish() {
    const { cols, rows, p, n, closed } = this, W = cols + 1;
    for (let j = 0; j <= rows; j++) {
      const up = Math.max(0, j - 1) * W, down = Math.min(rows, j + 1) * W;
      for (let i = 0; i <= cols; i++) {
        const l = i > 0 ? i - 1 : (closed ? cols - 1 : 0), r = i < cols ? i + 1 : (closed ? 1 : cols);
        const a = (j * W + l) * 3, b = (j * W + r) * 3, c = (up + i) * 3, d = (down + i) * 3, k = (j * W + i) * 3;
        const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2];
        const vx = p[d] - p[c], vy = p[d + 1] - p[c + 1], vz = p[d + 2] - p[c + 2];
        const x = vy * uz - vz * uy, y = vz * ux - vx * uz, z = vx * uy - vy * ux, len = Math.sqrt(x * x + y * y + z * z) || 1;
        n[k] = x / len; n[k + 1] = y / len; n[k + 2] = z / len;
      }
    }
    this.geometry.attributes.position.needsUpdate = true;
    this.geometry.attributes.normal.needsUpdate = true;
    return this;
  }
}

/* Repeatable random numbers, so she looks the same every time. */
function seeded(seed) {
  return () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
}
