import test from 'node:test';
import assert from 'node:assert/strict';
import { Lesson } from '../../src/app/screens/intro/lesson.ts';
import { Pilot } from '../../src/core/battle/pilot.ts';
import { idle, STEP } from '../../src/core/battle/types.ts';
import { createBattle } from '../../src/core/battle/world.ts';
import { ENEMIES, READY_SHIPS } from '../../src/core/content/index.ts';

test('doing what the first flight asks leads to the fight in under two minutes', () => {
  const state = createBattle({ teams: [[{ design: READY_SHIPS[0].design, metal: 'plain' }], [{ design: ENEMIES.dot.design, metal: 'dusk' }]], goal: { kind: 'lastStanding' }, seed: 7, skill: ['hard', 'easy'], page: { w: 124, h: 80 } });
  const [me, foe] = state.ships, lesson = new Lesson(), seen: string[] = [], mine = new Pilot(state, 0), theirs = new Pilot(state, 1);
  while (state.winner === null && state.time < 120) {
    const at = lesson.at;
    // Turns past the enemy, then does each thing as it is asked.
    me.controls = at === 'fight' ? mine.think(STEP) : { ...idle(), turn: at === 'turn' ? 1 : 0, thrust: at === 'push' ? 1 : 0, fire: at === 'fire' || at === 'empty' };
    foe.controls = lesson.waiting ? idle() : theirs.think(STEP);
    state.step(STEP);
    if (state.winner !== null) break;
    const words = lesson.follow(state, me, state.time % 2 > 1);
    assert.ok(words.length > 5 && words.length < 90, words);
    if (seen.at(-1) !== lesson.at) seen.push(lesson.at);
  }
  assert.deepEqual(seen, ['turn', 'push', 'fire', 'empty', 'refill', 'fight']);
  assert.notEqual(state.winner, null);
  console.log(`first flight: ${Math.round(state.time)} s, winner ${state.winner}`);
});
