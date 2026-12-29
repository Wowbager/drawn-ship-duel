import test from 'node:test';
import assert from 'node:assert/strict';
import { add, Hits, readMarks, type Mark } from '../../src/app/glass/marks.ts';
import { seededRandom } from '../../src/core/geometry.ts';
import type { BattleEvent, BattleState } from '../../src/core/battle/types.ts';

const mark = (seed: number): Mark => ({ by: 'fire', x: 0.1, y: 0.1, size: 0.2, seed, strength: 1 });
/** One step of a fight after which the player's ship has `armour` left of 100. */
const at = (armour: number, ...events: BattleEvent[]) => ({ events, ships: [{ heading: 0, armour, stats: { armour: 100 } }, { heading: 0, armour: 100, stats: { armour: 100 } }] }) as unknown as BattleState;
const hurt = (ship: number, material: 'fire' | 'acid' | 'impact', damage: number, x = 1): BattleEvent => ({ kind: 'hurt', ship, material, damage, local: { x, y: 0 } });

test('a new mark fades the older ones a little, until they are gone', () => {
  let all: Mark[] = [];
  for (let i = 0; i < 60; i++) { all = add(all, mark(i)); for (let k = 1; k < all.length; k++) assert.ok(all[k].strength > all[k - 1].strength); }
  assert.equal(all.at(-1)!.strength, 1);
  assert.ok(all.length > 25 && all.length < 40, `${all.length}`);
});
test('every half of the armour lost leaves one mark, on the side it came from', () => {
  const h = new Hits(), half = () => 0.5;
  assert.deepEqual(h.step(at(100, hurt(1, 'fire', 90)), 0, half), [], 'the enemy’s damage does not count');
  assert.deepEqual(h.step(at(51, hurt(0, 'acid', 49)), 0, half), []);
  const [right, ...more] = h.step(at(49, hurt(0, 'acid', 2)), 0, half);
  assert.equal(more.length, 0); assert.equal(right.by, 'acid'); assert.ok(right.x > 0.8);
  const [left] = h.step(at(0, hurt(0, 'impact', 49, -1)), 0, half);
  assert.equal(left.by, 'impact'); assert.ok(left.x < 0.2);
  assert.deepEqual(h.step(at(0, hurt(0, 'fire', 90)), null, half), [], 'nobody is hurt while watching');
});
test('a lost ship leaves two marks, however hard or slowly it was hit', () => {
  assert.equal(new Hits().step(at(0, hurt(0, 'fire', 900)), 0, Math.random).length, 2);
  const h = new Hits(); let n = 0;
  for (let i = 1; i <= 1000; i++) n += h.step(at(i === 1000 ? 0 : 100 - i / 10, hurt(0, 'acid', 0.1)), 0, Math.random).length;
  assert.equal(n, 2);
});
test('a new fight counts from zero', () => {
  const h = new Hits();
  h.step(at(60, hurt(0, 'fire', 40)), 0, Math.random); h.start();
  assert.deepEqual(h.step(at(60, hurt(0, 'fire', 40)), 0, Math.random), []);
});
test('the kind is a matter of chance, by the share of the damage', () => {
  const random = seededRandom(5), n = { fire: 0, acid: 0 };
  for (let i = 0; i < 2000; i++) n[new Hits().step(at(50, hurt(0, 'fire', 35), hurt(0, 'acid', 15)), 0, random)[0].by as 'fire' | 'acid']++;
  assert.ok(Math.abs(n.fire / 2000 - 0.7) < 0.04, `${n.fire}`);
});
test('marks survive being kept, and nonsense does not', () => {
  assert.deepEqual(readMarks(JSON.parse(JSON.stringify({ wear: 0.5, marks: [mark(3)] }))), { wear: 0.5, marks: [mark(3)] });
  assert.deepEqual(readMarks(undefined), { wear: 1, marks: [] });
  assert.deepEqual(readMarks({ wear: 'x', marks: [null, { ...mark(1), by: 'ink' }, { ...mark(1), x: 9 }] }), { wear: 1, marks: [] });
});
