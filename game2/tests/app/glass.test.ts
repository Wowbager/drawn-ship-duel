import test from 'node:test';
import assert from 'node:assert/strict';
import { add, Hits, readMarks, type Mark } from '../../src/app/glass/marks.ts';
import type { BattleEvent, BattleState } from '../../src/core/battle/types.ts';

const mark = (seed: number): Mark => ({ by: 'fire', x: 0.1, y: 0.1, size: 0.2, seed, strength: 1 });
const at = (time: number, ...events: BattleEvent[]) => ({ time, events, ships: [{ heading: 0, stats: { armour: 100 } }, { heading: 0, stats: { armour: 100 } }] }) as unknown as BattleState;
const hurt = (ship: number, material: 'fire' | 'acid' | 'impact', damage: number, x = 1): BattleEvent => ({ kind: 'hurt', ship, material, damage, local: { x, y: 0 } });

test('a new mark fades the older ones a little, until they are gone', () => {
  let all: Mark[] = [];
  for (let i = 0; i < 60; i++) { all = add(all, mark(i)); for (let k = 1; k < all.length; k++) assert.ok(all[k].strength > all[k - 1].strength); }
  assert.equal(all.at(-1)!.strength, 1);
  assert.ok(all.length > 8 && all.length < 25, `${all.length}`);
});
test('only the player’s own damage marks the glass, on the side it came from and by its kind', () => {
  const h = new Hits();
  assert.equal(h.step(at(1, hurt(1, 'fire', 9)), 0, () => 0.5), null);
  const right = h.step(at(1, hurt(0, 'fire', 2), hurt(0, 'acid', 9)), 0, () => 0.5)!, left = h.step(at(3, hurt(0, 'impact', 9, -1)), 0, () => 0.5)!;
  assert.equal(right.by, 'acid'); assert.ok(right.x > 0.8); assert.equal(left.by, 'impact'); assert.ok(left.x < 0.2);
  assert.equal(h.step(at(5, hurt(0, 'fire', 5)), null, () => 0.5), null, 'nobody is hurt while watching');
});
test('damage without a pause gathers into few marks, and none of it is lost', () => {
  const h = new Hits(); let n = 0;
  for (let i = 0; i < 600; i++) if (h.step(at(i / 60, hurt(0, 'acid', 0.1)), 0, Math.random)) n++;
  assert.ok(n > 10 && n < 16, `${n}`);
  h.start(); h.step(at(0, hurt(0, 'fire', 1)), 0, Math.random);
  assert.equal(h.step(at(0.1, hurt(0, 'fire', 1)), 0, Math.random), null);
  assert.ok(h.step(at(2), 0, Math.random), 'the rest comes later');
});
test('marks survive being kept, and nonsense does not', () => {
  assert.deepEqual(readMarks(JSON.parse(JSON.stringify({ wear: 0.5, marks: [mark(3)] }))), { wear: 0.5, marks: [mark(3)] });
  assert.deepEqual(readMarks(undefined), { wear: 1, marks: [] });
  assert.deepEqual(readMarks({ wear: 'x', marks: [null, { ...mark(1), by: 'ink' }, { ...mark(1), x: 9 }] }), { wear: 1, marks: [] });
});
