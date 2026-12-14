import test from 'node:test';
import assert from 'node:assert/strict';
import { makeGrid, MU0, NU0 } from '../src/engine/grid.js';
import { buildHierarchy, solve } from '../src/engine/mg.js';
import { Magnet, SHAPES, stripField } from '../src/engine/magnet.js';
import { World, TURNS } from '../src/engine/world.js';

const near = (a, b, rel, msg) => assert.ok(Math.abs(a - b) <= rel * Math.abs(b), `${msg ?? ''} got ${a}, want ${b}`);

test('multigrid converges fast, also with iron', () => {
  const g = makeGrid({ cols: 96, rows: 64, h: 0.0025 });
  const nu = new Float64Array(g.ncx * g.ncy).fill(NU0);
  for (let j = 20; j < 40; j++) for (let i = 30; i < 34; i++) nu[g.cell(i, j)] = NU0 / 1000;
  for (let j = 20; j < 24; j++) for (let i = 30; i < 70; i++) nu[g.cell(i, j)] = NU0 / 1000;
  const H = buildHierarchy(g, nu), b = new Float64Array(g.n), x = new Float64Array(g.n);
  b[g.node(40, 30)] = 1; b[g.node(60, 50)] = -1;
  const t = performance.now(), its = solve(H, b, x, { tol: 1e-8 });
  console.log('  iron PCG its', its, 'ms', (performance.now() - t).toFixed(1));
  assert.ok(its < 25, `its ${its}`);
});

test('line current: B = mu0 I / 2 pi r', () => {
  const w = new World({ cols: 96, rows: 64, h: 0.0025, earth: [0, 0], circuits: [{ emf: 1 }] });
  w.paint(48, 32, { kind: 'wire', circuit: 0, sign: 1 });
  w.rebuild();
  const c = w.circuits[0], x0 = 48.5 * 0.0025, y0 = 32.5 * 0.0025;
  for (const r of [0.01, 0.03, 0.06]) {
    const o = [0, 0, 0];
    w.sample(c.A, x0, y0 + r, o);
    near(o[1], -MU0 * TURNS / (2 * Math.PI * r), 0.03, `r=${r}`);
    assert.ok(Math.abs(o[2]) < 0.02 * Math.abs(o[1]));
  }
});

test('strip field matches numeric integration', () => {
  const o = [0, 0, 0], K = 1000, n = 4000;
  stripField(0.013, 0.021, -0.01, 0.002, 0.02, 0.009, K, o);
  let bx = 0, by = 0;
  for (let k = 0; k < n; k++) {
    const f = (k + 0.5) / n, x = -0.01 + 0.03 * f, y = 0.002 + 0.007 * f, dl = Math.hypot(0.03, 0.007) / n;
    const rx = 0.013 - x, ry = 0.021 - y, r2 = rx * rx + ry * ry, c = MU0 * K * dl / (2 * Math.PI * r2);
    bx += -c * ry; by += c * rx;
  }
  near(o[1], bx, 1e-5); near(o[2], by, 1e-5);
});

test('magnet far field is a 2-D dipole along its axis', () => {
  const m = new Magnet({ x: 0, y: 0, poly: SHAPES.diamond(0.04, 0.005), M: 4e5, depth: 0.05 }), o = [0, 0, 0];
  m.fieldAt(0.3, 0, o);
  const mPerLen = 4e5 * m.area;                // dipole moment per unit depth
  near(o[1], MU0 * mPerLen / (2 * Math.PI * 0.09), 0.02);
});

test('needle settles along Earth, then tan(phi) = B_wire / B_earth', () => {
  const def = { cols: 96, rows: 64, h: 0.0025, earth: [0, 18e-6],
    circuits: [{ emf: 1.1, rint: 2, rline: 20, key: true }],
    bodies: [{ x: 0.12, y: 0.08, len: 0.04, wid: 0.005, theta: 1.0, zeta: 0.3 }] };
  const w = new World(def), n = w.bodies[0];
  w.paint(48, 14, { kind: 'wire', circuit: 0, sign: 1 });
  let crossings = 0, last = 0, prev = n.theta - Math.PI / 2;
  for (let k = 0; k < 60 * 12; k++) {
    w.step(1 / 60);
    const d = n.theta - Math.PI / 2;
    if (d * prev < 0) { crossings++; last = w.time; }
    prev = d;
  }
  console.log('  inertia', n.inertia.toExponential(2), 'crossings', crossings, 'theta', n.theta.toFixed(4));
  near(n.theta, Math.PI / 2, 0.01, 'rest');
  const c = w.circuits[0];
  c.keyDown = true;
  for (let k = 0; k < 60 * 15; k++) w.step(1 / 60);
  const r = 0.08 - 14.5 * 0.0025, Bw = MU0 * c.i * TURNS / (2 * Math.PI * r);
  console.log('  i', c.i.toFixed(4), 'R', (1.1 / c.i).toFixed(2), 'phi deg', ((n.theta - Math.PI / 2) * 57.3).toFixed(2), 'copper', c.copper.toFixed(2));
  near(c.i, 1.1 / (22 + c.rwire), 0.01, 'current');
  near(Math.tan(n.theta - Math.PI / 2), Bw / 18e-6, 0.15, "deflection"); // needle is long compared with its distance
  assert.ok(w.zinc() > 0);
});

test('coil torque on a magnet equals i dLambda/dtheta', () => {
  const w = new World({ cols: 96, rows: 64, h: 0.0025, earth: [0, 0], circuits: [{ emf: 1 }],
    bodies: [{ x: 0.12, y: 0.08, len: 0.04, wid: 0.006, theta: 0.4 }] });
  for (let j = 30; j < 34; j++) { w.paint(60, j, { kind: 'wire', circuit: 0, sign: 1 }); w.paint(36, j, { kind: 'wire', circuit: 0, sign: -1 }); }
  for (let j = 36; j < 40; j++) for (let i = 40; i < 56; i++) w.paint(i, j, { kind: 'iron' });
  w.rebuild();
  const c = w.circuits[0], b = w.bodies[0], g = w.grid;
  const direct = b.torque((px, py, o) => w.sample(c.A, px, py, o), g.h / 8);
  const lam = () => { let s = 0; const o = [0, 0, 0];
    for (let q = 0; q < c.supp.length; q++) { const p = c.supp[q], i = p % g.nx; o[0] = 0; b.fieldAt(g.xs[i], g.ys[(p - i) / g.nx], o); s += c.suppW[q] * o[0]; }
    return w.depth * s; };
  b.theta = 0.4 + 1e-4; const lp = lam(); b.theta = 0.4 - 1e-4; const lm = lam(); b.theta = 0.4;
  console.log('  direct', direct.toExponential(4), 'dLambda', ((lp - lm) / 2e-4).toExponential(4));
  near((lp - lm) / 2e-4, direct, 0.03);
});

test('a spinning magnet in a shorted coil only loses energy', () => {
  const w = new World({ cols: 96, rows: 64, h: 0.0025, earth: [0, 0], circuits: [{ emf: 0, rint: 0.05 }],
    bodies: [{ x: 0.12, y: 0.08, len: 0.04, wid: 0.01, theta: 0 }] });
  for (let j = 28; j < 36; j++) for (let d = 0; d < 3; d++) {
    w.paint(60 + d, j, { kind: 'wire', circuit: 0, sign: 1 }); w.paint(35 - d, j, { kind: 'wire', circuit: 0, sign: -1 });
  }
  const b = w.bodies[0];
  b.omega = 40;
  let prev = Infinity, peak = 0;
  for (let k = 0; k < 240; k++) {
    w.step(1 / 240);
    const i = w.circuits[0].i, E = 0.5 * b.inertia * b.omega ** 2 + 0.5 * w.L[0][0] * i * i;
    assert.ok(E <= prev * (1 + 1e-9), `energy rose at step ${k}: ${E} > ${prev}`);
    prev = E; peak = Math.max(peak, Math.abs(i));
  }
  console.log('  omega 40 ->', b.omega.toFixed(2), 'peak i', peak.toFixed(3), 'L', w.L[0][0].toExponential(2));
  assert.ok(b.omega < 39 && peak > 0.01);
});

test('iron concentrates flux', () => {
  const w = new World({ cols: 96, rows: 64, h: 0.0025, earth: [0, 18e-6] });
  for (let j = 12; j < 52; j++) for (let i = 46; i < 50; i++) w.paint(i, j, { kind: 'iron' });
  w.rebuild();
  const o = [0, 0, 0];
  w.sample(w.Aenv, 0.12, 0.08, o);
  console.log('  B in bar / B earth', (o[2] / 18e-6).toFixed(2), 'iron g', w.ironMass.toFixed(1));
  assert.ok(o[2] > 5 * 18e-6);
});
