// What "done" means for a level, kept apart from drawing so it can be tested.
//   hold: needle stays inside [min, max] degrees for `seconds`
//   kick: needle touches both marks (+a and -a) since the last edit
//   lamp: lamp power stays above `watts` for `seconds`
//   flash: `count` separate pulses of at least `joules` through the lamp
//   none: never done (the free bench)

export function makeGoal(def, world) {
  const g = { def, done: false, progress: 0, plus: false, minus: false, inside: false, t: 0, flashes: 0, pulse: 0, armed: true, lastJ: 0 };
  g.reset = () => { g.progress = 0; g.plus = g.minus = false; g.t = 0; g.flashes = 0; g.pulse = 0; g.armed = true; };
  g.update = (dt) => {
    if (def.type === 'hold') {
      const d = world.deflection(def.body ?? 0);
      g.inside = d >= def.min && d <= def.max;
      g.t = g.inside ? g.t + dt : 0;
      g.progress = Math.min(1, g.t / def.seconds);
    } else if (def.type === 'kick') {
      const d = world.deflection(def.body ?? 0);
      if (d >= def.mark) g.plus = true;
      if (d <= -def.mark) g.minus = true;
      g.progress = (g.plus ? 0.5 : 0) + (g.minus ? 0.5 : 0);
    } else if (def.type === 'lamp') {
      const p = world.circuits[def.circuit ?? 0].powerAvg;
      g.inside = p >= def.watts;
      g.level = p / def.watts;
      g.t = g.inside ? g.t + dt : 0;
      g.progress = Math.min(1, g.t / def.seconds);
    } else if (def.type === 'flash') {
      const c = world.circuits[def.circuit ?? 0];
      g.pulse = g.pulse * Math.exp(-dt / 0.25) + (c.lampJ - g.lastJ);
      g.lastJ = c.lampJ;
      g.level = g.pulse / def.joules;
      if (g.armed && g.pulse >= def.joules) { g.flashes++; g.armed = false; }
      if (g.pulse < def.joules / 4) g.armed = true;
      g.progress = Math.min(1, g.flashes / def.count);
    }
    if (g.progress >= 1) g.done = true;
  };
  return g;
}
