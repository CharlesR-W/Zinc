# ZINC

A construction game about electromagnetism, 1820–1870 (epilogue to 1888).
You paint copper, iron and steel onto a workbench, wire them to cells, keys,
jars and contacts, and pass the client's tests. Motors, transformers, relays
and galvanometers are never built in: they appear because the tests can't be
passed any other way. Builds are scored on **ZINC** (what your cells
dissolved), **COPPER** and **IRON**.

Second of four small physics games after
[MACHINE EPSILON](../MachineEpsilon/DESIGN.md); in the spirit of KOHCTPYKTOP.

- **Two layers.** The bench plane runs a 2-D magnetoquasistatic field solver:
  saturating and hysteretic iron, eddy currents, rigid needles, rotors and
  armatures moved by the computed forces. The wiring layer is a circuit:
  polarizing Voltaic cells, Daniell cells, thermopiles, keys, mercury cups,
  commutators, Leyden jars, resistance coils and an Atlantic cable.
- **Four verbs.** Build, Measure (value ± σ against a hidden truth drawn per
  save), Diagnose, Standardize.
- **Earned instruments.** You start with a compass, iron filings, an
  electroscope and the galvanometer you build yourself. Lines of force are
  earned by measuring them.
- **The payoff.** Measure a Leyden jar's charge in two mechanically defined
  units; their ratio is 3 × 10⁸, in units of a speed. The game never says so.

Static web app (plain ES modules), no build step.

## Status

A small playable version exists: open `index.html` through the page server
(`http://zinc-2206d5.localhost:8771/index.html`). It is a deliberate cut of
[`DESIGN.md`](DESIGN.md), which remains the long-term plan.

Six levels on one live bench: a wire turns a compass; the other direction
turns it the other way; many turns on both sides multiply a feeble current;
an iron core throws a coil's field across the bench; a changing current
flashes a lamp through shared iron; a cranked magnet lights a lamp.

A seventh bench has no goal: a cell and key, a lamp, a compass, every tool.

- Drag with the left button to lay a rectangle of the selected piece; the
  right button erases the same way. The field follows while you drag.
- Hold Space to close the circuit or turn the crank. On the strip under the
  bench, a tap on the key latches it and a long press holds it.
- `1`–`6` pick a tool, `Z` undoes, `R` clears the bench, `M` mutes, arrow
  keys change level.

What the pictures mean: filings and small arrowheads show the field; iron
glows and carries dark arrowheads where it is carrying flux; on a compass,
the yellow arrow is Earth's pull and the wire-coloured arrow from its tip is
what the wire and iron add, so the needle lies along the two laid end to end;
levels with a lamp have a chart of each circuit's current over the last five
seconds.

What the cut leaves out: saturation and hysteresis (iron is linear), eddy
currents, player-shaped moving parts, the Measure / Diagnose / Standardize
verbs, the motor.

## Code

- `src/engine/`: field solver (multigrid-preconditioned CG on a stretched
  grid), analytic magnets, circuits and rigid bodies coupled through one
  linkage function (`world.js`).
- `src/levels/`: level definitions with a reference solution and known wrong
  answers each; `goals.js` decides when a level is done.
- `src/ui/`: filings shader, bench overlay, apparatus strip, main loop.
- `npm test`: physics checks and, for every level, that the solution wins
  and the wrong answers do not.
- `dev/shot.sh out.png "selftest=all" 30000`: solves every level in headless
  Chromium with synthetic mouse and keyboard and prints what happened
  (`"level=1&selftest=1"` walks level 1 step by step; a query such as
  `"level=4&solve=1&hold=1"` gives a picture of a solved level).
- `node dev/realtime.mjs "level=4&selftest=perf"`: frame rate of one level in
  real time.
