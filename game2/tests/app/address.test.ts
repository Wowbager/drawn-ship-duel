import test from 'node:test';
import assert from 'node:assert/strict';
import { addressOf, parseAddress } from '../../src/app/address.ts';
import type { Route } from '../../src/app/types.ts';

test('every screen with an address survives the way there and back', () => {
  const all: Route[] = [{ screen: 'home' }, { screen: 'intro' }, { screen: 'campaign' }, { screen: 'ready', mission: 'gate1' }, { screen: 'quick' }, { screen: 'quick', ship: 'a b&c' }, { screen: 'shipyard' }, { screen: 'shipyard', fresh: true }, { screen: 'storage' }, { screen: 'draw', help: true }, { screen: 'draw', place: 'quick', help: true }, { screen: 'hangar' }, { screen: 'draw', place: 'quick' }, { screen: 'editor', ship: 'x/y?z' }, { screen: 'draw' }, { screen: 'receive', code: 'Ab-_9' }, { screen: 'guide' }];
  for (const r of all) assert.deepEqual(parseAddress(addressOf(r)), r);
});
test('an empty address is home, and the draw screen may carry a handoff', () => {
  for (const a of ['', '#', '#/']) assert.deepEqual(parseAddress(a), { screen: 'home' });
  assert.deepEqual(parseAddress('#/draw?to=abc'), { screen: 'draw' });
});
test('unknown addresses are nothing', () => {
  for (const a of ['#/nope', '#/edit', '#/edit/', '#/ship/', '#/ship/%', '#/battle', '#/campaign/x', '#/constructor']) assert.equal(parseAddress(a), null, a);
});
