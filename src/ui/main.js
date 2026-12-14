// ZINC: one live bench. Paint wire and iron, hold the key, watch the field.

import { World } from '../engine/world.js';
import { LEVELS } from '../levels/levels.js';
import { makeGoal } from '../levels/goals.js';
import { createFilings } from './filings.js';
import { createBench, COLORS, COPPER_UP, COPPER_DOWN } from './bench.js';
import { createStrip } from './strip.js';
import { createSound } from './sound.js';

const $ = (id) => document.getElementById(id);
const SAVE = 'zinc.v1';
const FIELD_GAIN = 3;                      // filings begin to respond at a few microtesla
const params = new URLSearchParams(location.search);

const S = {
  world: null, level: null, goal: null, tool: null, toolColor: '#fff', hover: null, hint: null, nudge: null, ghost: null, winT: null,
  bx: null, by: null, rect: null, deny: -9, levelT: 0, keyDown: false,
  trace: { n: 300, head: 0, data: [] },
  perf: { frames: 0, ms: 0 },                // frames drawn and script time spent in them      // last 5 s of each circuit's current, 60 per second
};
let save = {};
try { save = JSON.parse(localStorage.getItem(SAVE)) ?? {}; } catch { save = {}; }
save.levels ??= {};
const store = () => { try { localStorage.setItem(SAVE, JSON.stringify(save)); } catch { /* private mode */ } };

const filings = createFilings($('filings'));
const bench = createBench($('overlay'), S);
const strip = createStrip($('strip'), S);
const sound = createSound(!!save.muted);
let held = false, latched = false, fx = null, fy = null, index = 0, now = 0, dirty = false, traceAcc = 0;
let stroke = null;                         // the drag in progress
let wasDown = false, stillT = 0;
const undo = [];

const TOOLS = {
  up: { kind: 'wire', circuit: 0, sign: 1 }, down: { kind: 'wire', circuit: 0, sign: -1 },
  up1: { kind: 'wire', circuit: 1, sign: 1 }, down1: { kind: 'wire', circuit: 1, sign: -1 },
  iron: { kind: 'iron' }, erase: { kind: 'erase' },
};
function toolIcon(name) {
  const t = TOOLS[name];
  if (t.kind === 'wire') {
    const mark = t.sign > 0 ? '<circle cx="12" cy="12" r="3.2" fill="#2a1608"/>' : '<path d="M8 8l8 8M8 16l8-8" stroke="#f3d9b8" stroke-width="2.6" stroke-linecap="round"/>';
    return `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5" fill="${t.sign > 0 ? COPPER_UP : COPPER_DOWN}" stroke="${COLORS[t.circuit]}" stroke-width="2.6"/>${mark}</svg>`;
  }
  // iron: a block of bench cells, drawn as they look on the bench
  if (t.kind === 'iron') return '<svg viewBox="0 0 24 24"><path d="M2 9h20v10H2z" fill="#8a96a3"/><path d="M2 19V9h20" fill="none" stroke="#d3dae0" stroke-width="1.6"/><path d="M22 9v10H2" fill="none" stroke="#4a535c" stroke-width="1.6"/><path d="M7 9v10M12 9v10M17 9v10M2 14h20" stroke="#6d7985" stroke-width="0.8"/></svg>';
  // erase: also what the right mouse button does
  return '<svg viewBox="0 0 24 24"><path d="M4 5l11 11M4 16L15 5" stroke="#d8c6a8" stroke-width="2.4" stroke-linecap="round"/><rect x="16" y="13" width="7" height="10" rx="3.5" fill="none" stroke="#a8977c" stroke-width="1"/><path d="M19.5 13v4h3.5v-0.5a3.5 3.5 0 0 0-3.5-3.5z" fill="#ff8d7a"/></svg>';
}

function selectTool(name) {
  S.tool = name;
  const t = TOOLS[name];
  S.toolColor = t.kind === 'wire' ? COLORS[t.circuit] : t.kind === 'iron' ? '#c9d1d8' : '#ff8d7a';
  for (const b of $('tools').children) b.classList.toggle('on', b.dataset.tool === name);
}

function loadLevel(k) {
  index = Math.max(0, Math.min(LEVELS.length - 1, k));
  const level = LEVELS[index];
  S.level = level;
  S.world = new World(structuredClone(level));
  S.goal = makeGoal(level.goal, S.world);
  const rec = save.levels[level.id];
  if (rec?.bench) S.world.load(rec.bench);
  S.winT = null; S.ghost = null; S.rect = null; S.levelT = now;
  held = latched = false; stroke = null; undo.length = 0;
  const n = S.world.grid.cols * S.world.grid.rows;
  S.bx = new Float32Array(n); S.by = new Float32Array(n); fx = new Float32Array(n); fy = new Float32Array(n);
  S.trace.head = 0; S.trace.data = S.world.circuits.map(() => new Float32Array(S.trace.n));
  save.current = index; store();

  $('tools').innerHTML = '';
  for (const name of [...level.tools, 'erase']) {
    const b = document.createElement('button');
    b.dataset.tool = name; b.innerHTML = toolIcon(name);
    b.onclick = () => selectTool(name);
    $('tools').append(b);
  }
  selectTool(level.tools[0]);
  $('levels').innerHTML = '';
  LEVELS.forEach((l, q) => {
    const b = document.createElement('button');
    b.textContent = l.goal.type === 'none' ? '∞' : q + 1;
    b.className = (save.levels[l.id]?.done ? 'done ' : '') + (q === index ? 'current' : '');
    b.onclick = () => loadLevel(q);
    $('levels').append(b);
  });
  $('next').classList.remove('ready');
  $('bench').classList.remove('enter'); void $('bench').offsetWidth; $('bench').classList.add('enter');
  layout();
  scores();
}

function scores() {
  const w = S.world, par = S.level.par ?? {};
  if (w.ironDirty || w.wireDirty) w.rebuild();
  const row = (cls, v, p) => `<span class="score ${cls} ${p && v > 0 ? (v <= p ? 'under' : 'over') : ''}"><i></i><b>${Math.round(v)}</b><s>${p ? '/ ' + p + ' g' : 'g'}</s></span>`;
  let h = row('cu', w.copper, par.copper);
  if (S.level.tools.includes('iron') && (par.iron || w.ironMass > 0)) h += row('fe', w.ironMass, par.iron);
  $('scores').innerHTML = h;
  $('undo').classList.toggle('off', !undo.length);
}

// once per frame after the bench changed: the solve is too slow to run per pointer event
function edited() {
  const w = S.world;
  if (w.bodies.length && w.bodies[0].kind === 'needle') S.ghost = { index: 0, theta: w.bodies[0].theta, t: now };
  S.goal.reset();
  scores();
}
function persist() { (save.levels[S.level.id] ??= {}).bench = S.world.serialize(); store(); }

// The bench, tools and strip fit whatever window there is; a narrow or tall
// window gets the tools in a row under the bench.
function layout() {
  const vw = innerWidth, vh = innerHeight, g = S.world.grid, aspect = g.cols / g.rows;
  const narrow = vw < 760 || vw < vh * 0.9;
  document.body.classList.toggle('narrow', narrow);
  const top = $('top').getBoundingClientRect().height, side = narrow ? 0 : 58, row = narrow ? 60 : 0;
  const availW = vw - 20 - 2 * side, availH = vh - top - 10 - row;
  const stripH = (w) => Math.round(Math.max(72, Math.min(124, w * 0.115)));
  let w = availW;
  for (let k = 0; k < 3; k++) w = Math.min(availW, (availH - stripH(w)) * aspect);
  w = Math.max(240, Math.floor(w));
  $('bench').style.width = w + 'px'; $('bench').style.height = Math.round(w / aspect) + 'px';
  $('column').style.width = w + 'px';
  $('strip').style.height = stripH(w) + 'px';
  $('stage').style.paddingRight = side + 'px';     // mirrors the tool column so the bench sits centred
  bench.resize(); strip.resize(); filings.resize();
}
addEventListener('resize', layout);

// Painting: a drag lays a rectangle from where it began to where the pointer is,
// live, so the field answers while you drag. Right button erases.
function strokeTo([i, j]) {
  if (stroke.i1 === i && stroke.j1 === j) return;
  stroke.i1 = i; stroke.j1 = j;
  S.rect = [Math.min(stroke.i0, i), Math.min(stroke.j0, j), Math.max(stroke.i0, i), Math.max(stroke.j0, j)];
  if (S.world.applyOver(stroke.snap, S.rect, stroke.tool)) { dirty = true; sound.paint(stroke.tool.kind); }
}
function endStroke() {
  if (!stroke) return;
  const w = S.world, s = stroke.snap;
  let changed = false;
  for (let q = 0; q < w.iron.length && !changed; q++) changed = w.iron[q] !== s.iron[q] || w.wire[q] !== s.wire[q];
  if (changed) { undo.push(s); if (undo.length > 60) undo.shift(); persist(); $('undo').classList.remove('off'); }
  stroke = null; S.rect = null;
}
function undoLast() {
  const s = undo.pop();
  if (!s) return;
  if (S.world.applyOver(s)) dirty = true;
  persist(); sound.paint('erase'); $('undo').classList.toggle('off', !undo.length);
}
function reset() {
  const s = S.world.snapshot();
  S.world.load({});
  if (s.iron.some((v, q) => v !== S.world.iron[q]) || s.wire.some((v, q) => v !== S.world.wire[q])) undo.push(s);
  dirty = true; latched = false; persist();
}
const ov = $('overlay');
ov.addEventListener('pointerdown', (e) => {
  try { ov.setPointerCapture(e.pointerId); } catch { /* synthetic */ }
  sound.wake();
  const cell = bench.cellAt(e.clientX, e.clientY);
  stroke = { i0: cell[0], j0: cell[1], i1: null, j1: null, tool: e.button === 2 ? TOOLS.erase : TOOLS[S.tool], snap: S.world.snapshot() };
  S.hover = cell;
  if (!S.world.paintable(...cell)) { S.deny = now; sound.deny(); }
  strokeTo(cell);
});
ov.addEventListener('pointermove', (e) => { S.hover = bench.cellAt(e.clientX, e.clientY); if (stroke) strokeTo(S.hover); });
ov.addEventListener('pointerup', endStroke);
ov.addEventListener('pointercancel', endStroke);
ov.addEventListener('pointerleave', () => { if (!stroke) S.hover = null; });
ov.addEventListener('contextmenu', (e) => e.preventDefault());

// The key: Space holds it. On the strip a quick tap latches it, a long press holds it.
let press = null;
$('strip').addEventListener('pointerdown', (e) => {
  if (strip.hit(e.clientX, e.clientY) !== 'key') return;
  sound.wake();
  press = { t: performance.now(), was: latched };
  latched = true; S.keyUsed = true;
});
addEventListener('pointerup', () => { if (press) { latched = performance.now() - press.t > 350 ? false : !press.was; press = null; } });
addEventListener('keydown', (e) => {
  sound.wake();
  if (e.code === 'Space') { e.preventDefault(); held = true; latched = false; S.keyUsed = true; return; }
  if ((e.key === 'z' || e.key === 'Z') && !e.repeat) { undoLast(); return; }
  if (e.repeat || e.ctrlKey || e.metaKey) return;
  const names = [...S.level.tools, 'erase'];
  if (e.key >= '1' && e.key <= String(names.length)) selectTool(names[+e.key - 1]);
  else if (e.key === 'r' || e.key === 'R') reset();
  else if (e.key === 'm' || e.key === 'M') $('mute').click();
  else if (e.key === 'ArrowRight' || e.key === 'Enter') loadLevel(index + 1);
  else if (e.key === 'ArrowLeft') loadLevel(index - 1);
});
addEventListener('keyup', (e) => { if (e.code === 'Space') held = false; });
addEventListener('blur', () => { held = false; });
$('reset').onclick = reset;
$('undo').onclick = undoLast;
$('next').onclick = () => loadLevel(index + 1);
$('mute').classList.toggle('off', sound.muted);
$('mute').onclick = () => { sound.setMuted(!sound.muted); save.muted = sound.muted; store(); $('mute').classList.toggle('off', sound.muted); };

function frame(ms) {
  const t = ms / 1000, dt = Math.min(0.05, Math.max(0, t - now));
  now = t;
  const t0 = performance.now();
  tick(dt, t);
  render(t);
  S.perf.frames++; S.perf.ms += performance.now() - t0;
  requestAnimationFrame(frame);
}

function tick(dt, t = now) {
  const w = S.world, down = held || latched;
  if (dirty) { dirty = false; edited(); }
  if (down !== S.keyDown) { S.keyDown = down; sound.key(down); }
  for (const c of w.circuits) c.keyDown = down;
  w.crank = down;
  w.step(dt);
  const was = S.goal.done, flashes = S.goal.flashes;
  S.goal.update(dt);
  if (S.goal.flashes > flashes) sound.flash();
  for (traceAcc += dt; traceAcc >= 1 / 60; traceAcc -= 1 / 60) {
    S.trace.head = (S.trace.head + 1) % S.trace.n;
    w.circuits.forEach((c, k) => { S.trace.data[k][S.trace.head] = c.i; });
  }
  if (S.goal.done && !was) {
    S.winT = t;
    sound.win();
    const b = w.bodies[0];
    [S.winX, S.winY] = b ? bench.toPx(b.x, b.y) : [undefined, undefined];
    const rec = save.levels[S.level.id] ??= {};
    rec.done = true;
    rec.copper = Math.min(rec.copper ?? Infinity, w.copper); rec.iron = Math.min(rec.iron ?? Infinity, w.ironMass);
    store();
    $('levels').children[index].classList.add('done');
    if (index < LEVELS.length - 1) $('next').classList.add('ready');
  }
  // what to do next, shown rather than said
  const hasWire = w.circuits.some((c) => c.hasWire && c.links.length + c.leads.length > 0 && !allLocked(c));
  S.hint = !hasWire && S.level.hint ? S.level.hint : null;
  // a flash needs a change: if the key has sat still, point at it again
  if (down !== wasDown) { wasDown = down; stillT = 0; } else stillT += dt;
  const stuck = S.goal.def.type === 'flash' && !S.goal.done && w.circuits.every((c) => c.hasWire) && stillT > 1.6;
  S.nudge = hasWire && (!S.keyUsed || stuck) ? 'key' : null;
  $('tools').firstChild?.classList.toggle('nudge', !hasWire && index === 0);
}
S.tick = tick;
S.render = (t) => render(t);

function render(t) {
  const w = S.world;
  w.displayField(S.bx, S.by);
  const gain = S.level.gain ?? FIELD_GAIN;
  for (let q = 0; q < fx.length; q++) { fx[q] = S.bx[q] * gain; fy[q] = S.by[q] * gain; }
  filings.setField(fx, fy, w.grid.cols, w.grid.rows);
  filings.render(t);
  bench.draw(t);
  strip.draw(t);
}
function allLocked(c) {
  const w = S.world;
  for (let q = 0; q < w.wire.length; q++) if (Math.abs(w.wire[q]) === c.index + 1 && !w.locked[q]) return false;
  return true;
}

loadLevel(params.has('level') ? +params.get('level') - 1 : save.current ?? 0);
// For pictures: ?solve=1 paints the reference solution; ?hold=1 works the key as the
// level's `play` script says for 8 simulated seconds, then leaves it closed.
if (params.has('solve')) { for (const op of S.level.solution) S.world.applyOver(S.world.snapshot(), op.rect, op); scores(); }
if (params.has('hold')) {
  S.keyUsed = true;
  const script = S.level.play ?? [[0, true]];
  for (let f = 0; f < 480; f++) { latched = false; for (const [at, d] of script) if (f / 60 >= at) latched = d; tick(1 / 60, f / 60); }
  latched = true;
  if (S.winT != null) S.winT = -9;
}
window.zinc = S;
if (params.has('selftest')) import('../../dev/selftest.js').then((m) => m.selftest(S, params.get('selftest')));
requestAnimationFrame(frame);
