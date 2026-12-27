import test from 'node:test';
import assert from 'node:assert/strict';
import { add, count, designs, entrants, fleetFor, lead, remove, suggest, tidy, used, whyNotAdd, wishFor, type BuiltShip } from '../../src/app/campaign/fleet.ts';
import { command, isOpen, missionById, MISSIONS, newProgress, whyNotFly, type Progress } from '../../src/core/campaign/progress.ts';
import { ENEMIES } from '../../src/core/content/index.ts';
import type { ShipDesign } from '../../src/core/ship/design.ts';

const ship = (id: string, design: ShipDesign, copies: number): BuiltShip => ({ id, source: 'copy', place: 'campaign', design, original: design, mods: {}, build: { design, mods: { id: 'engine' }, copies }, created: 0, changed: 0 });
const small = ENEMIES.nib.design, other = ENEMIES.spark.design, big = ENEMIES.setSquare.design;
const ships = [ship('a', small, 2), ship('b', other, 1), ship('f', big, 1)];
const wins = (...ids: string[]): Progress => ({ ...newProgress(), wins: Object.fromEntries(ids.map((id) => [id, 1])) });
const start = newProgress(), late = wins(...MISSIONS.map((m) => m.id)), m = (id: string) => missionById(id)!;

test('no more of a ship than was built, and no more points than there are', () => {
  let f = add([], ships, 'a', start, m('dot'));
  f = add(f, ships, 'a', start, m('dot'));
  assert.deepEqual(f, ['a', 'a']);
  assert.equal(used(f, ships), command(start));
  assert.equal(add(f, ships, 'b', start, m('dot')), f);
  assert.match(whyNotAdd(f, ships, 'b', start, m('dot'))!, /places/);
  assert.match(whyNotAdd(f, ships, 'a', late, m('dot'))!, /All of them/);
  assert.match(whyNotAdd(['b'], ships, 'b', late, m('dot'))!, /built one/);
  assert.match(whyNotAdd([], ships, 'f', start, m('dot'))!, /takes 3/);
  assert.match(whyNotAdd([], ships, 'gone', late, m('dot'))!, /gone/);
});
test('limits of a mission', () => {
  assert.match(whyNotAdd(['a'], ships, 'b', late, m('alone'))!, /one ship/i);
  assert.match(whyNotAdd([], ships, 'f', late, m('gate1'))!, /Only scouts/);
});
test('whoever is taken out, the first keeps flying as long as possible', () => {
  assert.deepEqual(remove(['a', 'b', 'a'], 'a'), ['a', 'b']);
  assert.deepEqual(remove(['a'], 'b'), ['a']);
  assert.deepEqual(lead(['a', 'b', 'c'], 2), ['c', 'a', 'b']);
  assert.deepEqual(lead(['a', 'b'], 7), ['a', 'b']);
  assert.equal(count(['a', 'b', 'a'], 'a'), 2);
});
test('a remembered fleet keeps what still holds', () => {
  assert.deepEqual(tidy(['a', 'gone', 'a', 'a', 7, 'b'], ships, late, m('dot')), ['a', 'a', 'b']);
  for (const junk of [undefined, null, 'a', { a: 1 }]) assert.deepEqual(tidy(junk, ships, late, m('dot')), []);
});
test('what is suggested can always fly, with different ships first', () => {
  for (const p of [start, wins('dot', 'nib'), late]) for (const x of MISSIONS.filter((v) => isOpen(p, v))) {
    const f = suggest(ships, p, x);
    if (f.length) assert.equal(whyNotFly(p, x, designs(f, ships)), null, x.id);
  }
  assert.deepEqual([...suggest(ships.slice(0, 2), start, m('dot'))].sort(), ['a', 'b']);
  assert.deepEqual(suggest([], late, m('dot')), []);
});
test('the last choice is kept for all missions, and apart for one with limits', () => {
  const old = wishFor(undefined, ['b'], ships, m('dot'));
  assert.deepEqual(fleetFor(old, ships, late, m('dot')), ['b']); assert.deepEqual(fleetFor(old, ships, late, m('nib')), ['b']);
  const both = wishFor(old, ['a'], ships, m('alone'));
  assert.deepEqual(fleetFor(both, ships, late, m('alone')), ['a']); assert.deepEqual(fleetFor(both, ships, late, m('nib')), ['b']);
});
test('nobody chosen, or nobody who may come, means a fresh start', () => {
  assert.ok(fleetFor(undefined, ships, late, m('dot')).length); assert.ok(fleetFor(wishFor(null, [], ships, m('dot')), ships, late, m('dot')).length);
  assert.deepEqual([...new Set(fleetFor(wishFor(null, ['f'], ships, m('dot')), ships, late, m('gate1')))].sort(), ['a', 'b']);
});
test('a ship that was built since then joins, as far as there is room', () => {
  const old = wishFor(null, ['b'], ships.filter((s) => s.id === 'b'), m('dot'));
  assert.deepEqual(fleetFor(old, ships.filter((s) => s.id !== 'f'), late, m('dot')), ['b', 'a', 'a']);
  assert.ok(used(fleetFor(old, ships, start, m('dot')), ships) <= command(start));
});
test('the built ship flies with its modifiers, not the plan', () => {
  const changed = { ...ships[0], design: big, mods: {} };
  assert.deepEqual(entrants(['a'], [changed]), [{ design: small, mods: { id: 'engine' }, metal: 'plain' }]);
});
