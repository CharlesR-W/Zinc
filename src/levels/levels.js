// Levels. Bench cells are 2.5 mm; (i, j) counts from the bottom-left, j up.
// Rects are [i0, j0, i1, j1], inclusive. `solution` and `cheats` are replayed
// by test/levels.test.js: a solution must win, a cheat must not.

const BENCH = { cols: 96, rows: 64, h: 0.0025, earth: [0, 18e-6] };
const needle = (x, y, more = {}) => ({ kind: 'needle', x, y, len: 0.04, wid: 0.003, M: 5e4, period: 1.2, zeta: 0.35, ...more });
const cell = (more = {}) => ({ emf: 1.1, rint: 2, key: true, ...more });
const up = (rect, circuit = 0) => ({ rect, kind: 'wire', circuit, sign: 1 });
const down = (rect, circuit = 0) => ({ rect, kind: 'wire', circuit, sign: -1 });
const iron = (rect) => ({ rect, kind: 'iron' });

export const LEVELS = [
  { // a current turns the needle; more wire, or nearer, turns it further
    id: 'wire', ...BENCH,
    circuits: [cell({ rline: 20 })],
    bodies: [needle(0.12, 0.08)],
    tools: ['up'],
    hint: [48, 21],
    goal: { type: 'hold', min: 25, max: 45, seconds: 1.5 },
    par: { copper: 45 },
    solution: [up([47, 21, 49, 21])],
    cheats: [[up([47, 21, 47, 21])], [up([60, 30, 62, 33])]],
  },
  { // the other direction of current turns it the other way
    id: 'reverse', ...BENCH,
    circuits: [cell({ rline: 20 })],
    bodies: [needle(0.12, 0.08)],
    zones: [[30, 8, 66, 21]],
    tools: ['up', 'down'],
    goal: { type: 'hold', min: -45, max: -25, seconds: 1.5 },
    par: { copper: 45 },
    solution: [down([47, 21, 49, 21])],
    cheats: [[up([47, 21, 49, 21])]],
  },
  { // a feeble current: out on one side and back on the other add up
    id: 'multiplier', ...BENCH,
    circuits: [cell({ rline: 300 })],
    bodies: [needle(0.12, 0.08)],
    zones: [[40, 19, 55, 21], [40, 42, 55, 44]],
    tools: ['up', 'down'],
    goal: { type: 'hold', min: 35, max: 65, seconds: 1.5 },
    par: { copper: 450 },
    solution: [up([40, 19, 55, 21]), down([40, 42, 55, 44])],
    cheats: [[up([40, 19, 55, 21])], [up([40, 19, 55, 21]), up([40, 42, 55, 44])]],
  },
  { // iron gathers a coil's field and throws it across the bench
    id: 'iron', ...BENCH,
    circuits: [cell({ rline: 30 })],
    bodies: [needle(0.195, 0.08)],
    zones: [[6, 27, 48, 36]],
    tools: ['up', 'down', 'iron'],
    goal: { type: 'hold', min: -65, max: -35, seconds: 1.5 },
    par: { copper: 100, iron: 380 },
    solution: [iron([10, 30, 47, 33]), up([14, 34, 43, 34]), down([14, 29, 43, 29])],
    cheats: [
      [up([14, 34, 43, 34]), down([14, 29, 43, 29])],
      [iron([10, 30, 47, 33])],
      [up([6, 32, 48, 36]), down([6, 27, 48, 31])],
    ],
  },
  { // a changing current in one coil drives a pulse in another, through shared iron
    id: 'induction', ...BENCH,
    circuits: [cell({ rline: 2 }), { emf: 0, rint: 0, lamp: { r: 5 } }],
    bodies: [],
    fixed: [
      { rect: [34, 20, 37, 43], mat: 'iron' }, { rect: [58, 20, 61, 43], mat: 'iron' },
      { rect: [34, 20, 61, 23], mat: 'iron' }, { rect: [34, 40, 61, 43], mat: 'iron' },
    ],
    tools: ['up', 'down', 'up1', 'down1'],
    goal: { type: 'flash', circuit: 1, joules: 2e-4, count: 4 },
    par: { copper: 80 },
    play: [[1, true], [2, false], [3, true], [4, false], [5, true], [6, false]],
    solution: [
      up([33, 26, 33, 37]), down([38, 26, 38, 37]),
      up([57, 26, 57, 37], 1), down([62, 26, 62, 37], 1),
    ],
    cheats: [
      [up([33, 26, 33, 37]), down([38, 26, 38, 37])],
      [up([57, 26, 57, 37], 1), down([62, 26, 62, 37], 1)],
      [up([10, 26, 10, 37]), down([15, 26, 15, 37]), up([80, 26, 80, 37], 1), down([85, 26, 85, 37], 1)],
    ],
  },
  { // a moving magnet drives a current: turn the crank, light the lamp
    id: 'generator', ...BENCH, gain: 0.012,
    circuits: [{ emf: 0, rint: 0, lamp: { r: 4 } }],
    bodies: [{ kind: 'rotor', x: 0.12, y: 0.08, shape: 'bar', len: 0.036, wid: 0.014, M: 1e6, drive: { omega: 12.57 }, showField: true }],
    tools: ['up', 'down', 'iron'],
    goal: { type: 'lamp', watts: 0.03, seconds: 2 },
    par: { copper: 130, iron: 0 },
    solution: [up([58, 26, 59, 37]), down([36, 26, 37, 37])],
    cheats: [[up([58, 26, 59, 37]), up([36, 26, 37, 37])], [up([58, 29, 58, 34]), down([37, 29, 37, 34])]],
  },
  { // no goal: a cell with a key, a lamp, a compass, every tool
    id: 'free', ...BENCH,
    circuits: [cell({ rline: 10 }), { emf: 0, rint: 0, lamp: { r: 5 } }],
    bodies: [needle(0.19, 0.08)],
    tools: ['up', 'down', 'up1', 'down1', 'iron'],
    goal: { type: 'none' },
    solution: [], cheats: [],
  },
];
