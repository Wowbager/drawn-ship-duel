import test from 'node:test';
import assert from 'node:assert/strict';
import { CLASSIC_SHIPS, ENEMIES, READY_SHIPS } from '../../src/core/content/index.ts';
import { cellsOf, parseDesign, type Block, type Point, type ShipDesign } from '../../src/core/ship/design.ts';
import { bareSides } from '../../src/view/hull/bare.ts';
import { splitShip } from '../../src/view/hull/outliers.ts';
import { exhaustsOf, seepsOf } from '../../src/view/hull/exhausts.ts';
import { FAMILIES, heatOf } from '../../src/view/hull/heat.ts';
import { boundsOf, gridFor } from '../../src/view/hull/outline.ts';
import { paintHull, type HullPixels } from '../../src/view/hull/paint.ts';
import { onPaper, planHull, type HullPlan } from '../../src/view/hull/plan.ts';
import { boxHull } from '../../src/app/screens/draw/work.ts';
import { kindOf, LAMPS, lookOf, type Look } from '../../src/view/hull/looks.ts';
import { MOD_IDS } from '../../src/core/ship/modifiers.ts';
import { LEAST } from '../../src/view/hull/plates.ts';
import { areas, fillOutlines } from '../../src/view/hull/raster.ts';

const all = [...READY_SHIPS, ...CLASSIC_SHIPS, ...Object.values(ENEMIES)].map((s) => s.design);
const ready = (id: string) => CLASSIC_SHIPS.find((s) => s.id === id)!.design;
const B = (symbol: Block['symbol'], x: number, y: number, w: number, h: number, side?: 'left' | 'right'): Block => ({ symbol, x, y, w, h, ...(side && { side }) });
const ship = (hull: Point[][], blocks: Block[]): ShipDesign => parseDesign({ version: 2, name: 'Test', hull, blocks });
const box = (x: number, y: number, w: number, h: number): Point[] => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
const familyIn = (p: HullPlan) => new Set(p.zone.filter((_, i) => p.area[i] > 0).map((k) => FAMILIES[k]));
const PLAIN: Look = lookOf(READY_SHIPS[0].design);
const covered = (p: HullPixels) => { let n = 0; for (let i = 3; i < p.data.length; i += 4) if (p.data[i] > 127) n++; return n / p.scale ** 2; };
const alphaAt = (p: HullPixels, x: number, y: number) => p.data[(Math.round((y - p.y) * p.scale) * p.W + Math.round((x - p.x) * p.scale)) * 4 + 3];

test('the heat of a component spreads, evenly to both sides', () => {
  const d = ship([box(0, 0, 10, 10)], [B('reactor', 1, 4, 2, 2)]), b = boundsOf(d), heat = heatOf(d, b, 100), power = FAMILIES.indexOf('power');
  assert.ok(heat(power, 2, 5) > heat(power, 2, 8));
  assert.ok(Math.abs(heat(power, 2, 5) - heat(power, 8, 5)) < 0.02, 'left and right are averaged');
  assert.equal(heat(FAMILIES.indexOf('shield'), 2, 5), 0);
});
test('weapons leave no trace: a hull with and without them has the same surfaces', () => {
  const inner = [B('reactor', 3, 4, 2, 2), B('engine', 3, 8, 2, 2)], guns = [B('cannon', 0, 0, 1, 4), B('laser', 7, 0, 1, 3), B('area', 5, 6, 2, 2)], hull = [box(0, 0, 8, 10)];
  const b = boundsOf(ship(hull, inner)), without = heatOf(ship(hull, inner), b, 80), withGuns = heatOf(ship(hull, [...inner, ...guns]), b, 80);
  for (let k = 0; k < FAMILIES.length; k++) for (let y = 0.5; y < 10; y++) assert.equal(withGuns(k, 6, y), without(k, 6, y));
  assert.deepEqual([...familyIn(planHull(ship(hull, [B('cannon', 0, 0, 2, 3), B('rocket', 4, 0, 1, 3)])))], ['plain']);
});
test('zones are few and large enough', () => {
  for (const d of all) {
    const p = planHull(d), size = new Map<number, number>(), least = Math.max(LEAST.squares, p.cells * LEAST.share);
    p.zone.forEach((k, i) => { if (p.area[i]) size.set(k, (size.get(k) ?? 0) + p.area[i]); });
    assert.ok(size.size >= 1 && size.size <= 6, `${d.name} has ${size.size} kinds of surface`);
    // Separate parts such as side pods may be smaller, because they have no neighbour to join.
    if (d.hull.length === 1) for (const [k, n] of size) assert.ok(n >= least - 0.5, `${d.name}: ${FAMILIES[k]} covers only ${n.toFixed(1)} squares`);
  }
});
test('at most one large machine of a kind, or a mirrored pair', () => {
  for (const d of all) {
    const { machines, bounds } = planHull(d);
    for (const family of FAMILIES) {
      const of = machines.filter((m) => m.family === family);
      assert.ok(of.length <= 2);
      if (of.length === 1) assert.equal(of[0].x, bounds.mid);
      if (of.length === 2) { assert.ok(Math.abs(of[0].x + of[1].x - 2 * bounds.mid) < 1e-9); assert.equal(of[0].y, of[1].y); }
    }
  }
});
test('a symmetrical ship gets a symmetrical hull', () => {
  const p = paintHull(planHull(ready('charger')), PLAIN, 8), mid = boundsOf(ready('charger')).mid;
  let compared = 0, off = 0;
  for (let y = p.y + 4; y < p.y + p.H / p.scale - 4; y += 0.5) for (let dx = 0.5; dx < 8; dx += 0.5) if (alphaAt(p, mid + dx, y) !== undefined) { compared++; if (Math.abs(alphaAt(p, mid + dx, y) - alphaAt(p, mid - dx, y)) > 60) off++; }
  assert.ok(compared > 200 && off / compared < 0.02, `${off} of ${compared} places differ`);
});
/** The drawing that showed the fault: 17 squares wide, with slanted arms that cut squares in half and guns on struts. */
const ODD: ShipDesign = (() => {
  const right: Point[] = [[8.5, 2.75], [9.25, 2], [10, 2], [10, 0], [11, 0], [11, 3], [10.5, 3], [10.75, 4.75], [11, 5], [13.5, 2.5], [14, 2.5], [14, 1], [15, 1], [15, 4], [14.5, 4], [14.5, 4.75], [12.5, 6.5], [12.5, 7.5], [14.25, 9.5], [16, 9.5], [16, 7], [17, 7], [17, 10], [16.5, 10], [16.5, 12.5], [16, 13], [16, 15], [14, 15], [14, 13.5], [12.75, 13.5], [11.5, 12], [11.25, 10], [10, 10], [9.75, 9.5]];
  const half = [B('rocket', 10, 0, 1, 3), B('rocket', 14, 1, 1, 3), B('rocket', 16, 7, 1, 3), B('armour', 9, 3, 1, 1), B('armour', 13, 4, 1, 1), B('armour', 12, 5, 1, 1), B('tank', 9, 5, 1, 1), B('reactor', 10, 6, 2, 2), B('engine', 10, 8, 2, 2), B('tank', 12, 9, 2, 2), B('armour', 15, 10, 1, 1), B('armour', 14, 11, 1, 1), B('armour', 13, 12, 1, 1), B('engine', 14, 13, 2, 2)];
  return ship([[...right, ...right.slice(1).reverse().map(([x, y]): Point => [17 - x, y])]], [...half, ...half.map((b) => ({ ...b, x: 17 - b.x - b.w })), B('reactor', 7, 6, 3, 3), B('armour', 8, 4, 1, 1), B('tank', 8, 5, 1, 1)]);
})();
/** Simple ships of any width. Small ones are worked out larger, so their edges fall between the pixels of the plan. */
const narrow = (w: number) => ship([[[w / 2, 0], [w, 5], [w, 8], [w - 0.75, 9], [0.75, 9], [0, 8], [0, 5]]], [B('cannon', 0, 5, 1, 2), B('cannon', w - 1, 5, 1, 2), B('engine', 0, 7, 1, 1), B('engine', w - 1, 7, 1, 1), B('reactor', 1, 5, w - 2, 2)]);
test('both halves of an even ship are the same to the pixel, for odd and even widths and every modifier', () => {
  for (const d of [ODD, narrow(5), narrow(6), narrow(7), narrow(8), ready('charger')]) {
    const plan = planHull(d);
    for (const mods of [[], ...MOD_IDS.map((id) => [{ id, level: 3 }])]) for (const scale of mods.length ? [8] : [8, 13.7]) {
      const p = paintHull(plan, { ...PLAIN, mods }, scale); let off = 0, all = 0;
      // Colours are not compared, because the light comes from the left.
      for (let y = 0; y < p.H; y++) for (let x = 1; x < p.W; x++) { const a = p.data[(y * p.W + x) * 4 + 3]; if (a) all++; if (Math.abs(a - p.data[(y * p.W + p.W - x) * 4 + 3]) > 8) off++; }
      assert.ok(all > 500 && off <= all * 0.0005, `${d.blocks.length} blocks, ${mods[0]?.id ?? 'plain'} at ${scale}: ${off} of ${all} pixels differ`);
    }
    for (const m of plan.mounts) assert.ok(plan.mounts.some((o) => Math.abs(o.x + m.x - 2 * plan.bounds.mid) < 1e-6 && o.y === m.y && (!m.foot || (o.foot && Math.abs(o.foot[0] + m.foot[0] - 2 * plan.bounds.mid) < 1e-6 && Math.abs(o.foot[1] - m.foot[1]) < 1e-6))), 'struts are mirrored too');
  }
});
test('the same design always gives the same picture, and metals only change its colour', () => {
  const d = ready('raider'), a = paintHull(planHull(d), PLAIN, 8), b = paintHull(planHull(structuredClone(d)), PLAIN, 8), red = paintHull(planHull(d), { ...PLAIN, metal: [142, 84, 62] }, 8);
  assert.deepEqual(a.data, b.data);
  assert.notDeepEqual(a.data, red.data);
  for (let i = 3; i < a.data.length; i += 4) assert.equal(a.data[i], red.data[i]);
});
test('notches of side weapons are cut off, real hull beside them is not', () => {
  const guns = [B('cannon', 0, 4, 2, 3, 'left'), B('reactor', 3, 4, 2, 2)];
  const p = paintHull(planHull(ship([[[0, 0], [8, 0], [8, 10], [0, 10], [0, 5.8], [-0.4, 5.8], [-0.4, 5.2], [0, 5.2]]], guns)), PLAIN, 10);
  assert.equal(alphaAt(p, -0.25, 5.5), 0);
  assert.equal(alphaAt(p, 0.3, 5.5), 255);
  assert.equal(alphaAt(paintHull(planHull(ship([box(-1.4, 0, 9, 10)], guns)), PLAIN, 10), -0.7, 5.5), 255);
});
test('flames come out where the hull ends, and buried engines show none', () => {
  const d = ship([box(0, 0, 6, 20)], [B('engine', 2, 18, 2, 2), B('engine', 2, 8, 2, 2), B('engine', 0, 15, 2, 1)]), e = exhaustsOf(d, 3);
  assert.deepEqual(e.map((x) => x.way), [0, -1]);
  assert.ok(Math.abs(e[0].y - 20) < 0.2 && Math.abs(e[1].x) < 0.2);
});
test('every ship with an engine leaves a trail, a faint one if the engine is covered', () => {
  const seeps = (d: ShipDesign) => seepsOf(d, exhaustsOf(d, 3)), near = (a: number, b: number) => Math.abs(a - b) < 0.2;
  const deep = seeps(ship([box(0, 0, 6, 20)], [B('engine', 2, 8, 2, 2), B('engine', 2, 5, 2, 2)]));
  assert.equal(deep.length, 1, 'engines behind each other share one'); assert.ok(deep[0].covered && near(deep[0].y, 20) && deep[0].x === 3);
  assert.deepEqual(seeps(ship([box(0, 0, 6, 20)], [B('engine', 2, 18, 2, 2), B('engine', 2, 8, 2, 2)])), [], 'an open engine hides those in front of it');
  assert.equal(seeps(ship([box(0, 0, 6, 20)], [B('engine', 4, 18, 2, 2), B('engine', 0, 8, 2, 2)])).length, 1, 'but not those beside it');
  const wide = seeps(ship([box(0, 0, 6, 20)], [B('engine', 0, 15, 2, 1), B('engine', 4, 15, 2, 1)]));
  assert.deepEqual(wide.map((e) => [e.x, e.way]), [[1, 0], [5, 0]], 'sideways engines push a little too');
  assert.deepEqual(seeps(ship([box(0, 0, 6, 20)], [B('reactor', 2, 8, 2, 2)])), []);
  for (const d of [...all, ringShip(), fork(), spiked()]) { const p = planHull(d), back = onPaper(p).exhausts.filter((e) => !e.way); if (d.blocks.some((b) => b.symbol === 'engine')) assert.ok(back.length, d.name); }
});

test('any valid design gets a visible hull of about its own size', () => {
  const messy: Point[] = Array.from({ length: 80 }, (_, i) => { const t = (i / 80) * 6.283, r = 7 + ((i * 37) % 11) / 9; return [8 + Math.sin(t) * r * 0.8, 9 - Math.cos(t) * r]; });
  const many = Array.from({ length: 484 }, (_, i) => B((['armour', 'reactor', 'tank', 'engine', 'energyShield', 'reloader', 'cannon'] as const)[Math.floor(i / 70)], (i % 22) * 2, Math.floor(i / 22) * 2, 2, 2));
  const cases: Record<string, [ShipDesign, number, number]> = {
    'one block': [ship([box(0, 0, 1, 1)], [B('reactor', 0, 0, 1, 1)]), 0.6, 1.1],
    'one square wide': [ship([box(0, 0, 1, 14)], [B('cannon', 0, 0, 1, 2), B('engine', 0, 13, 1, 1)]), 11, 15],
    'thin cross': [ship([[[0, 6], [7, 6], [7, 0], [8, 0], [8, 6], [15, 6], [15, 7], [8, 7], [8, 14], [7, 14], [7, 7], [0, 7]]], [B('reactor', 7, 6, 1, 1)]), 23, 29],
    'two hulls': [ship([box(0, 0, 4, 12), box(8, 0, 4, 12)], [B('reactor', 1, 3, 2, 2), B('engine', 9, 10, 2, 2)]), 90, 98],
    'crossing lines': [ship([[[0, 0], [10, 10], [10, 0], [0, 10]]], [B('tank', 0, 4, 2, 2)]), 42, 51],
    messy: [ship([messy], [B('reactor', 6, 6, 3, 3), B('engine', 5, 13, 2, 2)]), 120, 165],
    largest: [ship([box(0, 0, 44, 44)], many), 1900, 1940],
    'blocks outside the outline': [ship([box(0, 0, 6, 6)], [B('reactor', -20, -20, 2, 2), B('tank', 2, 2, 2, 2)]), 34, 37],
  };
  for (const [name, [d, least, most]] of Object.entries(cases)) {
    const plan = planHull(d), n = covered(paintHull(plan, PLAIN, 8)) / plan.by ** 2;
    assert.ok(n >= least && n <= most + 3, `${name}: ${n.toFixed(1)} squares`);
  }
});

test('the type of a ship follows from its fields', () => {
  const fields = (weapon: number, engine: number, armour: number, energy: number) => ship([box(0, 0, 10, 40)], [[weapon, 'cannon'], [engine, 'engine'], [armour, 'armour'], [energy, 'reactor']].flatMap(([n, symbol], c) => Array.from({ length: n as number }, (_, i) => (symbol === 'cannon' ? B('cannon', c * 2, i * 2, 1, 2) : B(symbol as Block['symbol'], c * 2, i, 1, 1)))));
  assert.equal(kindOf(fields(6, 2, 1, 6)), 'gunship'); assert.equal(kindOf(fields(2, 3, 8, 8)), 'tank'); assert.equal(kindOf(fields(2, 12, 1, 8)), 'fast');
  assert.ok(new Set(all.map(kindOf)).size >= 3, 'the ships of the game are not all of one type');
});
test('every level of every modifier changes the hull, and the ship keeps its size', () => {
  const plan = planHull(ready('raider')), of = (mods: Look['mods']) => paintHull(plan, { ...PLAIN, mods }, 6), plain = of([]), size = covered(plain);
  for (const id of MOD_IDS) {
    let before = plain;
    for (const level of [1, 2, 3]) {
      const now = of([{ id, level }]); let changed = 0;
      for (let i = 0; i < now.data.length; i += 4) if (Math.abs(now.data[i] - before.data[i]) + Math.abs(now.data[i + 1] - before.data[i + 1]) + Math.abs(now.data[i + 2] - before.data[i + 2]) > 60) changed++;
      assert.ok(changed / (size * 36) > 0.02, `${id} ${level} looks the same as before`);
      // Limbs reach out of the drawn line, and a frame can be seen through.
      assert.ok(covered(now) > size * 0.6 && covered(now) < size * 1.7, `${id} ${level}: ${covered(now)} of ${size}`);
      before = now;
    }
  }
});
test('each side has its lamps, whatever else a hull looks like', () => {
  const plan = planHull(ready('raider')), lit = (p: HullPixels, [r, , b]: readonly number[]) => { let n = 0; for (let i = 0; i < p.data.length; i += 4) if (r > b ? p.data[i] > 170 && p.data[i + 2] < 90 && p.data[i + 1] < 110 : p.data[i + 2] > 190 && p.data[i] < 140) n++; return n; };
  for (const mods of [[], ...MOD_IDS.map((id) => [{ id, level: 3 }])]) for (const side of [0, 1] as const) {
    const p = paintHull(plan, { ...PLAIN, lamp: LAMPS[side], mods }, 8), other = side ? 0 : 1;
    assert.ok(lit(p, LAMPS[side]) > 5, `lamps of side ${side} with ${mods[0]?.id}`); assert.ok(lit(p, LAMPS[other]) < lit(p, LAMPS[side]) * 0.35, `the other colour with ${mods[0]?.id} on side ${side}`);
  }
});

const bareOf = (d: ShipDesign) => { const g = gridFor(boundsOf(d), 10); return bareSides(d, g, fillOutlines(g, d.hull), 1); };
test('a side is bare only where the line runs along the component', () => {
  const tank = [B('tank', 2, 2, 2, 2)];
  assert.equal(bareOf(ship([box(0, 0, 6, 6)], tank)).length, 0, 'hull all around');
  assert.equal(bareOf(ship([box(2, 2, 2, 2)], tank)).length, 8, 'no hull at all');
  assert.deepEqual(bareOf(ship([box(0, 0, 4.1, 6)], tank)).map((s) => [...s.out, s.block.symbol]), [[1, 0, 'tank'], [1, 0, 'tank']], 'a line drawn by hand is never exact');
  assert.equal(bareOf(ship([[[2, 0], [6, 4], [2, 8], [-2, 4]]], [B('tank', 1, 2, 2, 2)])).length, 0, 'a slanted line that only cuts past a corner');
  assert.equal(bareOf(ship([box(0, 0, 4, 2)], [B('tank', 0, 0, 2, 2), B('armour', 2, 0, 2, 2)])).length, 12, 'not between two components');
});
const outliersOf = (d: ShipDesign) => { const g = gridFor(boundsOf(d), 10), mask = fillOutlines(g, d.hull); return splitShip(d, bareSides(d, g, mask, 1), g, mask, 1).outliers; };
const block = (x: number, y: number, w: number, h: number) => Array.from({ length: w * h }, (_, i) => B('armour', x + (i % w), y + Math.floor(i / w), 1, 1));
/** A body of 7 by 5 with something one square wide in front of it. */
const spur = (what: Block[]): ShipDesign => ship([[[0, 4], [3, 4], [3, 0], [4, 0], [4, 4], [7, 4], [7, 9], [0, 9]]], [...what, ...block(0, 4, 7, 5)]);
const edgeAt = (p: HullPlan, x: number, y: number, edge = p.hull.edge) => edge[Math.floor((y * p.by - p.hull.y) * p.hull.scale) * p.hull.W + Math.floor((x * p.by - p.hull.x) * p.hull.scale)];
test('what sticks out without hull around it is an outlier, drawn hull and the body are not', () => {
  const gun = B('cannon', 3, 0, 1, 4);
  assert.deepEqual(outliersOf(spur([gun])), [gun]); assert.equal(outliersOf(spur([0, 1, 2, 3].map((y) => B('tank', 3, y, 1, 1)))).length, 4, 'a whole row of them');
  assert.deepEqual(outliersOf(ship([[[-1, 4], [2, 3], [2, -1], [5, -1], [5, 3], [8, 4], [8, 10], [-1, 10]]], [gun, ...block(0, 4, 7, 5)])), [], 'hull drawn around it');
  assert.deepEqual(outliersOf(ship([box(0, 0, 6, 6)], block(0, 0, 6, 6))), [], 'a plain box');
  assert.deepEqual(outliersOf(ship([box(0, 0, 1, 9)], block(0, 0, 1, 9))), [], 'a ship that is thin all over keeps its body');
  // Two bodies held together by one row: that row is no outlier.
  assert.deepEqual(outliersOf(ship([[[0, 0], [4, 0], [4, 2], [8, 2], [8, 0], [12, 0], [12, 5], [8, 5], [8, 3], [4, 3], [4, 5], [0, 5]]], [...block(0, 0, 4, 5), ...block(4, 2, 4, 1), ...block(8, 0, 4, 5)])), []);
});
test('both sides of an even ship have the same outliers, and most of a ship stays body', () => {
  for (const { blocks, name } of all) {
    const cells = new Set(blocks.flatMap((b) => cellsOf(b)).map(String)), d = ship(boxHull(blocks), [...blocks]), out = outliersOf(d), xs = blocks.flatMap((b) => [b.x, b.x + b.w]), sum = Math.min(...xs) + Math.max(...xs);
    assert.ok(out.reduce((n, b) => n + cellsOf(b).length, 0) <= cells.size / 2, name);
    const even = blocks.every((b) => blocks.some((o) => o.x === sum - b.x - b.w && o.y === b.y && o.w === b.w && o.h === b.h && o.symbol === b.symbol));
    if (even) for (const b of out) assert.ok(out.some((o) => o.x === sum - b.x - b.w && o.y === b.y), `${name}: ${b.symbol} at ${b.x},${b.y}`);
  }
});
test('hull never flows into an outlier: it stands apart on a strut, and every weapon looks different', () => {
  const p = planHull(spur([B('cannon', 3, 0, 1, 3), B('empty', 3, 3, 1, 1)]));
  assert.ok(edgeAt(p, 3.5, 1.5) < 0 && edgeAt(p, 3.5, 1.5, p.outer) > 0, 'the gun belongs to the ship, not to the hull');
  assert.ok(edgeAt(p, 3.5, 3.4, p.outer) > 0, 'a strut holds it'); assert.ok(edgeAt(p, 0.15, 4.15) < 0, 'corners of the body are cut');
  const guns = (['cannon', 'laser', 'rocket', 'missile', 'area', 'shotgun', 'torpedo'] as const).map((s) => paintHull(planHull(spur([B(s, 3, 0, 1, 4)])), PLAIN, 12).data.join());
  assert.equal(new Set(guns).size, 7);
});
test('a weapon at a bare side of the body looks out of the hull where it fires', () => {
  const gun = (side?: 'left' | 'right') => planHull(ship([box(0, 0, 8, 8)], [B('cannon', 0, 3, 1, 1, side), B('cannon', 3, 0, 1, 2), ...block(4, 3, 2, 2)]));
  assert.ok(edgeAt(gun('left'), -0.3, 3.5, gun('left').outer) > 0); assert.ok(edgeAt(gun(), -0.3, 3.5, gun().outer) < 0); assert.ok(edgeAt(gun(), 3.5, -0.3, gun().outer) > 0);
});
/** Ben's scan of 2026-12-29: shields, a gun and engines right at a drawn line. The hull used to get a dome, lose its tail and grow four thorns. */
const LINED = ship([[[0, 1], [1, 0], [4, 0], [5, 1], [5, 5], [4.55, 6], [3, 6], [3, 5], [2, 5], [2, 6], [0.45, 6], [0, 5]]], [B('energyShield', 1, 0, 1, 1), B('energyShield', 3, 0, 1, 1), B('cannon', 2, 0, 1, 2), B('tank', 1, 2, 1, 2), B('tank', 3, 2, 1, 2), B('reactor', 2, 3, 1, 2), B('engine', 1, 4, 1, 2), B('engine', 3, 4, 1, 2)]);
test('a hull follows the drawn line everywhere, also where components touch it', () => {
  for (const d of [LINED, ...all]) {
    const p = planHull(d), g = gridFor(boundsOf(d), 10), mask = fillOutlines(g, d.hull), out = p.mounts.filter((m) => m.foot).map((m) => m.block); let off = 0, size = 0;
    for (let y = 0; y < g.H; y++) for (let x = 0; x < g.W; x++) {
      const u = (x + 0.5) / 10 + g.x, v = (y + 0.5) / 10 + g.y, drawn = !!mask[y * g.W + x]; if (drawn) size++;
      // What is mounted on the hull is no part of it, and notches of side guns are cut off.
      if (out.some((b) => u > b.x - 0.5 && u < b.x + b.w + 0.5 && v > b.y - 0.5 && v < b.y + b.h + 0.5) || d.blocks.some((b) => b.side && v > b.y - 0.3 && v < b.y + b.h + 0.3)) continue;
      if (edgeAt(p, u, v) > 0 !== drawn) off++;
    }
    assert.ok(off < 0.05 * size, `${d.name}: ${off} of ${size} places differ from the drawing`);
  }
});
test('blades of strong engines never cover a gun in the nose', () => {
  const p = planHull(LINED); for (const s of p.guides.spikes()) if (s.y < p.bounds.mid) assert.ok(Math.abs(s.x - p.bounds.mid) > 2.5, String(s.x));
  assert.ok(p.guides.pointed(3).edge[pixel(p, 2.5, -0.3)] < 0);
});
test('stairs become slopes', () => {
  const p = planHull(ship([[[0, 0], [4, 0], [4, 2], [6, 2], [6, 4], [8, 4], [8, 6], [0, 6]]], [...block(0, 0, 4, 2), ...block(0, 2, 6, 2), ...block(0, 4, 8, 2)]));
  assert.ok(edgeAt(p, 5.9, 2.12) < 0, 'the corner is gone'); assert.ok(edgeAt(p, 6.15, 3.85) > 0, 'the step is filled');
});
test('no crumbs float beside a rough ship', () => {
  for (const { design } of READY_SHIPS) for (const mods of [[], [{ id: 'regen' as const, level: 2 }]]) {
    const p = paintHull(planHull(design), { ...PLAIN, mods }, 8), { size } = areas(Uint8Array.from({ length: p.W * p.H }, (_, i) => (p.data[i * 4 + 3] > 0 ? 1 : 0)), p.W, p.H);
    assert.ok(size.slice(1).every((n) => n > 40), `${design.name}: ${size.slice(1)}`);
  }
});
test('nozzles sit on the hull', () => {
  for (const d of all) { const p = planHull(d); for (const e of p.exhausts) if (!e.way) assert.ok(p.outer[Math.round((e.y - 0.15 - p.hull.y) * p.hull.scale) * p.hull.W + Math.round((e.x - p.hull.x) * p.hull.scale)] > -0.1, `${d.name}: one floats behind it`); }
});

const pixel = (p: HullPlan, x: number, y: number) => Math.round((y * p.by - p.hull.y) * p.hull.scale) * p.hull.W + Math.round((x * p.by - p.hull.x) * p.hull.scale);
/** A ship like a U: two arms forward, and nothing in the middle. */
const fork = () => ship([[[0, 0], [3, 0], [3, 7], [9, 7], [9, 0], [12, 0], [12, 11], [0, 11]]], [B('cannon', 1, 1, 1, 2), B('cannon', 10, 1, 1, 2), B('engine', 1, 8, 2, 2), B('engine', 9, 8, 2, 2), B('reactor', 5, 8, 2, 2)]);
test('the spine follows the longest way through the hull', () => {
  const p = planHull(fork()), { off, inner } = p.guides.spine();
  assert.ok(p.guides.even); assert.ok(off[pixel(p, 1.5, 4)] < 0.5 * p.by && off[pixel(p, 10.5, 4)] < 0.5 * p.by, 'up both arms'); assert.ok(inner[pixel(p, 6, 9)] > 0.9, 'and through the middle');
  const long = planHull(ship([box(0, 0, 5, 16)], [B('reactor', 1, 6, 3, 3), B('engine', 2, 14, 1, 1)])), t = long.guides.spine();
  for (const y of [4, 8, 12]) assert.ok(t.off[pixel(long, 2.5, y)] < 0.3 * long.by, `from nose to tail, also at ${y}`);
});
test('cables reach every gun and engine without leaving the hull', () => {
  const p = planHull(fork()), { off, end } = p.guides.cables();
  for (const [x, y] of [[1.5, 2], [10.5, 2], [2, 9], [10, 9]]) assert.ok(end[pixel(p, x, y)] < 0.7 * p.by && off[pixel(p, x, y)] < 0.9 * p.by, `${x},${y}`);
  assert.ok(off[pixel(p, 1.5, 5)] < 0.8 * p.by, 'down the arm'); for (let i = 0; i < off.length; i++) if (off[i] < 0.05) assert.ok(p.hull.edge[i] > 0);
});
test('limbs never grow in front of a gun, over an engine or into the ship', () => {
  for (const d of [...all, fork()]) {
    const p = planHull(d);
    for (const l of p.guides.limbs()) {
      for (let k = 1; k < l.long; k += 0.4) assert.ok(edgeAt(p, (l.x + Math.cos(l.angle) * k) / p.by, (l.y + Math.sin(l.angle) * k) / p.by) < 0, `${d.name}: a limb crosses the hull`);
      assert.ok(p.exhausts.every((e) => Math.hypot(e.x - l.x, e.y - l.y) > 1), `${d.name}: a limb stands on an engine`);
    }
  }
});
const round = (r: number, n = 48): Point[] => Array.from({ length: n }, (_, i) => { const t = ((i + 0.5) / n) * 2 * Math.PI; return [9 + r * Math.sin(t), 9 - r * Math.cos(t)]; });
/** A round ship with a hole in it. */
const ringShip = () => { const out = round(9), hole = round(5).reverse(); return ship([[...out, out[0], hole[hole.length - 1], ...hole]], [B('cannon', 8, 1, 2, 2), B('reactor', 2, 8, 2, 2), B('reactor', 14, 8, 2, 2), B('engine', 8, 15, 2, 2)]); };
/** Two thin spikes beside a gun, and swept wings. */
const spiked = () => { const right: Point[] = [[10, 0], [14, 13], [17, 14], [18, 17], [11, 15], [10, 15], [10, 13]]; return ship([[...right, ...right.map(([x, y]): Point => [18 - x, y]).reverse(), [8, 5], [10, 5]]], [B('cannon', 8, 5, 2, 4), B('tank', 6, 7, 2, 4), B('tank', 10, 7, 2, 4), B('reactor', 8, 9, 2, 4), B('engine', 6, 11, 2, 4), B('engine', 10, 11, 2, 4), B('armour', 4, 13, 2, 2), B('armour', 12, 13, 2, 2)]); };
test('cooling plates fit round hulls: none is a splinter, and both sides match', () => {
  for (const d of [ringShip(), fork(), ship([round(6.5)], [B('cannon', 8, 5, 2, 3), B('engine', 8, 12, 2, 2)])]) {
    const p = planHull(d), { all: plates, at } = p.guides.tiles(), size = new Map(plates.map((t) => [t, 0])), { W, H, scale, x, y, edge } = p.hull;
    for (let i = 0; i < W * H; i++) if (edge[i] > 0) { const { tile } = at((i % W) / scale + x, Math.floor(i / W) / scale + y); size.set(tile, size.get(tile)! + 1 / scale ** 2); }
    const n = [...size.values()], mean = n.reduce((s, v) => s + v, 0) / n.length;
    assert.ok(plates.length > 8 && Math.min(...n) > 0.25 * mean, `${plates.length} plates, the smallest ${Math.min(...n).toFixed(2)} of ${mean.toFixed(2)}`);
    for (let u = 0.3; u < 8; u += 0.7) assert.equal(at(p.bounds.mid + u, p.bounds.top + 4).tile, at(p.bounds.mid - u, p.bounds.top + 4).tile);
  }
});
test('strong engines keep drawn spikes and mount blades on them that start small and get longer', () => {
  const p = planHull(spiked()), top = (edge: Float32Array) => Math.floor(edge.findIndex((e) => e > 0) / p.hull.W) / p.hull.scale, tops = [p.hull.edge, ...[1, 2, 3].map((n) => p.guides.pointed(n).edge)].map(top);
  assert.ok(tops[0] - tops[1] > 1.5, 'the spikes are there at all'); assert.ok(tops[1] - tops[2] > 0.3 && tops[2] - tops[3] > tops[1] - tops[2], String(tops));
  assert.ok(edgeAt(p, 9, 2, p.guides.pointed(3).edge) < 0, 'nothing grows across the gap between them');
});
test('a round ship with strong engines gets a nose and tail fins, and no point grows behind an engine', () => {
  const p = planHull(ringShip()), s = p.guides.spikes(), { top, h, mid } = p.bounds;
  assert.ok(s.every((o) => o.added), 'none of them is drawn'); assert.ok(p.guides.pointed(1).past.every((v) => v < 0) && p.guides.pointed(2).past.some((v) => v > 0), 'they come with the second level');
  assert.ok(s.some((o) => o.x === mid && o.y < top + 1) && s.some((o) => o.x > mid && o.y > top + h * 0.45));
  for (const d of all) { const q = planHull(d); for (const o of q.guides.spikes()) assert.ok(!q.exhausts.some((e) => !e.way && o.way[1] > 0.2 && Math.abs(e.x - o.x) < e.width / 2 && Math.abs(e.y - o.y) < 2), d.name); }
});
test('plates come off first where nothing stands under them', () => {
  const p = planHull(ship([[[4, 0], [6, 0], [10, 9], [0, 9]]], [B('reactor', 4, 3, 2, 2), B('tank', 4, 5, 2, 2), B('engine', 4, 7, 2, 2)])), { order, bare } = p.guides.unused();
  const first = [...bare].filter((_, i) => p.area[i] > 0 && order[i] < 0.3), last = [...bare].filter((_, i) => p.area[i] > 0 && order[i] > 0.8), mean = (v: number[]) => v.reduce((n, x) => n + x, 0) / v.length;
  assert.ok(mean(first) > mean(last) + 0.4, `${mean(first)} and ${mean(last)}`);
});
