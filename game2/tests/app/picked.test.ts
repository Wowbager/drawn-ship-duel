/** Where the map opens, and where the hangar leads back to. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { pickedMission, pickMission } from '../../src/app/campaign/picked.ts';
import { waitFor, wayOn } from '../../src/app/campaign/waiting.ts';
import { missionById, MISSIONS, newProgress, nextMission } from '../../src/core/campaign/progress.ts';

const memory = () => { const m = new Map<string, unknown>(); return { recall: <T>(k: string) => m.get(k) as T | undefined, remember: (k: string, v: unknown) => { m.set(k, v); } }; };

test('after a win the map moves on, past missions that were left out', () => {
  const store = memory(), start = newProgress(), first = nextMission(start), p = { ...start, wins: { [first.id]: 1 } };
  pickMission(store, first);
  assert.notEqual(pickedMission(store, p).id, first.id);
  // Everything in the first sector but one, and its gate: the next sector opens the map.
  const rim = MISSIONS.filter((m) => m.sector === 'rim'), won = { ...start, wins: Object.fromEntries(rim.filter((m) => m.id !== 'nib').map((m) => [m.id, 1])) };
  pickMission(store, rim.at(-1)!);
  assert.notEqual(pickedMission(store, won).sector, 'rim');
  // The one that was left out is still there for who wants it.
  pickMission(store, missionById('nib')!); assert.equal(pickedMission(store, won).id, 'nib');
});
test('the way on leads back to the fight someone was getting ready for', () => {
  const p = newProgress(), m = MISSIONS[0];
  waitFor(m); assert.deepEqual(wayOn(p), { label: `Back to ${m.name}`, route: { screen: 'ready', mission: m.id } });
  // The campaign was started over meanwhile.
  waitFor(MISSIONS.at(-1)!); assert.equal(wayOn(p).route.screen, 'campaign');
  waitFor(null); assert.equal(wayOn(p).route.screen, 'campaign');
});
