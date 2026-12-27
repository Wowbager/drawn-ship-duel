import test from 'node:test';
import assert from 'node:assert/strict';
import { add, count, lead, MOST, remove, spent, surprise, tidy, whyNot } from '../../src/app/fleet.ts';
import { enemyPicks, hangar, type Pick } from '../../src/app/hangar.ts';
import { reward, nextStar, sleeping } from '../../src/app/screens/campaign/progress.ts';
import { START_POINTS, STARS } from '../../src/core/campaign/rules.ts';
import { READY_SHIPS } from '../../src/core/content/index.ts';

const ship = (key: string, cost: number, grounded: string | null = null): Pick => ({ key, cost, grounded, design: READY_SHIPS[0].design, role: '', tip: '', kind: 'own' });
const ships = [ship('a', 10), ship('b', 4), ship('broken', 1, 'One block is outside the hull.'), ship('big', 62)];

test('a fleet stays within its points and its number', () => {
  let f = add([], ships, 'a', 12);
  assert.deepEqual(f, ['a']);
  assert.equal(add(f, ships, 'b', 12), f);
  assert.match(whyNot(f, ships, 'b', 12)!, /points/);
  assert.match(whyNot([], ships, 'big', 12)!, /expensive/i);
  for (let i = 0; i < 20; i++) f = add(f, ships, 'b');
  assert.equal(f.length, MOST);
  assert.equal(spent(f, ships), 10 + 7 * 4);
});
test('ships with errors stay at home and say why', () => { assert.equal(whyNot([], ships, 'broken'), 'One block is outside the hull.'); assert.deepEqual(add([], ships, 'broken'), []); });
test('taking out and going first', () => {
  assert.deepEqual(remove(['a', 'b', 'a'], 'a'), ['a', 'b']);
  assert.deepEqual(remove(['a'], 'b'), ['a']);
  assert.deepEqual(lead(['a', 'b', 'c'], 2), ['c', 'a', 'b']);
  assert.deepEqual(lead(['a', 'b'], 7), ['a', 'b']);
  assert.equal(count(['a', 'b', 'a'], 'a'), 2);
});
test('a remembered fleet keeps only what still holds', () => {
  assert.deepEqual(tidy(['a', 'gone', 'broken', 'b', 'b', 7], ships, 15), ['a', 'b']);
  for (const junk of [undefined, null, 'a', { a: 1 }]) assert.deepEqual(tidy(junk, ships), []);
});
test('a surprise is always a fight, and about as strong as asked', () => {
  const all = [...hangar({ ships: () => [] }), ...enemyPicks()];
  let seed = 1;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 300; i++) for (const worth of [1, 10, 62, 500]) {
    const f = surprise(worth, all, random);
    assert.ok(f.length >= 1 && f.length <= MOST);
    if (worth >= 10) assert.ok(spent(f, all) <= worth * 1.2);
  }
});
test('the first ship of the campaign can be afforded at once', () => { const all = hangar({ ships: () => [] }); assert.deepEqual(tidy(['raider'], all, START_POINTS), ['raider']); });
test('winning a star pays once and leads on', () => {
  const r = reward([], STARS[0]);
  assert.deepEqual([r.won, r.first, r.points, r.family, r.last], [['dot'], true, STARS[0].points, STARS[0].teaches, false]);
  assert.equal(nextStar(r.won).id, 'arc');
  assert.deepEqual(reward(['dot'], STARS[0]), { won: ['dot'], first: false, points: 0, last: false });
  assert.equal(reward(['dot', 'arc', 'edge', 'crossing'], STARS[4]).last, true);
  assert.equal(nextStar(STARS.map((s) => s.id)).id, 'ruler');
});
test('a fortress has no weapon until area weapons are learned', () => {
  const fortress = READY_SHIPS.find((s) => s.id === 'fortress')!.design;
  assert.equal(sleeping(fortress, []).armed, false);
  assert.equal(sleeping(fortress, ['dot']).armed, true);
  assert.equal(sleeping(fortress, ['dot']).blocks.size, 0);
});
