// Symmetric 9-point operators on a structured node grid, Galerkin multigrid
// with alternating zebra line Gauss-Seidel, and preconditioned CG.
//
// Storage (symmetric): c[p] diagonal, e[p] = A[p,p+1], n[p] = A[p,p+nx],
// ne[p] = A[p,p+nx+1], nw[p] = A[p,p+nx-1]. Boundary nodes are identity rows
// with no couplings, so every solve is a zero-Dirichlet solve.

function makeLevel(nx, ny) {
  const N = nx * ny, f = () => new Float64Array(N);
  return { nx, ny, N, c: f(), e: f(), n: f(), ne: f(), nw: f(),
    dix: f(), diy: f(), x: f(), b: f(), r: f() };
}

// Fine operator from cell reluctivities on a tensor grid (5-point finite volume).
export function assemble(grid, nu) {
  const { nx, ny, ncx, ncy, dx, dy } = grid;
  const L = makeLevel(nx, ny);
  const { c, e, n } = L;
  for (let j = 0; j < ncy; j++) {
    for (let i = 0; i < ncx; i++) {
      const v = nu[i + ncx * j];
      const kx = v * dy[j] / (2 * dx[i]), ky = v * dx[i] / (2 * dy[j]);
      const p = i + nx * j, q = p + nx;
      e[p] -= kx; e[q] -= kx; n[p] -= ky; n[p + 1] -= ky;
      c[p] += kx + ky; c[p + 1] += kx + ky; c[q] += kx + ky; c[q + 1] += kx + ky;
    }
  }
  finishLevel(L);
  return L;
}

function isB(L, p) {
  const i = p % L.nx, j = (p - i) / L.nx;
  return i === 0 || j === 0 || i === L.nx - 1 || j === L.ny - 1;
}

// Cut couplings to the boundary, make boundary rows identity, factor the lines.
function finishLevel(L) {
  const { nx, ny, N, c, e, n, ne, nw, dix, diy } = L;
  for (let p = 0; p < N; p++) {
    const b = isB(L, p);
    if (b) c[p] = 1;
    if (b || p + 1 >= N || isB(L, p + 1)) e[p] = 0;
    if (b || p + nx >= N || isB(L, p + nx)) n[p] = 0;
    if (b || p + nx + 1 >= N || isB(L, p + nx + 1)) ne[p] = 0;
    if (b || p + nx - 1 >= N || isB(L, p + nx - 1)) nw[p] = 0;
  }
  // Thomas pivots: x-lines use e as off-diagonal, y-lines use n.
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const p = i + nx * j;
      dix[p] = 1 / (c[p] - (i > 0 ? e[p - 1] * e[p - 1] * dix[p - 1] : 0));
    }
  }
  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < ny; j++) {
      const p = i + nx * j;
      diy[p] = 1 / (c[p] - (j > 0 ? n[p - nx] * n[p - nx] * diy[p - nx] : 0));
    }
  }
}

const W3 = [0.5, 1, 0.5];
const WV = new Float64Array(49); // prolongation weights of one coarse node, padded 7x7
for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) WV[(a + 3) + 7 * (b + 3)] = W3[a + 1] * W3[b + 1];

function coarsen(F) {
  const nx = F.nx, nxc = (F.nx - 1) / 2 + 1, nyc = (F.ny - 1) / 2 + 1;
  const C = makeLevel(nxc, nyc);
  const { c, e, n, ne, nw } = F;
  const y = new Float64Array(25);
  const Y = (a, b) => y[(a + 2) + 5 * (b + 2)];
  for (let J = 1; J < nyc - 1; J++) {
    for (let I = 1; I < nxc - 1; I++) {
      // y = A * (P e_IJ) on the 5x5 fine patch around (2I, 2J)
      for (let b = -2; b <= 2; b++) {
        for (let a = -2; a <= 2; a++) {
          const i = 2 * I + a, j = 2 * J + b;
          let s = 0;
          if (i > 0 && j > 0 && i < F.nx - 1 && j < F.ny - 1) {
            const p = i + nx * j, w = (a + 3) + 7 * (b + 3);
            s = c[p] * WV[w] + e[p] * WV[w + 1] + e[p - 1] * WV[w - 1]
              + n[p] * WV[w + 7] + n[p - nx] * WV[w - 7]
              + ne[p] * WV[w + 8] + ne[p - nx - 1] * WV[w - 8]
              + nw[p] * WV[w + 6] + nw[p - nx + 1] * WV[w - 6];
          }
          y[(a + 2) + 5 * (b + 2)] = s;
        }
      }
      // (P^T y) at coarse neighbours (di, dj)
      const R = (di, dj) => {
        let s = 0;
        for (let b = -1; b <= 1; b++) {
          const bb = 2 * dj + b; if (bb < -2 || bb > 2) continue;
          for (let a = -1; a <= 1; a++) {
            const aa = 2 * di + a; if (aa < -2 || aa > 2) continue;
            s += W3[a + 1] * W3[b + 1] * Y(aa, bb);
          }
        }
        return s;
      };
      const P = I + nxc * J;
      C.c[P] = R(0, 0); C.e[P] = R(1, 0); C.n[P] = R(0, 1); C.ne[P] = R(1, 1); C.nw[P] = R(-1, 1);
    }
  }
  finishLevel(C);
  return C;
}

export function buildHierarchy(grid, nu) {
  const levels = [assemble(grid, nu)];
  for (;;) {
    const F = levels[levels.length - 1];
    if ((F.nx - 1) % 2 || (F.ny - 1) % 2 || F.nx <= 5 || F.ny <= 5) break;
    levels.push(coarsen(F));
  }
  const N = levels[0].N, f = () => new Float64Array(N);
  return { levels, cg: { r: f(), z: f(), p: f(), q: f() } };
}

// out = A x (interior rows; boundary rows give x itself)
export function apply(L, x, out) {
  const { nx, ny, c, e, n, ne, nw } = L;
  for (let j = 1; j < ny - 1; j++) {
    for (let p = 1 + nx * j, end = nx - 1 + nx * j; p < end; p++) {
      out[p] = c[p] * x[p] + e[p] * x[p + 1] + e[p - 1] * x[p - 1]
        + n[p] * x[p + nx] + n[p - nx] * x[p - nx]
        + ne[p] * x[p + nx + 1] + ne[p - nx - 1] * x[p - nx - 1]
        + nw[p] * x[p + nx - 1] + nw[p - nx + 1] * x[p - nx + 1];
    }
  }
}

function xLines(L, parity) {
  const { nx, ny, c, e, n, ne, nw, dix, x, b, r } = L;
  for (let j = 1 + parity; j < ny - 1; j += 2) {
    const p0 = nx * j;
    let prev = 0;
    for (let i = 1; i < nx - 1; i++) {
      const p = p0 + i;
      const rhs = b[p] - (n[p] * x[p + nx] + n[p - nx] * x[p - nx]
        + ne[p] * x[p + nx + 1] + ne[p - nx - 1] * x[p - nx - 1]
        + nw[p] * x[p + nx - 1] + nw[p - nx + 1] * x[p - nx + 1]);
      prev = rhs - e[p - 1] * dix[p - 1] * prev;
      r[p] = prev;
    }
    let nxt = 0;
    for (let i = nx - 2; i >= 1; i--) {
      const p = p0 + i;
      nxt = (r[p] - e[p] * nxt) * dix[p];
      x[p] = nxt;
    }
  }
}

function yLines(L, parity) {
  const { nx, ny, c, e, n, ne, nw, diy, x, b, r } = L;
  for (let i = 1 + parity; i < nx - 1; i += 2) {
    let prev = 0;
    for (let j = 1; j < ny - 1; j++) {
      const p = i + nx * j;
      const rhs = b[p] - (e[p] * x[p + 1] + e[p - 1] * x[p - 1]
        + ne[p] * x[p + nx + 1] + ne[p - nx - 1] * x[p - nx - 1]
        + nw[p] * x[p + nx - 1] + nw[p - nx + 1] * x[p - nx + 1]);
      prev = rhs - n[p - nx] * diy[p - nx] * prev;
      r[p] = prev;
    }
    let nxt = 0;
    for (let j = ny - 2; j >= 1; j--) {
      const p = i + nx * j;
      nxt = (r[p] - n[p] * nxt) * diy[p];
      x[p] = nxt;
    }
  }
}

function pre(L) { xLines(L, 0); xLines(L, 1); yLines(L, 0); yLines(L, 1); }
function post(L) { yLines(L, 1); yLines(L, 0); xLines(L, 1); xLines(L, 0); }

function vcycle(levels, l) {
  const F = levels[l];
  if (l === levels.length - 1) { pre(F); post(F); pre(F); post(F); return; }
  pre(F);
  const C = levels[l + 1], { nx, ny, x, b, r } = F, nxc = C.nx, nyc = C.ny;
  apply(F, x, r);
  for (let j = 1; j < ny - 1; j++) for (let p = 1 + nx * j, end = nx - 1 + nx * j; p < end; p++) r[p] = b[p] - r[p];
  for (let j = 0; j < ny; j++) { r[nx * j] = 0; r[nx - 1 + nx * j] = 0; }
  for (let i = 0; i < nx; i++) { r[i] = 0; r[i + nx * (ny - 1)] = 0; }
  C.x.fill(0); C.b.fill(0);
  for (let J = 1; J < nyc - 1; J++) {
    for (let I = 1; I < nxc - 1; I++) {
      const p = 2 * I + nx * 2 * J;
      C.b[I + nxc * J] = r[p] + 0.5 * (r[p - 1] + r[p + 1] + r[p - nx] + r[p + nx])
        + 0.25 * (r[p - nx - 1] + r[p - nx + 1] + r[p + nx - 1] + r[p + nx + 1]);
    }
  }
  vcycle(levels, l + 1);
  const xc = C.x;
  for (let J = 0; J < nyc - 1; J++) {
    for (let I = 0; I < nxc - 1; I++) {
      const P = I + nxc * J, p = 2 * I + nx * 2 * J;
      const a = xc[P], bb = xc[P + 1], cc = xc[P + nxc], d = xc[P + nxc + 1];
      x[p] += a;
      x[p + 1] += 0.5 * (a + bb);
      x[p + nx] += 0.5 * (a + cc);
      x[p + nx + 1] += 0.25 * (a + bb + cc + d);
    }
  }
  // boundary nodes stay zero
  for (let j = 0; j < ny; j++) { x[nx * j] = 0; x[nx - 1 + nx * j] = 0; }
  for (let i = 0; i < nx; i++) { x[i] = 0; x[i + nx * (ny - 1)] = 0; }
  post(F);
}

function precond(H, r, z) {
  const F = H.levels[0];
  F.b.set(r); F.x.fill(0);
  vcycle(H.levels, 0);
  z.set(F.x);
}

function dot(a, b) { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; }

// Solve A x = b (zero Dirichlet; boundary entries of b are ignored), warm
// started from x. Stops when |r| <= tol*|b| or |r| <= atol. Returns iterations.
export function solve(H, b, x, { tol = 1e-8, atol = 0, maxit = 60 } = {}) {
  const F = H.levels[0], { nx, ny } = F, { r, z, p, q } = H.cg;
  for (let j = 0; j < ny; j++) { x[nx * j] = 0; x[nx - 1 + nx * j] = 0; }
  for (let i = 0; i < nx; i++) { x[i] = 0; x[i + nx * (ny - 1)] = 0; }
  r.fill(0);
  apply(F, x, r);
  let bb = 0;
  for (let j = 1; j < ny - 1; j++) for (let k = 1 + nx * j, end = nx - 1 + nx * j; k < end; k++) { r[k] = b[k] - r[k]; bb += b[k] * b[k]; }
  const stop = Math.max(tol * tol * bb, atol * atol);
  let rr = dot(r, r);
  if (rr <= stop) return 0;
  precond(H, r, z);
  p.set(z);
  let rz = dot(r, z), it = 0;
  q.fill(0);
  while (it < maxit) {
    it++;
    apply(F, p, q);
    const alpha = rz / dot(p, q);
    for (let k = 0; k < x.length; k++) { x[k] += alpha * p[k]; r[k] -= alpha * q[k]; }
    rr = dot(r, r);
    if (rr <= stop) break;
    precond(H, r, z);
    const rzNew = dot(r, z), beta = rzNew / rz;
    rz = rzNew;
    for (let k = 0; k < x.length; k++) p[k] = z[k] + beta * p[k];
  }
  return it;
}
