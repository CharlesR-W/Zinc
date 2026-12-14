// Uniformly magnetized polygons with mu = mu0. Their field is that of bound
// surface currents K = -M.t on each edge (CCW polygon, t the edge tangent),
// which for a straight strip has a closed form. Nothing here touches the grid.

import { MU0 } from './grid.js';

const C = MU0 / (2 * Math.PI);

// Adds A, Bx, By at (px, py) of a strip from (x0,y0) to (x1,y1) carrying
// surface current K (A/m, along +z) into out[0..2].
export function stripField(px, py, x0, y0, x1, y1, K, out) {
  let tx = x1 - x0, ty = y1 - y0;
  const L = Math.hypot(tx, ty);
  if (L === 0 || K === 0) return;
  tx /= L; ty /= L;
  const rx = px - x0, ry = py - y0;
  const u = rx * tx + ry * ty;
  let v = -rx * ty + ry * tx;
  if (Math.abs(v) < 1e-9) v = v < 0 ? -1e-9 : 1e-9;
  const u2 = u - L, v2 = v * v;
  const l1 = Math.log(u * u + v2 + 1e-18), l2 = Math.log(u2 * u2 + v2 + 1e-18);
  const a1 = Math.atan(u / v), a2 = Math.atan(u2 / v);
  const k = -C * K;
  out[0] += k * ((0.5 * u * l1 - u + v * a1) - (0.5 * u2 * l2 - u2 + v * a2));
  const dAdu = k * 0.5 * (l1 - l2), dAdv = k * (a1 - a2);
  out[1] += dAdu * ty + dAdv * tx;
  out[2] += -dAdu * tx + dAdv * ty;
}

function polyArea(p) {
  let a = 0;
  for (let k = 0; k < p.length; k++) { const [x0, y0] = p[k], [x1, y1] = p[(k + 1) % p.length]; a += x0 * y1 - x1 * y0; }
  return a / 2;
}

// Polar second moment of area about the body origin.
function polyJ(p) {
  let s = 0;
  for (let k = 0; k < p.length; k++) {
    const [x0, y0] = p[k], [x1, y1] = p[(k + 1) % p.length];
    const cr = x0 * y1 - x1 * y0;
    s += cr * (x0 * x0 + x0 * x1 + x1 * x1 + y0 * y0 + y0 * y1 + y1 * y1);
  }
  return s / 12;
}

export const SHAPES = {
  diamond: (len, wid) => [[len / 2, 0], [0, wid / 2], [-len / 2, 0], [0, -wid / 2]],
  bar: (len, wid) => [[len / 2, -wid / 2], [len / 2, wid / 2], [-len / 2, wid / 2], [-len / 2, -wid / 2]],
};

// A rigid magnet on a pivot at (x, y). Body frame: magnetized along +x with
// magnetization M (A/m); `poly` is CCW in the body frame, origin at the pivot.
export class Magnet {
  constructor({ x, y, poly, M, depth, density = 7850, theta = 0 }) {
    this.x = x; this.y = y; this.poly = poly; this.M = M; this.depth = depth;
    this.theta = theta; this.omega = 0;
    this.area = Math.abs(polyArea(poly));
    this.inertia = density * depth * Math.abs(polyJ(poly));
    this.moment = M * this.area * depth;       // A m^2
    this.radius = Math.max(...poly.map(([a, b]) => Math.hypot(a, b)));
    this.edges = new Float64Array(poly.length * 5); // x0,y0,x1,y1,K per edge (world)
    this._th = NaN;
    this.pose();
  }

  pose() {
    if (this._th === this.theta) return this.edges;
    this._th = this.theta;
    const c = Math.cos(this.theta), s = Math.sin(this.theta), p = this.poly, n = p.length, e = this.edges;
    for (let k = 0; k < n; k++) {
      const [ax, ay] = p[k], [bx, by] = p[(k + 1) % n];
      const x0 = this.x + c * ax - s * ay, y0 = this.y + s * ax + c * ay;
      const x1 = this.x + c * bx - s * by, y1 = this.y + s * bx + c * by;
      const L = Math.hypot(x1 - x0, y1 - y0);
      e[5 * k] = x0; e[5 * k + 1] = y0; e[5 * k + 2] = x1; e[5 * k + 3] = y1;
      e[5 * k + 4] = -this.M * (c * (x1 - x0) + s * (y1 - y0)) / L;
    }
    return e;
  }

  // Adds this magnet's own A, Bx, By at a point into out[0..2].
  fieldAt(px, py, out) {
    const e = this.pose();
    for (let k = 0; k < e.length; k += 5) stripField(px, py, e[k], e[k + 1], e[k + 2], e[k + 3], e[k + 4], out);
  }

  // Torque about the pivot from an external field: depth * sum K * int (r.B) dl.
  // fieldFn(px, py, out) must ADD the external (A, Bx, By) into out.
  torque(fieldFn, spacing) {
    const e = this.pose(), out = [0, 0, 0];
    let T = 0;
    for (let k = 0; k < e.length; k += 5) {
      const K = e[k + 4];
      if (K === 0) continue;
      const dx = e[k + 2] - e[k], dy = e[k + 3] - e[k + 1], L = Math.hypot(dx, dy);
      const m = Math.max(2, Math.ceil(L / spacing));
      let s = 0;
      for (let q = 0; q < m; q++) {
        const f = (q + 0.5) / m, px = e[k] + f * dx, py = e[k + 1] + f * dy;
        out[0] = out[1] = out[2] = 0;
        fieldFn(px, py, out);
        s += (px - this.x) * out[1] + (py - this.y) * out[2];
      }
      T += K * s * L / m;
    }
    return T * this.depth;
  }
}
