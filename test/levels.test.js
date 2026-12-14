import test from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS } from '../src/levels/levels.js';
import { play, info } from './play.js';

for (const level of LEVELS.filter((l) => l.goal.type !== 'none')) {
  test(`level ${level.id}`, () => {
    const r = play(level, level.solution);
    console.log(`  ${level.id} solution: ${info(r)}`);
    level.cheats.forEach((c, k) => { const x = play(level, c); console.log(`  ${level.id} cheat ${k}: ${info(x)}`); assert.ok(!x.goal.done, `cheat ${k} wins`); });
    assert.ok(r.goal.done, 'solution does not win');
    if (level.goal.type === 'hold') assert.ok(Math.abs(r.rest) < 4, `needle not at rest with key open: ${r.rest}`);
  });
}
