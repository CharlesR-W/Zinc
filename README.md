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

Static web app (plain ES modules + Web Workers), no build step to serve.

## Status

Design only. Read [`DESIGN.md`](DESIGN.md). Build order (DESIGN §10):

1. **Solver spike**: go/no-go on field + circuit + moving-body throughput.
2. **Vertical slice**: 1.1 DETECT (Build), 2.2 DEAD BEAT (Standardize),
   2.3 THROW (Measure), played end to end by a physicist and an
   algebra-level player before anything else is written.
