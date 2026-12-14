// The bench: painted iron and wire on a grid, level-supplied magnets on
// pivots, and series circuits. Everything is linear, so the grid field is
//   A = A_env + sum_c i_c A_c,   A_env = A_static + A_react,
// with one stored unit-current solution A_c per circuit. Magnets are analytic
// (magnet.js). A coil acts on a magnet, and the magnet on the coil, through
// one linkage function Lambda_c(theta) = depth * w_c . A_self(theta), where
// w_c = b_c - dK A_c are the currents (wire plus iron's response) that make
// coil c's field in free space. Torque is i dLambda/dtheta and EMF is
// -dLambda/dt, so the two always agree and no energy is invented.

import { makeGrid, NU0 } from './grid.js';
import { buildHierarchy, solve } from './mg.js';
import { Magnet, SHAPES } from './magnet.js';

export const TURNS = 10;             // turns in one painted wire cell
export const WIRE_OHM_PER_M = 0.0601; // 0.6 mm copper
export const WIRE_G_PER_M = 2.53;
export const FAR_LEAD = 0.5;          // m of lead per unpaired turn
export const MU_R = 1000;
export const IRON_G_PER_M3 = 7.87e6;
export const ZINC_MG_PER_C = 0.339;
const R_OPEN = 1e7;

export class World {
  constructor(def) {
    this.def = def;
    this.depth = def.depth ?? 0.05;
    const g = this.grid = makeGrid({ cols: def.cols, rows: def.rows, h: def.h });
    const nb = g.cols * g.rows;
    this.iron = new Uint8Array(nb);
    this.wire = new Int8Array(nb);     // 0, or +-(circuit index + 1): + is up (out of the bench)
    this.locked = new Uint8Array(nb);
    this.zone = new Uint8Array(nb).fill(def.zones ? 0 : 1);
    this.earth = def.earth ?? [0, 18e-6];
    this.maxSub = def.maxSub ?? 1 / 480;
    this.time = 0;
    this.crank = false;                // turns every driven body
    this.rest = Math.atan2(this.earth[1], this.earth[0]);

    this.circuits = (def.circuits ?? []).map((c, k) => ({
      emf: 0, rint: 0, rline: 0, cells: 1, key: null, lamp: null, commutator: null, ...c, index: k,
      i: 0, keyDown: false, charge: 0, power: 0, powerAvg: 0, lampJ: 0, rwire: 0, copper: 0, turns: 0,
      links: [], leads: [], A: new Float64Array(g.n), b: new Float64Array(g.n),
      supp: new Int32Array(0), suppW: new Float64Array(0), hasWire: false,
    }));
    const rest = Math.atan2(this.earth[1], this.earth[0]);
    this.bodies = (def.bodies ?? []).map((b) => {
      const poly = b.poly ?? SHAPES[b.shape ?? 'diamond'](b.len, b.wid);
      const m = new Magnet({ x: b.x, y: b.y, poly, M: b.M ?? 4e5, depth: this.depth, theta: b.theta ?? (b.kind === 'rotor' ? 0 : rest) });
      return Object.assign(m, {
        def: b, kind: b.kind ?? 'needle', fixed: b.kind === 'fixed', drive: b.drive ?? null,
        damping: b.damping ?? 0, spring: b.spring ?? null, stops: b.stops ?? null,
        friction: b.friction ?? 0, keepout: b.keepout ?? m.radius + 1.5 * g.h,
        showField: b.showField ?? false, hit: 0, hitSpeed: 0,
        inertia: b.inertia ?? m.inertia,
      });
    }).map((m) => {
      // zeta: damping ratio of the needle swinging in Earth's field
      const be = Math.hypot(...this.earth);
      if (m.def.period) m.inertia = m.moment * be / (2 * Math.PI / m.def.period) ** 2;
      if (m.def.zeta != null) m.damping = 2 * m.def.zeta * Math.sqrt(m.inertia * m.moment * be);
      return m;
    });

    for (const z of def.zones ?? []) this.fillRect(z, (q) => { this.zone[q] = 1; });
    for (const f of def.fixed ?? []) {
      this.fillRect(f.rect, (q) => {
        if (f.mat === 'iron') this.iron[q] = 1;
        else this.wire[q] = (f.sign ?? 1) * ((f.circuit ?? 0) + 1);
        this.locked[q] = 1;
      });
    }
    // nothing may be painted inside a magnet's swept circle
    for (const b of this.bodies) {
      for (let j = 0; j < g.rows; j++) for (let i = 0; i < g.cols; i++) {
        if (Math.hypot((i + 0.5) * g.h - b.x, (j + 0.5) * g.h - b.y) < b.keepout) this.zone[i + g.cols * j] = 0;
      }
    }

    this.nu = new Float64Array(g.ncx * g.ncy);
    this.Astat = new Float64Array(g.n);
    this.Areact = new Float64Array(g.n);
    this.Aenv = new Float64Array(g.n);
    this.scratch = new Float64Array(g.n);
    this.rhs = new Float64Array(g.n);
    this.comb = new Float64Array(g.n);
    this.ironCells = [];
    this.ironNodes = new Int32Array(0);
    this.L = [];
    this.ironDirty = this.wireDirty = true;
    this.reactPose = '';
    this.ironMass = 0;
    this.stats = { rebuildMs: 0, its: 0 };
  }

  fillRect([i0, j0, i1, j1], fn) {
    const g = this.grid;
    for (let j = Math.max(0, j0); j <= Math.min(g.rows - 1, j1); j++)
      for (let i = Math.max(0, i0); i <= Math.min(g.cols - 1, i1); i++) fn(i + g.cols * j);
  }

  // tool: {kind:'iron'} | {kind:'wire', circuit, sign} | {kind:'erase'}. Returns true if changed.
  paint(bi, bj, tool) {
    const g = this.grid;
    if (bi < 0 || bj < 0 || bi >= g.cols || bj >= g.rows) return false;
    const q = bi + g.cols * bj;
    if (!this.zone[q] || this.locked[q]) return false;
    const iron = tool.kind === 'iron' ? 1 : 0;
    const wire = tool.kind === 'wire' ? tool.sign * (tool.circuit + 1) : 0;
    if (this.iron[q] === iron && this.wire[q] === wire) return false;
    if (this.iron[q] !== iron) this.ironDirty = true;
    if (this.wire[q] !== wire) this.wireDirty = true;
    this.iron[q] = iron; this.wire[q] = wire;
    return true;
  }

  snapshot() { return { iron: this.iron.slice(), wire: this.wire.slice() }; }

  // The bench as it was at `snap`, with `tool` painted over `rect` (omit both to
  // just go back). A drag re-applies this as the rectangle changes, so cells the
  // drag has left are restored. Returns true if anything changed.
  applyOver(snap, rect, tool) {
    const g = this.grid, C = g.cols;
    const iron = tool?.kind === 'iron' ? 1 : 0, wire = tool?.kind === 'wire' ? tool.sign * (tool.circuit + 1) : 0;
    let changed = false;
    for (let q = 0; q < this.iron.length; q++) {
      let fe = snap.iron[q], wi = snap.wire[q];
      if (rect && this.zone[q] && !this.locked[q]) {
        const i = q % C, j = (q - i) / C;
        if (i >= rect[0] && i <= rect[2] && j >= rect[1] && j <= rect[3]) { fe = iron; wi = wire; }
      }
      if (this.iron[q] !== fe) { this.iron[q] = fe; this.ironDirty = changed = true; }
      if (this.wire[q] !== wi) { this.wire[q] = wi; this.wireDirty = changed = true; }
    }
    return changed;
  }
  paintable(i, j) { const g = this.grid, q = i + g.cols * j; return i >= 0 && j >= 0 && i < g.cols && j < g.rows && !!this.zone[q] && !this.locked[q]; }

  serialize() {
    const iron = [], wire = [];
    for (let q = 0; q < this.iron.length; q++) {
      if (this.locked[q]) continue;
      if (this.iron[q]) iron.push(q);
      if (this.wire[q]) wire.push(q, this.wire[q]);
    }
    return { iron, wire };
  }

  load(s) {
    for (let q = 0; q < this.iron.length; q++) if (!this.locked[q]) { this.iron[q] = 0; this.wire[q] = 0; }
    for (const q of s?.iron ?? []) if (this.zone[q] && !this.locked[q]) this.iron[q] = 1;
    const w = s?.wire ?? [];
    for (let k = 0; k < w.length; k += 2) if (this.zone[w[k]] && !this.locked[w[k]]) this.wire[w[k]] = w[k + 1];
    this.ironDirty = this.wireDirty = true;
  }

  // out += dK a over the iron cells, dK = K - K_air
  applyIron(a, out) {
    const { nx, ncx, dx, dy } = this.grid, dnu = NU0 / MU_R - NU0;
    for (const q of this.ironCells) {
      const i = q % ncx, j = (q - i) / ncx, p = i + nx * j;
      const kx = dnu * dy[j] / (2 * dx[i]), ky = dnu * dx[i] / (2 * dy[j]);
      const a00 = a[p], a10 = a[p + 1], a01 = a[p + nx], a11 = a[p + nx + 1];
      out[p] += kx * (a00 - a10) + ky * (a00 - a01);
      out[p + 1] += kx * (a10 - a00) + ky * (a10 - a11);
      out[p + nx] += kx * (a01 - a11) + ky * (a01 - a00);
      out[p + nx + 1] += kx * (a11 - a01) + ky * (a11 - a10);
    }
  }

  rebuild() {
    const t0 = performance.now();
    const g = this.grid, { nx, ny, xs, ys } = g;
    if (this.ironDirty) {
      this.nu.fill(NU0);
      this.ironCells = [];
      const nodes = new Set();
      for (let j = 0; j < g.rows; j++) for (let i = 0; i < g.cols; i++) {
        if (!this.iron[i + g.cols * j]) continue;
        const q = g.cell(i, j), p = g.node(i, j);
        this.nu[q] = NU0 / MU_R; this.ironCells.push(q);
        nodes.add(p).add(p + 1).add(p + nx).add(p + nx + 1);
      }
      this.ironNodes = Int32Array.from(nodes);
      this.ironMass = this.ironCells.length * g.h * g.h * this.depth * IRON_G_PER_M3;
      this.H = buildHierarchy(g, this.nu);
      // Earth's uniform field G plus the iron's response to it
      const [ex, ey] = this.earth, G = this.scratch;
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) G[i + nx * j] = ex * ys[j] - ey * xs[i];
      this.rhs.fill(0);
      this.applyIron(G, this.rhs);
      for (let k = 0; k < g.n; k++) this.rhs[k] = -this.rhs[k];
      this.Astat.fill(0);
      if (this.ironCells.length) solve(this.H, this.rhs, this.Astat, { tol: 1e-7 });
      for (let k = 0; k < g.n; k++) this.Astat[k] += G[k];
      this.reactPose = '';
      if (!this.ironCells.length) this.Areact.fill(0);
    }
    for (const c of this.circuits) this.rebuildCircuit(c);
    const k = this.circuits.length;
    this.L = this.circuits.map((c) => this.circuits.map((d) => {
      let s = 0;
      for (let q = 0; q < c.supp.length; q++) s += c.bvals[q] * d.A[c.supp[q]];
      return this.depth * s;
    }));
    for (let a = 0; a < k; a++) for (let b = a + 1; b < k; b++) this.L[a][b] = this.L[b][a] = 0.5 * (this.L[a][b] + this.L[b][a]);
    this.ironDirty = this.wireDirty = false;
    this.updateReaction(true);
    this.stats.rebuildMs = performance.now() - t0;
  }

  rebuildCircuit(c) {
    const g = this.grid, { nx } = g, tag = c.index + 1;
    c.b.fill(0);
    let n = 0;
    for (let j = 0; j < g.rows; j++) for (let i = 0; i < g.cols; i++) {
      const w = this.wire[i + g.cols * j];
      if (w !== tag && w !== -tag) continue;
      const p = g.node(i, j), s = (w > 0 ? 1 : -1) * TURNS / 4;
      c.b[p] += s; c.b[p + 1] += s; c.b[p + nx] += s; c.b[p + nx + 1] += s;
      n++;
    }
    c.hasWire = n > 0;
    c.turns = n * TURNS;
    if (n) solve(this.H, c.b, c.A, { tol: 1e-7 }); else c.A.fill(0);
    // w = b - dK A_c, and its support
    const w = this.rhs;
    w.fill(0);
    this.applyIron(c.A, w);
    const idx = [], vals = [], bvals = [];
    for (let p = 0; p < g.n; p++) {
      const v = c.b[p] - w[p];
      if (v !== 0 || c.b[p] !== 0) { idx.push(p); vals.push(v); bvals.push(c.b[p]); }
    }
    c.supp = Int32Array.from(idx); c.suppW = Float64Array.from(vals); c.bvals = Float64Array.from(bvals);
    this.pairBundles(c);
  }

  // Group a circuit's cells into bundles, pair up-bundles with down-bundles
  // nearest first (these are the turns' end connections), and cost the wire.
  pairBundles(c) {
    const g = this.grid, tag = c.index + 1, seen = new Uint8Array(this.wire.length), bundles = [];
    for (let q0 = 0; q0 < this.wire.length; q0++) {
      const w = this.wire[q0];
      if (seen[q0] || (w !== tag && w !== -tag)) continue;
      const B = { sign: w > 0 ? 1 : -1, n: 0, x: 0, y: 0, left: 0 }, stack = [q0];
      seen[q0] = 1;
      while (stack.length) {
        const q = stack.pop(), i = q % g.cols, j = (q - i) / g.cols;
        B.n++; B.x += (i + 0.5) * g.h; B.y += (j + 0.5) * g.h;
        for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const a = i + di, b = j + dj;
          if (a < 0 || b < 0 || a >= g.cols || b >= g.rows) continue;
          const r = a + g.cols * b;
          if (!seen[r] && this.wire[r] === w) { seen[r] = 1; stack.push(r); }
        }
      }
      B.x /= B.n; B.y /= B.n; B.left = B.n;
      bundles.push(B);
    }
    const ups = bundles.filter((b) => b.sign > 0), downs = bundles.filter((b) => b.sign < 0), pairs = [];
    for (const u of ups) for (const d of downs) pairs.push([Math.hypot(u.x - d.x, u.y - d.y), u, d]);
    pairs.sort((a, b) => a[0] - b[0]);
    c.links = []; c.leads = [];
    let len = 0;
    for (const [dist, u, d] of pairs) {
      const m = Math.min(u.left, d.left);
      if (!m) continue;
      u.left -= m; d.left -= m;
      c.links.push({ x0: u.x, y0: u.y, x1: d.x, y1: d.y, cells: m });
      len += m * TURNS * (2 * this.depth + 2 * dist);
    }
    for (const b of bundles) if (b.left) {
      c.leads.push({ x: b.x, y: b.y, sign: b.sign, cells: b.left });
      len += b.left * TURNS * (this.depth + FAR_LEAD);
    }
    c.bundles = bundles;
    c.rwire = len * WIRE_OHM_PER_M;
    c.copper = len * WIRE_G_PER_M;
  }

  get copper() { let s = 0; for (const c of this.circuits) s += c.copper; return s; }

  // The iron's response to the magnets: K A_react = -dK A_self.
  updateReaction(full = false) {
    if (!this.ironCells.length || !this.bodies.length) { this.Aenv.set(this.Astat); return; }
    const pose = this.bodies.map((b) => b.theta.toFixed(5)).join();
    if (pose !== this.reactPose || full) {
      const { nx, xs, ys } = this.grid, a = this.scratch, out = [0, 0, 0];
      for (const p of this.ironNodes) {
        const i = p % nx, j = (p - i) / nx;
        out[0] = 0;
        for (const b of this.bodies) b.fieldAt(xs[i], ys[j], out);
        a[p] = out[0];
      }
      this.rhs.fill(0);
      this.applyIron(a, this.rhs);
      for (const p of this.ironNodes) this.rhs[p] = -this.rhs[p];
      this.stats.its = solve(this.H, this.rhs, this.Areact, full ? { tol: 1e-6 } : { tol: 1e-3, maxit: 2 });
      this.reactPose = pose;
    }
    const { Aenv, Astat, Areact } = this;
    for (let k = 0; k < Aenv.length; k++) Aenv[k] = Astat[k] + Areact[k];
  }

  // Adds (A, Bx, By) of a nodal field at a bench point into out.
  sample(A, px, py, out) {
    const g = this.grid, h = g.h;
    let i = Math.floor(px / h), j = Math.floor(py / h);
    i = i < 0 ? 0 : i >= g.cols ? g.cols - 1 : i;
    j = j < 0 ? 0 : j >= g.rows ? g.rows - 1 : j;
    const u = px / h - i, v = py / h - j, p = g.node(i, j);
    const a00 = A[p], a10 = A[p + 1], a01 = A[p + g.nx], a11 = A[p + g.nx + 1];
    out[0] += (1 - u) * (1 - v) * a00 + u * (1 - v) * a10 + (1 - u) * v * a01 + u * v * a11;
    out[1] += ((1 - u) * (a01 - a00) + u * (a11 - a10)) / h;
    out[2] -= ((1 - v) * (a10 - a00) + v * (a11 - a01)) / h;
  }

  circuitState(c) {
    let closed = c.hasWire && (c.key === null || c.keyDown), sign = 1;
    if (closed && c.commutator) {
      const m = c.commutator, x = Math.cos(this.bodies[m.body].theta - m.angle);
      if (Math.abs(x) < Math.sin(m.gap ?? 0.06)) closed = false; else sign = x > 0 ? 1 : -1;
    }
    const R = c.rint + c.rline + c.rwire + (c.lamp ? c.lamp.r : 0) + (closed ? 0 : R_OPEN);
    return { closed, E: closed ? sign * c.emf : 0, R };
  }

  step(dt) {
    if (this.ironDirty || this.wireDirty) this.rebuild();
    const n = Math.max(1, Math.ceil(dt / this.maxSub - 1e-9));
    for (let s = 0; s < n; s++) this.substep(dt / n);
    this.updateReaction();
    this.time += dt;
  }

  substep(h) {
    const { circuits, bodies, grid } = this, k = circuits.length, nb = bodies.length, out = [0, 0, 0];
    const { nx, xs, ys } = grid;
    // d Lambda_c / d theta_b = -depth * sum w (r . B_self)
    const dLam = circuits.map(() => new Float64Array(nb));
    for (let b = 0; b < nb; b++) {
      const B = bodies[b];
      if (B.fixed) continue;
      for (let c = 0; c < k; c++) {
        const C = circuits[c];
        let s = 0;
        for (let q = 0; q < C.supp.length; q++) {
          const p = C.supp[q], i = p % nx, x = xs[i], y = ys[(p - i) / nx];
          out[0] = out[1] = out[2] = 0;
          B.fieldAt(x, y, out);
          s += C.suppW[q] * ((x - B.x) * out[1] + (y - B.y) * out[2]);
        }
        dLam[c][b] = -this.depth * s;
      }
    }
    // unknowns: currents, then angular velocities
    const N = k + nb, M = Array.from({ length: N }, () => new Float64Array(N + 1));
    for (let c = 0; c < k; c++) {
      const C = circuits[c], st = this.circuitState(C), row = M[c];
      if (!C.hasWire) { row[c] = 1; continue; }
      row[N] = st.E;
      for (let d = 0; d < k; d++) { row[d] += this.L[c][d] / h; row[N] += this.L[c][d] * circuits[d].i / h; }
      row[c] += st.R;
      for (let b = 0; b < nb; b++) row[k + b] = dLam[c][b];
    }
    for (let b = 0; b < nb; b++) {
      const B = bodies[b], row = M[k + b];
      if (B.fixed) { row[k + b] = 1; continue; }
      if (B.drive) {
        const d = B.drive;
        d.now = (d.now ?? 0) + ((this.crank ? d.omega : 0) - (d.now ?? 0)) * Math.min(1, h / (d.tau ?? 0.4));
        row[k + b] = 1; row[N] = d.now; continue;
      }
      const T = B.torque((px, py, o) => {
        this.sample(this.Aenv, px, py, o);
        for (const other of bodies) if (other !== B) other.fieldAt(px, py, o);
      }, grid.h / 2);
      const J = B.inertia, kap = B.spring ? B.spring.k : 0;
      row[k + b] = J / h + B.damping + kap * h;
      row[N] = J * B.omega / h + T - (B.spring ? kap * (B.theta - B.spring.theta0) : 0);
      for (let c = 0; c < k; c++) row[c] = -dLam[c][b];
    }
    const x = gauss(M, N);
    for (let c = 0; c < k; c++) {
      const C = circuits[c];
      C.i = x[c];
      C.charge += Math.abs(C.i) * h * (C.emf ? C.cells : 0);
      if (C.lamp) {
        const p = C.i * C.i * C.lamp.r;
        C.lampJ += p * h;
        C.power += (p - C.power) * Math.min(1, h / 0.03);       // what the filament shows
        C.powerAvg += (p - C.powerAvg) * Math.min(1, h / 0.5);  // what the goal judges
      }
    }
    for (let b = 0; b < nb; b++) {
      const B = bodies[b];
      if (B.fixed) continue;
      let w = x[k + b];
      if (B.friction && !B.drive) {
        const dw = B.friction * h / B.inertia;
        w = Math.abs(w) <= dw ? 0 : w - Math.sign(w) * dw;
      }
      B.omega = w;
      B.theta += h * w;
      if (B.stops) {
        const [lo, hi] = B.stops;
        if (B.theta < lo || B.theta > hi) {
          B.hitSpeed = Math.abs(w); B.hit++; B.hitSide = B.theta < lo ? -1 : 1;
          B.theta = B.theta < lo ? lo : hi;
          B.omega = -0.2 * w;
        }
      }
    }
  }

  // Signed deflection of a body from Earth's direction, degrees, + is anticlockwise.
  deflection(b) {
    let d = (this.bodies[b].theta - this.rest) % (2 * Math.PI);
    if (d > Math.PI) d -= 2 * Math.PI; else if (d < -Math.PI) d += 2 * Math.PI;
    return d * 180 / Math.PI;
  }

  zinc() { let q = 0; for (const c of this.circuits) q += c.charge; return q * ZINC_MG_PER_C; }
  zincRate() { let s = 0; for (const c of this.circuits) if (c.emf) s += Math.abs(c.i) * c.cells; return s * ZINC_MG_PER_C * 60; } // mg per minute

  // Cell-centred display field on the bench (Float32Array cols*rows each).
  // The grid part always; a magnet's own field only if it has showField.
  displayField(bx, by) {
    const g = this.grid, { nx, pad, h } = g, comb = this.comb, out = [0, 0, 0];
    for (let j = 0; j <= g.rows; j++) {
      for (let i = 0; i <= g.cols; i++) {
        const p = (i + pad) + nx * (j + pad);
        let s = this.Aenv[p];
        for (const c of this.circuits) if (c.i !== 0) s += c.i * c.A[p];
        comb[p] = s;
      }
    }
    const shown = this.bodies.filter((b) => b.showField);
    for (let j = 0; j < g.rows; j++) {
      for (let i = 0; i < g.cols; i++) {
        const p = (i + pad) + nx * (j + pad), q = i + g.cols * j;
        const a00 = comb[p], a10 = comb[p + 1], a01 = comb[p + nx], a11 = comb[p + nx + 1];
        out[1] = (a01 - a00 + a11 - a10) / (2 * h);
        out[2] = -(a10 - a00 + a11 - a01) / (2 * h);
        for (const b of shown) b.fieldAt((i + 0.5) * h, (j + 0.5) * h, out);
        bx[q] = out[1]; by[q] = out[2];
      }
    }
  }

  // Total field a small test compass would feel at a bench point.
  probe(px, py, except = null) {
    const out = [0, 0, 0];
    this.sample(this.Aenv, px, py, out);
    for (const c of this.circuits) if (c.i !== 0) { const o = [0, 0, 0]; this.sample(c.A, px, py, o); out[1] += c.i * o[1]; out[2] += c.i * o[2]; }
    for (const b of this.bodies) if (b !== except) b.fieldAt(px, py, out);
    return [out[1], out[2]];
  }
}

function gauss(M, n) {
  for (let c = 0; c < n; c++) {
    let piv = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[piv][c])) piv = r;
    [M[c], M[piv]] = [M[piv], M[c]];
    const d = M[c][c];
    for (let r = c + 1; r < n; r++) {
      const f = M[r][c] / d;
      if (f === 0) continue;
      for (let q = c; q <= n; q++) M[r][q] -= f * M[c][q];
    }
  }
  const x = new Float64Array(n);
  for (let r = n - 1; r >= 0; r--) {
    let s = M[r][n];
    for (let q = r + 1; q < n; q++) s -= M[r][q] * x[q];
    x[r] = s / M[r][r];
  }
  return x;
}
