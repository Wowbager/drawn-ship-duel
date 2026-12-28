import test from 'node:test';
import assert from 'node:assert/strict';
import { ENEMIES, READY_SHIPS } from '../../src/core/content/index.ts';
import { World } from '../../src/core/battle/world.ts';
import { buildPrice } from '../../src/core/economy/materials.ts';
import { armsOf } from '../../src/core/ship/arms.ts';
import { classOf, classPoints } from '../../src/core/ship/classes.ts';
import { isEmpty, parseDesign, type Block, type ShipDesign } from '../../src/core/ship/design.ts';
import { apart, effectsOf, levels, LEVELS, MOD_IDS, MODIFIERS, modOf, modText, SOURCES, unusedHull, type ModId } from '../../src/core/ship/modifiers.ts';
import { shipStats } from '../../src/core/ship/stats.ts';
import { emptyFields } from '../../src/core/economy/yard.ts';
import { B, ship } from './helpers.ts';

const base = [B('cannon', 0, 0, 1, 2), B('cannon', 3, 0, 1, 2), B('armour', 1, 0, 2, 2), B('armour', 0, 2, 2, 2), B('reactor', 2, 2, 2, 2), B('reactor', 0, 4, 2, 2), B('tank', 2, 4, 2, 2), B('tank', 0, 6, 2, 2), B('engine', 2, 6, 1, 2), B('engine', 3, 6, 1, 2)];
const compact = parseDesign(ship([4, 8], ...base));
/** The same fields in squares of one. */
const split = (b: Block): Block[] => (b.symbol === 'cannon' || b.symbol === 'engine' ? [b] : Array.from({ length: b.w * b.h }, (_, i) => ({ ...b, x: b.x + (i % b.w), y: b.y + Math.floor(i / b.w), w: 1, h: 1 })));
/** Defence and energy in stripes, so that no large block fits. */
const mixed = parseDesign(ship([4, 8], ...base.flatMap(split).map((b, _, all) => { const cells = all.filter((o) => o.w === 1 && o.h === 1), i = cells.indexOf(b); return i < 0 ? b : { ...b, symbol: (['armour', 'reactor', 'tank'] as const)[(b.x + b.y) % 3] }; })));
/** Neat, square and full. */
const square = parseDesign(ship([6, 6], B('cannon', 0, 0, 1, 2), B('cannon', 1, 0, 1, 2), B('armour', 2, 0, 2, 2), B('armour', 4, 0, 2, 2), B('reactor', 0, 2, 2, 2), B('reactor', 2, 2, 2, 2), B('tank', 4, 2, 2, 2), B('tank', 0, 4, 2, 2), ...[2, 3, 4, 5].map((x) => B('engine', x, 4, 1, 2))));
const roomy = (by: number): ShipDesign => parseDesign({ ...compact, hull: [[[0, 0], [4 + by, 0], [4 + by, 8], [0, 8]]] });

test('small blocks alone are not a mixed-up shape, mixed fields are', () => {
  assert.equal(levels(compact).mixed, 0); assert.equal(levels(parseDesign(ship([4, 8], ...base.flatMap(split)))).mixed, 0);
  assert.ok(levels(mixed).mixed >= 1); assert.equal(classPoints(parseDesign(ship([4, 8], ...base.flatMap(split)))), classPoints(compact));
});
test('unused hull earns levels, empty fields don’t count as unused', () => {
  assert.equal(levels(compact).space, 0);
  const of = [1, 2, 3, 6, 30].map((by) => levels(roomy(by)).space); for (let i = 1; i < of.length; i++) assert.ok(of[i] >= of[i - 1]); assert.equal(of.at(-1), LEVELS.most);
  const field = parseDesign({ ...roomy(9), blocks: [...compact.blocks, B('empty', 5, 0, 8, 8)] }); assert.ok(unusedHull(field) < unusedHull(roomy(9)) - 60); assert.equal(levels(field).space, 0);
});
test('empty fields weigh, do and cost nothing', () => {
  for (const { id, design: d } of READY_SHIPS) {
    const without = parseDesign({ ...d, blocks: d.blocks.filter((b) => !isEmpty(b)) });
    assert.deepEqual(shipStats(without), shipStats(d), id); assert.deepEqual(buildPrice(without), buildPrice(d)); assert.equal(classPoints(without), classPoints(d)); assert.ok(emptyFields(d) > 0 && emptyFields(without) === 0);
  }
});
/** Weapons and engines with `gap` free squares around each, in a long row of tanks. */
const airy = (gap: number): ShipDesign => { const k = gap + 1; return parseDesign(ship([4 * k, 4 + gap], ...[0, 1, 2, 3].map((i) => B('cannon', i * k, 0, 1, 2)), ...[0, 1, 2, 3].map((i) => B('engine', i * k, 2 + gap, 1, 2)), ...(gap ? [B('reactor', 0, 2, 1, 1)] : []))); };
test('weapons and engines that keep their distance earn levels, one pair that doesn’t is enough to lose them', () => {
  assert.equal(apart(airy(0)), 0); assert.deepEqual([1, 2, 3].map((g) => levels(airy(g)).apart), [1, 2, 3]);
  const d = airy(3); assert.equal(levels(parseDesign({ ...d, blocks: [...d.blocks, B('engine', 1, 2, 1, 1)] })).apart, 0);
  assert.equal(levels(parseDesign({ ...d, blocks: [...d.blocks, B('empty', 1, 3, 1, 1), B('tank', 1, 0, 1, 1)] })).apart, 3, 'other parts may stand in between');
  assert.equal(levels(parseDesign({ ...d, blocks: d.blocks.slice(0, 3) })).apart, 0, 'two or three are always far apart');
  assert.equal(levels(parseDesign(ship([4, 4], B('cannon', 0, 0, 1, 1), B('cannon', 1, 1, 1, 1), B('engine', 3, 0, 1, 1), B('engine', 3, 3, 1, 1)))).apart, 0, 'corner to corner is not apart');
});
/** Reactors in the middle and a square of tanks `far` squares out in each direction, on spars two squares wide. */
const star = (far: number, dirs: [number, number][], more: Block[] = []): ShipDesign => {
  const spars = dirs.map(([dx, dy]): [number, number][] => { const px = -dy, py = dx, l = Math.hypot(dx, dy), at = (t: number, s: number): [number, number] => [(dx / l) * t + (px / l) * s, (dy / l) * t + (py / l) * s], end = far + 2; return [at(0, -1.5), at(end, -1.5), at(end, 1.5), at(0, 1.5)]; });
  return parseDesign({ version: 2, name: 'Star', hull: [[[-2, -2], [2, -2], [2, 2], [-2, 2]], ...spars], blocks: [B('reactor', -1, -1, 2, 2), ...dirs.map(([dx, dy]) => { const l = Math.hypot(dx, dy); return B('tank', Math.round((dx / l) * far) - 1, Math.round((dy / l) * far) - 1, 2, 2); }), ...more] });
};
const N: [number, number] = [0, -1], E: [number, number] = [1, 0], S: [number, number] = [0, 1], W: [number, number] = [-1, 0], NE: [number, number] = [1, -1];
test('tanks on two, three and four arms earn levels, a tail alone does not', () => {
  assert.equal(classOf(star(8, [N, E, S, W]))?.id, 'frigate');
  assert.deepEqual([[S], [E, W], [E, S, W], [N, E, S, W], [N, NE, E, S, W]].map((dirs) => { const d = star(8, dirs as [number, number][]); return [armsOf(d).count, levels(d).arms]; }), [[1, 0], [2, 1], [3, 2], [4, 3], [5, 3]]);
});
test('an arm needs distance, a direction of its own, open space beside it and a fair share of the tanks', () => {
  const why = (d: ShipDesign) => armsOf(d).groups.flatMap((g) => g.missing ?? []), four = [N, E, S, W];
  assert.equal(armsOf(star(4, four)).count, 0); assert.ok(why(star(4, four)).every((m) => m === 'near'));
  const close = star(9, [N, [1, -2]]); assert.equal(armsOf(close).count, 1); assert.deepEqual(why(close), ['beside']);
  // The same tanks in the corners of a plate.
  const plate = parseDesign({ ...star(8, four), hull: [[[-10, -10], [10, -10], [10, 10], [-10, 10]]] }); assert.ok(armsOf(plate).count <= 2); assert.ok(why(plate).includes('closed'));
  const crumb = parseDesign({ ...star(8, four), blocks: star(8, four).blocks.map((b, i) => (i === 1 ? { ...b, w: 1, h: 1 } : { ...b, ...(b.symbol === 'tank' && { w: 2, h: 2 }) })) }); assert.equal(armsOf(crumb).count, 3); assert.deepEqual(why(crumb), ['few']);
  assert.equal(armsOf(parseDesign({ ...star(8, four), blocks: star(8, four).blocks.slice(1) })).count, 0, 'without a reactor there is no middle');
  const empty = parseDesign({ ...star(8, four), blocks: star(8, four).blocks.map((b) => (b.symbol === 'tank' ? { ...b, symbol: 'empty' as const } : b)) }); assert.equal(levels(empty).arms, 0, 'empty fields hold nothing');
});
test('the length of an arm follows the hull, and neither turning a ship around nor the order of its blocks matters', () => {
  // A hook: straight ahead the tanks are only 5 squares away, along the hull it is much further.
  const hook = parseDesign({ version: 2, name: 'Hook', hull: [[[0, 0], [8, 0], [8, 7], [0, 7], [0, 5], [6, 5], [6, 2], [0, 2]]], blocks: [B('reactor', 0, 0, 2, 2), B('tank', 0, 5, 2, 2)] }), [g] = armsOf(hook).groups;
  assert.ok(g.far > 12 && Math.hypot(g.x - 1, g.y - 1) < 6, `${g.far}`);
  for (const { design: d } of [...Object.values(ENEMIES), ...READY_SHIPS]) {
    const level = levels(d).arms, turned = parseDesign({ ...d, hull: d.hull.map((o) => o.map(([x, y]) => [-x, -y])), blocks: d.blocks.map((b) => ({ ...b, x: -b.x - b.w, y: -b.y - b.h })) });
    assert.equal(armsOf(turned).count, armsOf(d).count, d.name); assert.equal(levels(parseDesign({ ...d, blocks: [...d.blocks].reverse() })).arms, level, d.name);
  }
});
test('the shipyard can tell quickly, even for a page full of tanks', () => {
  const d = parseDesign({ version: 2, name: 'Page', hull: [[[0, 0], [80, 0], [80, 80], [0, 80]]], blocks: [B('reactor', 40, 40, 1, 1), ...Array.from({ length: 499 }, (_, i) => B('tank', (i % 40) * 2, Math.floor(i / 40) * 6 + 1, 1, 1))] }), t = performance.now();
  armsOf(d); assert.ok(performance.now() - t < (process.env.CI ? 1600 : 400));
});
test('each modifier does what it says, once it is earned, and there is only one', () => {
  const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-9 * Math.max(1, b), `${a} ${b}`), gun = (s: ReturnType<typeof shipStats>) => s.mounts[0].spec as { rate: number; cost: number };
  const armed = star(8, [E, S, W]), by = (d: ShipDesign, id: ModId) => { const n = levels(d)[MODIFIERS[id].source]; assert.ok(n, id); return n * MODIFIERS[id].step; };
  const both = (d: ShipDesign, id: ModId) => [shipStats(d, { id }), shipStats(d), by(d, id)] as const;
  { const [a, b, k] = both(mixed, 'reload'); near(gun(a).rate, gun(b).rate * (1 + k)); } { const [a, b, k] = both(armed, 'storage'); near(a.energy, b.energy * (1 + k)); } { const [a, b, k] = both(airy(2), 'thrift'); near(gun(a).cost, gun(b).cost * (1 - k)); }
  { const [a, b, k] = both(roomy(30), 'engine'); near(a.topSpeed, b.topSpeed * (1 + k)); near(a.topTurn, b.topTurn * (1 + k)); } { const [a, b, k] = both(mixed, 'regen'); assert.equal(b.regrow, 0); near(a.regrow, b.armour * k); }
  assert.ok(buildPrice(roomy(30), { id: 'light' }).metal < buildPrice(roomy(30)).metal);
  for (const id of MOD_IDS) { assert.deepEqual(effectsOf(square, { id }), effectsOf(square, {}), 'nothing that was not earned'); assert.equal(modText(square, id), null); }
  // Complicated fields no longer bring cheaper shots or larger tanks.
  assert.equal(modOf(mixed, { id: 'thrift' }), null);
  assert.match(modText(roomy(30), 'engine') ?? '', /^Flies and turns \d+% faster$/); assert.match(modText(mixed, 'regen') ?? '', /^Regrows [\d.]+% armour a second$/);
});
test('even at the highest level no modifier turns a number around', () => { for (const m of Object.values(MODIFIERS)) assert.ok(m.step * LEVELS.most < 0.7 && m.step > 0); });
test('a simple frame never makes a roomy ship much cheaper than a compact one', () => { for (const by of [1, 2, 3, 4]) assert.ok(buildPrice(roomy(by), { id: 'light' }).metal > buildPrice(compact).metal * 0.93, `${by}`); });
// Not for weapons and engines apart: there every single one counts, and the shipyard says so.
test('swapping one small block for another part rarely changes a level', () => {
  let same = 0, all = 0;
  for (const { design: d } of READY_SHIPS) for (const b of d.blocks) for (const symbol of ['armour', 'reactor', 'engine'] as const) {
    if (b.w * b.h > 2 || b.symbol === symbol) continue;
    const l = levels(parseDesign({ ...d, blocks: d.blocks.map((o) => (o === b ? { ...o, symbol } : o)) })), was = levels(d); all++; if (SOURCES.every((s) => s === 'apart' || l[s] === was[s])) same++;
  }
  assert.ok(same / all > 0.85, `${same} of ${all}`);
});
test('a living hull grows back while it lives, never past what it had', () => {
  const w = new World({ teams: [[{ design: mixed, metal: 'plain', mods: { id: 'regen' } }], [{ design: mixed, metal: 'rust' }]], goal: { kind: 'lastStanding' }, seed: 1 }), [a, b] = w.ships, full = a.stats.armour;
  a.armour = b.armour = full / 2;
  for (let i = 0; i < 60; i++) w.step(1 / 60);
  assert.ok(Math.abs(a.armour - full / 2 - a.stats.regrow) < 1e-6); assert.equal(b.armour, full / 2);
  a.armour = full - 1e-4; w.step(1 / 60); assert.equal(a.armour, full);
  a.armour = 0; w.step(1 / 60); assert.equal(a.armour, 0, 'what is gone stays gone');
});
test('types that only have one size of block don’t count for a mixed-up shape', () => {
  const engines = Array.from({ length: 6 }, (_, i) => B('engine', 4, i, 1, 1)); assert.equal(levels(parseDesign({ ...mixed, hull: roomy(1).hull, blocks: [...mixed.blocks, ...engines] })).mixed, levels(mixed).mixed);
});
// Whether they make up for an awkward shape takes thousands of fights: npm run balance:modifiers.
test('a modifier counts in battle, for the ship that has it only', () => {
  const w = new World({ teams: [[{ design: mixed, metal: 'plain', mods: { id: 'reload' } }], [{ design: mixed, metal: 'rust' }]], goal: { kind: 'lastStanding' }, seed: 1 }), [a, b] = w.ships;
  assert.deepEqual(a.stats, shipStats(mixed, { id: 'reload' })); assert.deepEqual(b.stats, shipStats(mixed));
});
