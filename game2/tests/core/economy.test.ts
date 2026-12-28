import test from 'node:test';
import assert from 'node:assert/strict';
import { READY_SHIPS } from '../../src/core/content/index.ts';
import { blockPrice, buildPrice, covers, isNothing, MATERIALS, missing, needsOf, plus, PRICES, stock, type Stock } from '../../src/core/economy/materials.ts';
import { build, isOutdated, isUnlocked, locked, offerBuild, offerRefit, refit, scrap, whyNotBuild, type Build, type Means, type Plan } from '../../src/core/economy/yard.ts';
import { seededRandom } from '../../src/core/geometry.ts';
import { PART_IDS, partInfo, sizeProblem } from '../../src/core/ship/parts.ts';
import type { Mods } from '../../src/core/ship/modifiers.ts';
import { finished } from '../../tools/fills.ts';
import { B, ship } from './helpers.ts';

const rich: Means = { bank: stock({ metal: 5000, crystal: 500, isotopes: 500, plasma: 500 }), found: MATERIALS, classes: ['scout', 'frigate', 'cruiser'] };
const wasp = finished('wasp')[0], plan = (design = wasp, b: Build | null = null, mods: Mods = {}): Plan => ({ design, mods, build: b });
const worth = (b: Build | null) => (b ? plus(stock({}), buildPrice(b.design, b.mods), b.copies) : stock({})), total = (bank: Stock, b: Build | null) => plus(bank, worth(b));

test('every part has a price in whole numbers, and needs metal', () => {
  for (const id of PART_IDS) {
    if (id === 'empty') { assert.ok(isNothing(blockPrice(B('empty', 0, 0, 2, 2)))); continue; }
    const p = partInfo(id); assert.ok(PRICES[id]);
    for (const [w, h] of p.sizes) { const price = blockPrice(B(p.symbol, 0, 0, w, h, { ...(p.weapon?.fan && { side: 'left' as const }), ...(p.enemyOnly && { weak: true as const }) })); assert.ok(price.metal > 0 && MATERIALS.every((m) => Number.isInteger(price[m]) && price[m] >= 0), id); }
  }
});
test('every weapon of a symbol needs the same materials, and a larger one more of them', () => {
  const needs = (symbol: Parameters<typeof B>[0], w: number, h: number) => needsOf(B(symbol, 0, 0, w, h));
  const kinds = new Map(PART_IDS.filter((id) => partInfo(id).weapon).map((id) => [partInfo(id).symbol, new Set<string>()]));
  for (const [symbol, seen] of kinds) for (let w = 1; w < 6; w++) for (let h = 1; h < 6; h++) if (!sizeProblem({ symbol, w, h })) seen.add(needs(symbol, w, h).join());
  assert.deepEqual(Object.fromEntries([...kinds].map(([s, seen]) => [s, [...seen]])), { cannon: ['metal'], laser: ['metal,crystal'], shotgun: ['metal,isotopes'], rocket: ['metal,isotopes'], missile: ['metal,isotopes'], area: ['metal,plasma'], torpedo: ['metal,isotopes'] });
  for (const [symbol, small, large] of [['laser', [1, 1], [2, 3]], ['torpedo', [1, 2], [2, 3]], ['rocket', [1, 2], [1, 3]], ['cannon', [1, 2], [2, 3]], ['shotgun', [1, 3], [2, 3]]] as const) assert.ok(covers(blockPrice(B(symbol, 0, 0, large[0], large[1])), blockPrice(B(symbol, 0, 0, small[0], small[1]))), symbol);
  assert.ok(blockPrice(B('missile', 0, 0, 1, 2)).isotopes > blockPrice(B('missile', 0, 0, 2, 1)).isotopes && blockPrice(B('missile', 0, 0, 2, 1)).isotopes > blockPrice(B('rocket', 0, 0, 1, 2)).isotopes);
});
test('hull costs metal, empty fields cost nothing', () => {
  const small = ship([2, 3], B('reactor', 0, 0, 1, 1)), large = ship([6, 6], B('reactor', 0, 0, 1, 1));
  assert.ok(buildPrice(large).metal > buildPrice(small).metal);
  assert.deepEqual(buildPrice(ship([6, 6], B('reactor', 0, 0, 1, 1), B('empty', 2, 2, 3, 3))), buildPrice(large));
});

test('parts unlock once all their materials were found', () => {
  const laser = B('laser', 0, 0, 1, 1);
  assert.ok(isUnlocked(B('cannon', 0, 0, 1, 2), ['metal'])); assert.ok(!isUnlocked(laser, ['metal'])); assert.ok(isUnlocked(laser, ['metal', 'crystal']));
  const d = ship([4, 5], laser, B('cannon', 1, 0, 1, 2), B('engine', 0, 4, 1, 1)), no = locked(d, ['metal']);
  assert.deepEqual(no.needs, ['crystal']); assert.deepEqual(no.blocks, [laser]); assert.deepEqual(locked(d, MATERIALS), { blocks: [], needs: [] });
});
test('why a plan can’t be built, in order of what matters', () => {
  const ok = { found: MATERIALS, classes: ['scout'] as const }, all = { found: MATERIALS, classes: ['scout', 'frigate', 'cruiser'] as const };
  assert.equal(whyNotBuild(wasp, ok), null);
  assert.match(whyNotBuild(ship([2, 2], B('reactor', 5, 5, 1, 1)), ok) ?? '', /outside the hull/);
  assert.match(whyNotBuild(finished('mantis')[0], ok) ?? '', /frigate.*can’t build/); assert.match(whyNotBuild(ship([4, 4], B('reactor', 0, 0, 4, 4)), all) ?? '', /too large/);
  assert.match(whyNotBuild(ship([4, 4], B('area', 0, 0, 2, 2, { weak: true })), all) ?? '', /only enemies/);
  assert.match(whyNotBuild(finished('firefly')[0], { ...ok, found: ['metal'] }) ?? '', /needs isotopes/);
  for (const r of READY_SHIPS) assert.equal(whyNotBuild(r.design, all), null, `${r.id} with its empty fields`);
});

test('building pays, refitting settles the difference, scrapping gives everything back', () => {
  const one = build(plan(), rich)!; assert.equal(one.build!.copies, 1); assert.deepEqual(plus(one.bank, buildPrice(wasp)), rich.bank);
  const two = build(plan(wasp, one.build), { ...rich, bank: one.bank })!; assert.equal(two.build!.copies, 2);
  const other = finished('beetle')[0], changed = plan(other, two.build); assert.ok(isOutdated(changed) && !isOutdated(plan(wasp, two.build)));
  assert.match(offerBuild(changed, rich).why ?? '', /Refit/); assert.equal(build(changed, rich), null);
  const r = refit(changed, { ...rich, bank: two.bank })!; assert.equal(r.build!.copies, 2); assert.deepEqual(total(r.bank, r.build), rich.bank);
  const last = scrap(plan(other, r.build), r.bank)!, none = scrap(plan(other, last.build), last.bank)!;
  assert.equal(last.build!.copies, 1); assert.equal(none.build, null); assert.deepEqual(none.bank, rich.bank);
  assert.equal(scrap(plan(), rich.bank), null); assert.equal(refit(plan(), rich), null);
});
test('without enough materials nothing happens, and the words say what is missing', () => {
  const price = buildPrice(wasp), poor = { ...rich, bank: { ...price, metal: price.metal - 3 } };
  assert.equal(offerBuild(plan(), poor).why, 'You need 3 metal more.'); assert.equal(build(plan(), poor), null);
  assert.ok(build(plan(), { ...rich, bank: price })!.bank.metal === 0);
  assert.ok(covers(price, price) && isNothing(missing(price, price)));
});
test('no order of building, changing and scrapping creates or loses materials', () => {
  const designs = READY_SHIPS.flatMap((s) => [s.design, ...finished(s.id)]), mods: Mods[] = [{}, { id: 'light' }, { id: 'reload' }, { id: 'thrift' }];
  for (let seed = 1; seed <= 20; seed++) {
    const r = seededRandom(seed), pick = <T>(a: readonly T[]) => a[Math.floor(r() * a.length)];
    let bank = stock({ metal: 900, crystal: 80, isotopes: 40, plasma: 8 }), p = plan(pick(designs), null, pick(mods)), done = 0;
    const all = bank;
    for (let k = 0; k < 60; k++) {
      const v = r(), m = { ...rich, bank };
      if (v < 0.3) { p = { ...p, design: pick(designs), mods: pick(mods) }; continue; }
      const deal = v < 0.6 ? build(p, m) : v < 0.8 ? refit(p, m) : scrap(p, bank);
      if (deal) { bank = deal.bank; p = { ...p, build: deal.build }; done++; }
      assert.deepEqual(total(bank, p.build), all, `seed ${seed}, step ${k}`); assert.ok(MATERIALS.every((id) => bank[id] >= 0));
    }
    assert.ok(done > 10);
  }
});
test('a refit to something cheaper gives the difference back', () => {
  const dear = finished('hornbill')[0], cheap = READY_SHIPS.find((s) => s.id === 'hornbill')!.design, b = build(plan(dear), rich)!, o = offerRefit(plan(cheap, b.build), { ...rich, bank: stock({}) });
  assert.equal(o.why, null); assert.ok(o.back.metal > 0 && isNothing(o.price));
});
