import test from 'node:test';
import assert from 'node:assert/strict';
import { enemyFleet, MISSIONS, newProgress, whyNotFly, win, type Progress } from '../../src/core/campaign/progress.ts';
import type { ShipDesign } from '../../src/core/ship/design.ts';
import { finished } from '../../tools/fills.ts';
import { battle, fight } from './helpers.ts';

const s = Object.fromEntries(['wasp', 'beetle', 'firefly', 'mantis', 'stingray', 'badger', 'hornbill', 'walrus', 'heron'].map((id) => [id, finished(id)[0]])) as Record<string, ShipDesign>;
const scouts = (n: number) => [s.wasp, s.beetle, s.firefly, s.beetle, s.wasp, s.beetle].slice(0, n), frigates = [s.mantis, s.badger, s.stingray, s.badger];
/** A fleet someone could have by then. */
const FLEETS: Record<string, ShipDesign[]> = {
  dot: [s.wasp], nib: scouts(2), pencil: scouts(2), spark: scouts(3), alone: [s.beetle], speck: scouts(4), line: scouts(4), gate1: scouts(5),
  arc: [s.mantis, ...scouts(4)], stencil: [s.mantis, s.badger, s.beetle], scouts: scouts(5), divider: [s.mantis, s.badger, ...scouts(2)], bracket: frigates.slice(0, 3), acid: [...frigates.slice(0, 3), s.beetle], cross: [...frigates.slice(0, 3), s.beetle], gate2: [...frigates.slice(0, 3), s.beetle],
  trammel: [s.hornbill, s.mantis, s.beetle], tsquare: [s.hornbill, s.mantis, s.wasp, s.beetle], wolves: frigates, deep: [s.hornbill, ...frigates.slice(0, 2), s.beetle], duel: [s.hornbill], rulers: [s.hornbill, s.heron], siege: [s.hornbill, s.heron, s.badger], ruler: [s.hornbill, s.heron, ...frigates.slice(0, 2)],
};
let p: Progress = newProgress();
for (const m of MISSIONS) {
  const now = p, fleet = FLEETS[m.id];
  p = win(p, m, fleet).progress;
  test(`${m.name} can be won by a sensible fleet`, () => {
    assert.equal(whyNotFly(now, m, fleet), null);
    const foes = enemyFleet(now, m).map((e) => e.design);
    for (let seed = 1; seed <= 12; seed++) if (fight(battle(fleet, foes, seed, ['hard', m.skill])).winner === 0) return;
    assert.fail('lost 12 times');
  });
}
