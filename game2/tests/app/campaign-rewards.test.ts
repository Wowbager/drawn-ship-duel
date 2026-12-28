import test from 'node:test';
import assert from 'node:assert/strict';
import { missionFight, type Result } from '../../src/app/campaign/mission-fight.ts';
import { opened } from '../../src/app/campaign/payout.ts';
import { roomFor, roomInWords } from '../../src/app/campaign/room.ts';
import { sparringFor, testFlight } from '../../src/app/campaign/test-flight.ts';
import { buildShip, howToUnlock, meansOf, nextStep, refitShip, scrapShip, statusOf, whyNever } from '../../src/app/campaign/yard.ts';
import { Keeper } from '../../src/app/store/keeper.ts';
import type { BattleState } from '../../src/core/battle/types.ts';
import { command, MISSIONS, missionById, newProgress, REPEAT, rewardFor, SCRAP, scrapFor } from '../../src/core/campaign/progress.ts';
import { ENEMIES, CLASSIC_SHIPS, READY_SHIPS } from '../../src/core/content/index.ts';
import { parseDesign } from '../../src/core/ship/design.ts';
import { stock, type MaterialId } from '../../src/core/economy/materials.ts';

/** A plain gunship of nothing but metal. */
const nib = parseDesign({ version: 1, name: 'Plain', hull: [[[0, 0], [3, 0], [3, 4], [0, 4]]], blocks: [{ symbol: 'cannon', x: 1, y: 0, w: 1, h: 2 }, { symbol: 'reactor', x: 0, y: 2, w: 1, h: 1 }, { symbol: 'tank', x: 1, y: 2, w: 1, h: 1 }, { symbol: 'armour', x: 2, y: 2, w: 1, h: 1 }, { symbol: 'engine', x: 1, y: 3, w: 1, h: 1 }] });
const over = (winner: BattleState['winner'], foes: { design: typeof nib; alive: boolean }[] = []) => ({ winner, ships: foes.map((f) => ({ team: 1, alive: f.alive, entrant: { design: f.design } })) }) as unknown as BattleState;
const shot = (down: number, of: number) => Array.from({ length: of }, (_, i) => ({ design: ENEMIES.nib.design, alive: i >= down }));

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
test('a lost fight brings scrap for the ships that were shot down, once, and nothing else', async () => {
  const k = await Keeper.open(null), seen: Result[] = [], m = missionById('nib')!;
  k.setProgress({ ...newProgress(), wins: { [MISSIONS[0].id]: 1 } });
  const start = k.progress(), fight = missionFight(k, m, [{ design: nib, metal: 'plain' }], (r) => { seen.push(r); return { title: '' }; }), lost = over(1, shot(2, 3));
  fight.ended(over(1, shot(0, 3)));
  assert.deepEqual(k.progress(), start);
  fight.ended(lost); fight.ended(lost);
  const scrap = Math.round(m.reward.metal! * SCRAP * 2 / 3);
  assert.ok(scrap > 0); assert.deepEqual(k.progress(), { ...start, bank: { ...start.bank, metal: start.bank.metal + scrap } });
  assert.deepEqual(seen.map((r) => [r.reward, r.down, r.scrap.metal]), [[null, 0, 0], [null, 2, scrap], [null, 2, scrap]]);
});
test('losing never pays as well as winning, and never brings a rare material', () => {
  for (const m of MISSIONS) for (const wins of [0, 1]) {
    const p = { ...newProgress(), wins: { [m.id]: wins } }, all = m.enemies.map((id) => ENEMIES[id].design), s = scrapFor(p, m, all, all);
    assert.ok(s.metal < rewardFor(p, m, []).stock.metal, m.id);
    assert.equal(s.crystal + s.isotopes + s.plasma, 0);
  }
});
test('the game says when another ship can be built', async () => {
  const k = await Keeper.open(null), wasp = READY_SHIPS.find((r) => r.id === 'wasp')!.design;
  assert.equal(roomFor(k), null, 'the first ship has help of its own');
  const s = k.addShip({ place: 'campaign', source: 'copy', design: wasp });
  assert.ok(buildShip(k, s.id));
  assert.deepEqual([roomFor(k)!.places, roomFor(k)!.short, roomFor(k)!.own], [1, 0, null]);
  const plan = k.addShip({ place: 'campaign', source: 'drawn', design: nib });
  assert.equal(roomFor(k)!.own?.id, plan.id);
  k.removeShip(plan.id); k.setProgress({ ...k.progress(), bank: stock({ metal: 30 }) });
  assert.ok(roomFor(k)!.short > 0 && roomFor(k)!.short <= 25); assert.match(roomInWords(roomFor(k)!), /more metal/);
  k.setProgress({ ...k.progress(), bank: stock({ metal: 300 }) }); assert.ok(buildShip(k, s.id));
  assert.equal(roomFor(k), null, 'the fleet is full');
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
  assert.ok(['lightning', 'laserBeam'].every((id) => crystal.includes(id as (typeof crystal)[number])), 'all lasers together');
  assert.deepEqual(opened(by('metal'), by('metal')), []);
  assert.equal(opened(by('metal'), by('metal', 'crystal')).find((o) => o.part === 'reactor')?.large, true);
  assert.ok(opened(by('metal', 'crystal'), by('metal', 'crystal', 'isotopes')).some((o) => o.part === 'shotgun'));
  // A part that is too large for every class the player knows is no news yet. It is once the class is learned.
  const scout = { found: ['metal', 'crystal', 'isotopes'] as MaterialId[], classes: ['scout'] as const };
  assert.ok(!opened({ ...scout, found: ['metal', 'crystal'] }, scout).some((o) => o.part === 'shotgun'));
  assert.deepEqual(opened(scout, { ...scout, classes: ['scout', 'frigate'] }).filter((o) => o.part === 'shotgun'), [{ part: 'shotgun', large: false, w: 1, h: 3 }], 'the small one comes with the frigate');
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
  const t = testFlight(nib, {});
  assert.equal(t.mode, 'test'); assert.equal(t.setup().teams[1].length, 1);
});
