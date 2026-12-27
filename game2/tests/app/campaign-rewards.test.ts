import test from 'node:test';
import assert from 'node:assert/strict';
import { missionFight, type Result } from '../../src/app/campaign/mission-fight.ts';
import { opened } from '../../src/app/campaign/payout.ts';
import { sparringFor, testFlight } from '../../src/app/campaign/test-flight.ts';
import { buildShip, howToUnlock, meansOf, nextStep, refitShip, scrapShip, statusOf, whyNever } from '../../src/app/campaign/yard.ts';
import { Keeper } from '../../src/app/store/keeper.ts';
import type { BattleState } from '../../src/core/battle/types.ts';
import { command, MISSIONS, missionById, newProgress, REPEAT } from '../../src/core/campaign/progress.ts';
import { ENEMIES, CLASSIC_SHIPS } from '../../src/core/content/index.ts';
import { parseDesign } from '../../src/core/ship/design.ts';
import { stock, type MaterialId } from '../../src/core/economy/materials.ts';

/** A plain gunship of nothing but metal. */
const nib = parseDesign({ version: 1, name: 'Plain', hull: [[[0, 0], [3, 0], [3, 4], [0, 4]]], blocks: [{ symbol: 'cannon', x: 1, y: 0, w: 1, h: 2 }, { symbol: 'reactor', x: 0, y: 2, w: 1, h: 1 }, { symbol: 'tank', x: 1, y: 2, w: 1, h: 1 }, { symbol: 'armour', x: 2, y: 2, w: 1, h: 1 }, { symbol: 'engine', x: 1, y: 3, w: 1, h: 1 }] });
const over = (winner: BattleState['winner']) => ({ winner }) as BattleState;

test('every won fight pays once, also when it is fought again', async () => {
  const k = await Keeper.open(null);
  k.setProgress({ ...newProgress(), wins: { [MISSIONS[0].id]: 1 } });
  const m = missionById('nib')!, seen: Result[] = [], start = k.progress().bank.metal, metal = m.reward.metal!, points = command(k.progress());
  const fight = missionFight(k, m, [{ design: nib, metal: 'plain' }], (r) => { seen.push(r); return { title: '' }; });
  const first = fight.setup();
  assert.equal(first.teams[1].length, m.enemies.length); assert.deepEqual(first.skill, ['hard', m.skill]); assert.equal(fight.tip, m.about);
  fight.ended(over(1)); fight.ended(over(-1));
  assert.equal(k.progress().bank.metal, start);
  const won = over(0);
  fight.ended(won); fight.ended(won);
  assert.equal(k.progress().bank.metal, start + metal); assert.equal(k.progress().wins.nib, 1); assert.equal(command(k.progress()), points + m.command);
  assert.notEqual(fight.tip, m.about);
  fight.ended(over(0));
  assert.equal(k.progress().bank.metal, start + metal + Math.round(metal * REPEAT)); assert.equal(k.progress().wins.nib, 2); assert.equal(command(k.progress()), points + m.command);
  assert.deepEqual(seen.map((r) => r.reward?.first ?? null), [null, null, true, true, false]);
  assert.notEqual(fight.setup().seed, first.seed);
});
test('a win brings nothing once the campaign was started over in another window', async () => {
  const k = await Keeper.open(null), seen: Result[] = [], late = MISSIONS[MISSIONS.length - 1];
  missionFight(k, late, [{ design: nib, metal: 'plain' }], (r) => { seen.push(r); return { title: '' }; }).ended(over(0));
  assert.equal(seen[0].reward, null); assert.deepEqual(k.progress(), newProgress());
});
test('a found material opens parts, and only those', () => {
  const all = ['scout', 'frigate', 'cruiser'] as const, by = (...found: MaterialId[]) => ({ found, classes: all });
  const crystal = opened(by('metal'), by('metal', 'crystal')).map((o) => o.part);
  assert.ok(crystal.includes('laserCannon') && !crystal.includes('pulseCannon') && !crystal.includes('missile') && !crystal.includes('weakPulsar'));
  assert.deepEqual(opened(by('metal'), by('metal')), []);
  assert.equal(opened(by('metal'), by('metal', 'crystal')).find((o) => o.part === 'reactor')?.large, true);
  assert.ok(opened(by('metal', 'crystal'), by('metal', 'crystal', 'isotopes')).some((o) => o.part === 'shotgun'));
  // A part that is too large for every class the player knows is no news yet. It is once the class is learned.
  const scout = { found: ['metal', 'crystal', 'isotopes'] as MaterialId[], classes: ['scout'] as const };
  assert.ok(!opened({ ...scout, found: ['metal', 'crystal'] }, scout).some((o) => o.part === 'shotgun'));
  assert.ok(opened(scout, { ...scout, classes: all }).some((o) => o.part === 'shotgun'));
});
test('build, change, refit and scrap leave the bank as it was', async () => {
  const k = await Keeper.open(null), s = k.addShip({ place: 'campaign', source: 'copy', design: nib }), bank = stock({ metal: 300 });
  k.setProgress({ ...newProgress(), bank });
  assert.equal(nextStep(s, meansOf(k))!.kind, 'build');
  assert.ok(buildShip(k, s.id) && buildShip(k, s.id));
  assert.equal(k.ship(s.id)!.build!.copies, 2); assert.equal(nextStep(k.ship(s.id)!, meansOf(k)), null);
  k.updateShip(s.id, { ...nib, blocks: nib.blocks.slice(0, -1) });
  assert.equal(statusOf(k.ship(s.id)!), 'changed'); assert.equal(buildShip(k, s.id), false);
  assert.ok(refitShip(k, s.id)); assert.equal(statusOf(k.ship(s.id)!), 'built');
  assert.ok(scrapShip(k, s.id) && scrapShip(k, s.id)); assert.equal(scrapShip(k, s.id), false);
  assert.deepEqual(k.progress().bank, bank); assert.equal(k.ship(s.id)!.build, null);
});
test('nothing is built without the materials, or for the quick battle', async () => {
  const k = await Keeper.open(null), s = k.addShip({ place: 'campaign', source: 'copy', design: nib }), q = k.addShip({ place: 'quick', source: 'copy', design: nib });
  assert.equal(buildShip(k, q.id), false);
  k.setProgress({ ...newProgress(), bank: stock({ metal: 1 }) });
  assert.equal(buildShip(k, s.id), false); assert.equal(k.progress().bank.metal, 1);
});
test('why a ship can’t be built, with the way out', () => {
  const m = { bank: stock({}), found: ['metal' as const], classes: ['scout' as const] };
  assert.match(whyNever(ENEMIES.setSquare.design, m)!, /frigate.*Set Square/);
  assert.match(whyNever(ENEMIES.protractor.design, m)!, /cruiser.*Protractor/);
  assert.equal(howToUnlock('scout', ['scout']), null); assert.equal(howToUnlock('frigate', ['scout', 'frigate']), null);
  const large = CLASSIC_SHIPS.map((s) => whyNever(s.design, m)).filter((w) => w?.includes('too large'));
  assert.ok(large.length);
});
test('a test flight is against a ship of the same class and brings nothing', () => {
  assert.equal(sparringFor(nib), 'nib'); assert.equal(sparringFor(ENEMIES.compass.design), 'setSquare');
  const t = testFlight(nib, {}, () => ({ title: '' }));
  assert.equal(t.mode, 'test'); assert.equal(t.setup().teams[1].length, 1);
});
