import { makeGoal } from '../src/levels/goals.js';
import { World } from '../src/engine/world.js';

export function play(level, ops, seconds = 9) {
  const w = new World(structuredClone(level)), goal = makeGoal(level.goal, w);
  let painted = 0;
  for (const op of ops) w.fillRect(op.rect, (q) => {
    const i = q % w.grid.cols, j = (q - i) / w.grid.cols;
    if (w.paint(i, j, op)) painted++;
  });
  const script = level.play ?? [[1, true]];
  let peak = 0, low = 0, rest = null, pmax = 0;
  for (let k = 0; k < seconds * 60; k++) {
    const t = k / 60;
    let down = false;
    for (const [at, d] of script) if (t >= at) down = d;
    for (const c of w.circuits) c.keyDown = down;
    w.crank = down;
    w.step(1 / 60);
    goal.update(1 / 60);
    const d = w.bodies.length ? w.deflection(0) : 0;
    if (t < 1) rest = d;
    peak = Math.max(peak, d); low = Math.min(low, d);
    pmax = Math.max(pmax, ...w.circuits.map((c) => c.powerAvg));
  }
  return { w, goal, painted, rest, end: w.bodies.length ? w.deflection(0) : 0, flashes: goal.flashes, lampJ: w.circuits.map((c) => c.lampJ.toExponential(2)), peak, low, pmax };
}

export const info = (x) => `rest ${x.rest.toFixed(1)} end ${x.end.toFixed(1)} peak ${x.peak.toFixed(1)} low ${x.low.toFixed(1)} i ${x.w.circuits.map((c) => c.i.toExponential(2))} lamp ${x.pmax.toFixed(3)} J ${x.lampJ} flashes ${x.flashes} Cu ${x.w.copper.toFixed(0)} Fe ${x.w.ironMass.toFixed(0)} painted ${x.painted} done ${x.goal.done}`;
