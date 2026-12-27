/** The hangar: which ship it opens with, and what its buttons say about ships that can't be built. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { neverInShort, whyNever } from '../../src/app/campaign/yard.ts';
import { remembered } from '../../src/app/ships/last-ship.ts';
import { Keeper } from '../../src/app/store/keeper.ts';
import { CLASSIC_SHIPS, READY_SHIPS } from '../../src/core/content/index.ts';
import { stock } from '../../src/core/economy/materials.ts';
import { classOf } from '../../src/core/ship/classes.ts';

const plan = (id: string) => READY_SHIPS.find((r) => r.id === id)!.design;

test('the hangar shows the ship looked at last, or one that was changed since', async () => {
  const k = await Keeper.open(null), add = (id: string) => k.addShip({ place: 'campaign', source: 'copy', design: plan(id), again: true }), memo = remembered(k, 'campaign');
  assert.deepEqual(memo.start(), { ship: undefined, filter: 'all' });
  const wasp = add('wasp'), beetle = add('beetle');
  assert.equal(memo.start().ship, beetle.id, 'the newest at first');
  memo.keep(wasp.id, 'scout');
  assert.deepEqual(memo.start(), { ship: wasp.id, filter: 'scout' });
  k.updateShip(beetle.id, { ...beetle.design, name: 'Bug' });
  assert.equal(memo.start().ship, beetle.id, 'changed in the shipyard');
  memo.keep(wasp.id, 'scout');
  const mantis = add('mantis');
  assert.deepEqual(memo.start(), { ship: mantis.id, filter: 'all' }, 'a class that would hide it is dropped');
  memo.keep(mantis.id, 'all'); k.removeShip(mantis.id);
  assert.ok(memo.start().ship, 'a deleted ship leaves another one');
  assert.equal(remembered(k, 'quick').start().ship, undefined, 'the other hangar has its own');
});

test('a button says in short why a ship can’t be built', () => {
  const scout = { bank: stock({}), found: ['metal'] as const, classes: ['scout'] as const }, large = CLASSIC_SHIPS.find((s) => !classOf(s.design))!.design;
  for (const d of [...READY_SHIPS, ...CLASSIC_SHIPS].map((s) => s.design)) assert.equal(neverInShort(d, scout) === null, whyNever(d, scout) === null, d.name);
  assert.match(neverInShort(plan('mantis'), scout)!, /^Win .+ first$/);
  assert.match(neverInShort(plan('firefly'), scout)!, /^You haven’t found \w+ yet$/);
  assert.equal(neverInShort(large, scout), 'Too large to build');
  assert.equal(neverInShort({ ...plan('wasp'), blocks: [] }, scout), 'It can’t fly yet');
  assert.equal(neverInShort(plan('wasp'), scout), null, 'only the price is in the way');
});
