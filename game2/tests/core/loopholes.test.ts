/** Ways around the rules that were found once. Each stays shut. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { mixedBonus } from '../../src/core/campaign/progress.ts';
import { CLASSIC_SHIPS, ENEMIES, READY_SHIPS } from '../../src/core/content/index.ts';
import { buildPrice, plus, stock } from '../../src/core/economy/materials.ts';
import { build, refit, scrap, scrapValue, type Means, type Plan } from '../../src/core/economy/yard.ts';
import { cellsOf, type Block, type ShipDesign } from '../../src/core/ship/design.ts';
import { mixedUp } from '../../src/core/ship/modifiers.ts';
import { blockStats, fieldsOf, PART_IDS, partInfo, sizeProblem, weaponOf } from '../../src/core/ship/parts.ts';
import { problems } from '../../src/core/ship/problems.ts';
import { isCovered } from '../../src/core/ship/stats.ts';

const all = [...READY_SHIPS, ...CLASSIC_SHIPS, ...Object.values(ENEMIES)].map((s) => s.design), scout = READY_SHIPS[0].design;
const errors = (d: ShipDesign) => problems(d).filter((p) => p.level === 'error').map((p) => p.text);

test('a part on too small a field does nothing, so it saves no points', () => {
  const f = (b: Partial<Block>) => sizeProblem({ symbol: 'area', w: 1, h: 1, ...b });
  assert.deepEqual([f({}), f({ w: 2 }), f({ symbol: 'cannon', w: 2 }), f({ symbol: 'laser', h: 2 }), f({ symbol: 'missile' }), f({ symbol: 'rangeExtender' })], ['needs 2 by 2', 'needs 3 by 2', null, null, 'needs 1 by 2', 'needs 2 by 2']);
  assert.equal(weaponOf({ symbol: 'area', w: 1, h: 1 }), null); assert.equal(blockStats({ symbol: 'rangeExtender', w: 1, h: 2 }).rangeBoost, 0);
  for (const id of PART_IDS) { const i = partInfo(id); for (const [w, h] of i.sizes) { const b: Block = { symbol: i.symbol, x: 0, y: 0, w, h }; assert.equal(fieldsOf(b), cellsOf(b).length, `${id} ${w}x${h} counts what it covers`); } }
});
test('a strip is no better than single squares, and antimatter has one size', () => {
  const make = (w: number, h: number) => blockStats({ symbol: 'antimatter', w, h }).recharge;
  assert.equal(make(3, 3), 30); assert.equal(make(1, 9), 0);
  for (const symbol of ['reactor', 'tank', 'armour', 'energyShield'] as const) { const all = (w: number, h: number) => { const s = blockStats({ symbol, w, h }); return s.recharge + s.energy + s.armour + s.shield; }; assert.ok(Math.abs(all(1, 9) - 9 * all(1, 1)) < 1e-9); assert.ok(all(3, 3) > all(1, 9)); }
});
test('hull on top of hull is an error, and no ship of ours has it', () => {
  assert.deepEqual(all.flatMap(errors), []);
  assert.match(errors({ ...scout, hull: [...scout.hull, scout.hull[0]] }).join(), /on top of each other/);
  assert.match(errors({ ...scout, hull: [[...scout.hull[0], ...scout.hull[0]], ...scout.hull.slice(1)] }).join(), /on top of each other/);
});
test('a ship of empty fields only can’t be built', () => assert.match(errors({ ...scout, blocks: scout.blocks.map((b): Block => ({ symbol: 'empty', x: b.x, y: b.y, w: b.w, h: b.h })) }).join(), /only empty fields/));
test('an empty field covers no side gun', () => {
  const gun: Block = { symbol: 'cannon', x: 1, y: 1, w: 1, h: 2, side: 'right' }, d = (symbol: Block['symbol']): ShipDesign => ({ version: 2, name: 'x', hull: [[[0, 0], [3, 0], [3, 4], [0, 4]]], blocks: [gun, { symbol, x: 2, y: 1, w: 1, h: 2 }] }) as ShipDesign;
  assert.equal(isCovered(d('tank'), gun), true); assert.equal(isCovered(d('empty'), gun), false);
});
test('the order of the blocks changes no modifier', () => { for (const d of all) assert.equal(mixedUp({ ...d, blocks: [...d.blocks].reverse() }), mixedUp(d), d.name); });
test('another outline alone is no other design', () => {
  const moved = { ...scout, hull: [scout.hull[0].map(([x, y], i) => [x + (i ? 0 : 0.5), y] as [number, number]), ...scout.hull.slice(1)] };
  assert.equal(mixedBonus([scout, moved]), 1); assert.ok(mixedBonus([scout, READY_SHIPS[1].design]) > 1);
});
test('scrapping returns what was paid, also when prices changed since', () => {
  const m: Means = { bank: stock({ metal: 9999, crystal: 999, isotopes: 999, plasma: 999, antimatter: 999 }), found: ['metal', 'crystal', 'isotopes', 'plasma', 'antimatter'], classes: ['scout', 'frigate', 'cruiser'] };
  // Paid at old prices: 7 metal more than one costs today.
  const price = buildPrice(scout), old = plus(price, { metal: 7 });
  let p: Plan = { design: scout, mods: {}, build: { design: scout, mods: {}, copies: 1, paid: old } };
  assert.deepEqual(scrapValue(p.build!), old);
  const two = build(p, m)!; p = { ...p, build: two.build };
  const a = scrap(p, two.bank)!, b = scrap({ ...p, build: a.build }, a.bank)!;
  assert.equal(b.build, null); assert.deepEqual(b.bank, plus(m.bank, old));
  const other = READY_SHIPS[1].design, r = refit({ design: other, mods: {}, build: two.build }, { ...m, bank: two.bank })!;
  assert.deepEqual(plus(r.bank, r.build!.paid!), plus(m.bank, old));
});
