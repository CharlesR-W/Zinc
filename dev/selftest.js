// Drives the real page with synthetic input; read the console (lines start SELFTEST).
//   index.html?level=1&selftest=1     level 1 step by step: hints, key, erase, save
//   index.html?selftest=all           every level solved by clicking and dragging
export async function selftest(S, mode) {
  if (mode === 'all') return playAll(S);
  if (mode === 'perf') return perf(S);
  const ov = document.getElementById('overlay'), strip = document.getElementById('strip');
  const log = (...a) => console.log('SELFTEST', ...a);
  // steps the simulation itself: headless frames do not keep up with the clock
  const wait = async (ms) => { for (let k = 0; k < ms * 0.06; k++) S.tick(1 / 60); await new Promise((r) => setTimeout(r, 20)); };
  const at = (i, j) => { const r = ov.getBoundingClientRect(), g = S.world.grid; return { clientX: r.left + (i + 0.5) / g.cols * r.width, clientY: r.bottom - (j + 0.5) / g.rows * r.height }; };
  const ptr = (type, i, j, button = 0) => ov.dispatchEvent(new PointerEvent(type, { ...at(i, j), button, pointerId: 1, bubbles: true }));
  const count = () => S.world.wire.reduce((s, v) => s + (v !== 0), 0);
  const key = (type) => window.dispatchEvent(new KeyboardEvent(type, { code: 'Space', key: ' ' }));
  try {
    localStorage.clear();
    await wait(300);
    log('hint', JSON.stringify(S.hint), 'nudge', S.nudge);
    ptr('pointerdown', 48, 21); ptr('pointerup', 48, 21);
    await wait(200);
    log('after click: cells', count(), 'hint', S.hint, 'nudge', S.nudge);
    key('keydown'); await wait(2500);
    log('one cell, key down: deflection', S.world.deflection(0).toFixed(1), 'i', S.world.circuits[0].i.toFixed(4), 'done', S.goal.done);
    key('keyup'); await wait(300);
    log('key up: i', S.world.circuits[0].i.toExponential(1));
    ptr('pointerdown', 47, 21); ptr('pointermove', 49, 21); ptr('pointerup', 49, 21);
    log('after drag: cells', count());
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', code: 'KeyZ' }));
    log('after undo: cells', count());
    ptr('pointerdown', 47, 21); ptr('pointermove', 49, 25); ptr('pointermove', 49, 21); ptr('pointerup', 49, 21);
    log('drag out to a block and back to a row: cells', count());
    key('keydown'); await wait(5000);
    log('three cells: deflection', S.world.deflection(0).toFixed(1), 'done', S.goal.done, 'next ready', document.getElementById('next').classList.contains('ready'), 'dot done', document.getElementById('levels').children[0].classList.contains('done'));
    key('keyup');
    ptr('pointerdown', 47, 21, 2); ptr('pointerup', 47, 21, 2);
    log('after right-click erase: cells', count());
    ptr('pointerdown', 48, 32); ptr('pointerup', 48, 32);
    log('click inside the dial does nothing: cells', count());
    const r = strip.getBoundingClientRect();
    for (let x = 0; x < r.width; x += 8) { strip.dispatchEvent(new PointerEvent('pointerdown', { clientX: r.left + x, clientY: r.bottom - 34, bubbles: true })); S.tick(1 / 60); if (S.world.circuits[0].keyDown) break; }
    await wait(100);
    log('clicking the key latches it:', S.world.circuits[0].keyDown);
    document.getElementById('next').click(); await wait(300);
    log('next -> level', S.level.id, 'tools', [...document.getElementById('tools').children].map((b) => b.dataset.tool).join());
    log('saved', localStorage.getItem('zinc.v1').length, 'bytes');
  } catch (e) { log('FAILED', e.stack); }
  log('end');
}

// Paints each level's reference solution with the palette buttons and rectangle
// drags, works the key with Space as the level's `play` script says, and reports the win.
async function playAll(S) {
  const ov = document.getElementById('overlay');
  const log = (...a) => console.log('SELFTEST', ...a);
  const at = (i, j) => { const r = ov.getBoundingClientRect(), g = S.world.grid; return { clientX: r.left + (i + 0.5) / g.cols * r.width, clientY: r.bottom - (j + 0.5) / g.rows * r.height }; };
  const ptr = (type, i, j) => ov.dispatchEvent(new PointerEvent(type, { ...at(i, j), button: 0, pointerId: 1, bubbles: true }));
  const key = (down) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code: 'Space', key: ' ' }));
  try {
    localStorage.clear();
    const dots = document.getElementById('levels');
    for (let k = 0; k < dots.children.length; k++) {
      dots.children[k].click();
      document.getElementById('reset').click();
      const L = S.level;
      if (L.goal.type === 'none') { log(k + 1, L.id, 'free bench, tools', L.tools.join()); continue; }
      for (const op of L.solution) {
        const name = op.kind === 'iron' ? 'iron' : (op.sign > 0 ? 'up' : 'down') + (op.circuit || '');
        document.querySelector(`#tools [data-tool="${name}"]`).click();
        const [i0, j0, i1, j1] = op.rect;
        ptr('pointerdown', i0, j0); ptr('pointermove', (i0 + i1) >> 1, j1); ptr('pointermove', i1 + 3, j1 + 2); ptr('pointermove', i1, j1); ptr('pointerup', i1, j1);   // overshoot, then come back
      }
      const script = L.play ?? [[1, true]];
      let down = false, won = null;
      for (let f = 0; f < 9 * 60 && won == null; f++) {
        let want = false;
        for (const [t, d] of script) if (f / 60 >= t) want = d;
        if (want !== down) { key(want); down = want; }
        S.tick(1 / 60);
        if (S.goal.done) won = f / 60;
        if (f % 60 === 0) await new Promise((r) => setTimeout(r, 5));
      }
      key(false);
      const w = S.world;
      log(k + 1, L.id, won == null ? 'NOT WON' : 'won at ' + won.toFixed(1) + ' s', 'Cu', Math.round(w.copper), 'Fe', Math.round(w.ironMass),
        'dot', dots.children[k].className, 'next', document.getElementById('next').classList.contains('ready'));
    }
  } catch (e) { log('FAILED', e.stack); }
  log('end');
}

// Frame rate of the level in the URL, in real time: reference solution painted,
// key held, two seconds of frames counted. Needs dev/realtime.mjs (virtual time
// has no frame rate), and only the first few seconds count: headless Chromium
// then marks the page hidden and drops it to one frame a second.
//   for k in 1 2 3 4 5 6; do node dev/realtime.mjs "level=$k&selftest=perf"; done
async function perf(S) {
  for (const op of S.level.solution) S.world.applyOver(S.world.snapshot(), op.rect, op);
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', key: ' ' }));
  await new Promise((r) => setTimeout(r, 400));
  S.perf.frames = 0; S.perf.ms = 0;
  const t0 = performance.now();
  await new Promise((r) => setTimeout(r, 2000));
  const fps = S.perf.frames / (performance.now() - t0) * 1000;
  console.log('SELFTEST', S.level.id, fps.toFixed(0), 'frames/s,', (S.perf.ms / Math.max(1, S.perf.frames)).toFixed(1), 'ms of script per frame');
  console.log('SELFTEST end');
}
