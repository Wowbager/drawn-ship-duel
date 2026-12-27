/** The quick battle's choosing: who can be picked, how strong a side is, and what fight comes of it. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readChoice, setupOf } from '../../src/app/quick/choice.ts';
import { add, balance, count, fly, lead, MOST, strength, surprise, tidy, without } from '../../src/app/quick/fleet.ts';
import { allShips, type QuickShip } from '../../src/app/quick/ships.ts';
import { createBattle } from '../../src/core/battle/world.ts';
import { READY_SHIPS } from '../../src/core/content/index.ts';

const ship = (key: string, points: number, grounded: string | null = null): QuickShip => ({ key, points, grounded, design: READY_SHIPS[0].design, role: '', tip: '', kind: 'own', classId: null, metal: 'rust' });
const some = [ship('a', 10), ship('b', 4), ship('broken', 1, 'One block is outside the hull.')];
const all = allShips({ ships: () => [] });

test('a fleet stays within its number, and grounded ships stay at home', () => {
  let f = add([], some, 'a');
  for (let i = 0; i < 20; i++) f = add(f, some, 'b');
  assert.equal(f.length, MOST);
  assert.equal(strength(f, some), 10 + 7 * 4);
  assert.deepEqual(add([], some, 'broken'), []);
  assert.deepEqual(add([], some, 'gone'), []);
});
test('taking out, and keeping only what still holds', () => {
  assert.deepEqual(without(['a', 'b', 'a'], 0), ['b', 'a']);
  assert.equal(count(['a', 'b', 'a'], 'a'), 2);
  assert.deepEqual(tidy(['a', 'gone', 'broken', 'b', 7], some), ['a', 'b']);
  for (const junk of [undefined, null, 'a', { a: 1 }]) assert.deepEqual(tidy(junk, some), []);
});
test('every ship of the game can be picked, under its own key', () => {
  assert.equal(new Set(all.map((s) => s.key)).size, all.length);
  for (const kind of ['ready', 'classic', 'enemy']) assert.ok(all.some((s) => s.kind === kind), kind);
  assert.ok(all.every((s) => s.points > 0 && !s.grounded));
});
test('a surprise is always a fight, and about as strong as asked', () => {
  let seed = 1;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 200; i++) for (const worth of [1, 28, 140, 400, 900]) {
    const f = surprise(worth, all, random);
    assert.ok(f.length >= 1 && f.length <= MOST);
    if (worth >= 28) assert.ok(Math.abs(strength(f, all) - worth) <= worth * 0.35, `${worth}: ${strength(f, all)}`);
  }
});
test('a first visit gets a fair fight, and junk does no harm', () => {
  for (const old of [undefined, null, 'x', { ship: 'gone', foes: 7, skill: 'godlike' }]) {
    const c = readChoice(old, all);
    assert.deepEqual(c.mine, ['wasp']);
    assert.equal(c.skill, 'normal');
    assert.equal(c.foes.length, 1);
  }
  assert.equal(readChoice({ mine: ['mantis'], foes: [] }, all).foes.length, 0);
  assert.deepEqual(readChoice({ mine: [], foes: ['enemy:dot'] }, all).mine, [], 'a side that was emptied stays empty');
  assert.deepEqual(readChoice({ mine: ['gone'] }, all).mine, ['wasp'], 'but not one whose ships were deleted');
});
test('the player flies the first ship, and can fly another', () => {
  assert.deepEqual(lead(['a', 'b', 'a'], 1), ['b', 'a', 'a']);
  assert.deepEqual(lead(['a', 'b'], 5), ['a', 'b']);
  assert.deepEqual(fly(['a', 'b'], some, 'b'), ['b', 'a'], 'it is there already');
  assert.deepEqual(fly(['a', 'a'], some, 'b'), ['b', 'a'], 'it takes the place of the first');
  assert.deepEqual(fly(['a'], some, 'broken'), ['a']);
  assert.deepEqual(readChoice({ mine: ['mantis', 'wasp'] }, all, 'hornbill').mine, ['hornbill', 'wasp']);
  assert.deepEqual(readChoice({ mine: ['mantis'] }, all, 'gone').mine, ['mantis']);
});
test('how the sides compare', () => {
  assert.match(balance(['a'], ['a', 'b'], some), /other side is stronger/);
  assert.match(balance(['a', 'b'], ['a'], some), /Your side is stronger/);
  assert.match(balance(['a'], ['a'], some), /even/);
  assert.match(balance([], ['a'], some), /your side/);
  assert.match(balance(['a'], [], some), /against/);
});
test('the chosen skill is the opponents’; watched fights are even', () => {
  // As saved by the version that kept allies apart.
  const c = readChoice({ ship: 'wasp', allies: ['mantis'], foes: ['enemy:dot'], skill: 'easy' }, all);
  assert.deepEqual(c.mine, ['wasp', 'mantis']);
  assert.deepEqual(setupOf(c, all, false, 1).skill, ['hard', 'easy']);
  assert.deepEqual(setupOf(c, all, true, 1).skill, ['easy', 'easy']);
  const state = createBattle(setupOf(c, all, false, 1));
  assert.equal(state.ships.length, 3);
});
