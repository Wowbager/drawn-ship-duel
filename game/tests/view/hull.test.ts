import test from 'node:test';
import assert from 'node:assert/strict';
import { ENEMIES, READY_SHIPS } from '../../src/core/content/index.ts';
import { parseDesign, type Block, type Point, type ShipDesign } from '../../src/core/ship/design.ts';
import { exhaustsOf } from '../../src/view/hull/exhausts.ts';
import { FAMILIES, heatOf } from '../../src/view/hull/heat.ts';
import { boundsOf } from '../../src/view/hull/outline.ts';
import { paintHull, type HullPixels } from '../../src/view/hull/paint.ts';
import { planHull, type HullPlan } from '../../src/view/hull/plan.ts';
import { LEAST } from '../../src/view/hull/plates.ts';

const all = [...READY_SHIPS.map((s) => s.design), ...Object.values(ENEMIES)];
const ready = (id: string) => READY_SHIPS.find((s) => s.id === id)!.design;
const B = (symbol: Block['symbol'], x: number, y: number, w: number, h: number, side?: 'left' | 'right'): Block => ({ symbol, x, y, w, h, ...(side && { side }) });
const ship = (hull: Point[][], blocks: Block[]): ShipDesign => parseDesign({ version: 1, name: 'Test', hull, blocks });
const box = (x: number, y: number, w: number, h: number): Point[] => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
const familyIn = (p: HullPlan) => new Set(p.zone.filter((_, i) => p.area[i] > 0).map((k) => FAMILIES[k]));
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
  const p = paintHull(planHull(ready('charger')), 'blue', 8), mid = boundsOf(ready('charger')).mid;
  let compared = 0, off = 0;
  for (let y = p.y + 4; y < p.y + p.H / p.scale - 4; y += 0.5) for (let dx = 0.5; dx < 8; dx += 0.5) if (alphaAt(p, mid + dx, y) !== undefined) { compared++; if (Math.abs(alphaAt(p, mid + dx, y) - alphaAt(p, mid - dx, y)) > 60) off++; }
  assert.ok(compared > 200 && off / compared < 0.02, `${off} of ${compared} places differ`);
});
test('the same design always gives the same picture, and metals only change its colour', () => {
  const d = ready('raider'), a = paintHull(planHull(d), 'blue', 8), b = paintHull(planHull(structuredClone(d)), 'blue', 8), red = paintHull(planHull(d), 'rust', 8);
  assert.deepEqual(a.data, b.data);
  assert.notDeepEqual(a.data, red.data);
  for (let i = 3; i < a.data.length; i += 4) assert.equal(a.data[i], red.data[i]);
});
test('notches of side weapons are cut off, real hull beside them is not', () => {
  const guns = [B('cannon', 0, 4, 2, 3, 'left'), B('reactor', 3, 4, 2, 2)];
  const p = paintHull(planHull(ship([[[0, 0], [8, 0], [8, 10], [0, 10], [0, 5.8], [-0.4, 5.8], [-0.4, 5.2], [0, 5.2]]], guns)), 'blue', 10);
  assert.equal(alphaAt(p, -0.25, 5.5), 0);
  assert.equal(alphaAt(p, 0.3, 5.5), 255);
  assert.equal(alphaAt(paintHull(planHull(ship([box(-1.4, 0, 9, 10)], guns)), 'blue', 10), -0.7, 5.5), 255);
});
test('flames come out where the hull ends, and buried engines show none', () => {
  const d = ship([box(0, 0, 6, 20)], [B('engine', 2, 18, 2, 2), B('engine', 2, 8, 2, 2), B('engine', 0, 15, 2, 1)]), e = exhaustsOf(d, 3);
  assert.deepEqual(e.map((x) => x.way), [0, -1]);
  assert.ok(Math.abs(e[0].y - 20) < 0.2 && Math.abs(e[1].x) < 0.2);
});

test('any valid design gets a visible hull of about its own size', () => {
  const messy: Point[] = Array.from({ length: 80 }, (_, i) => { const t = (i / 80) * 6.283, r = 7 + ((i * 37) % 11) / 9; return [8 + Math.sin(t) * r * 0.8, 9 - Math.cos(t) * r]; });
  const many = Array.from({ length: 484 }, (_, i) => B((['armour', 'reactor', 'tank', 'engine', 'energyShield', 'reloader', 'cannon'] as const)[Math.floor(i / 70)], (i % 22) * 2, Math.floor(i / 22) * 2, 2, 2));
  const cases: Record<string, [ShipDesign, number, number]> = {
    'one block': [ship([box(0, 0, 1, 1)], [B('reactor', 0, 0, 1, 1)]), 0.6, 1.1],
    'one square wide': [ship([box(0, 0, 1, 14)], [B('cannon', 0, 0, 1, 2), B('engine', 0, 13, 1, 1)]), 12, 15],
    'thin cross': [ship([[[0, 6], [7, 6], [7, 0], [8, 0], [8, 6], [15, 6], [15, 7], [8, 7], [8, 14], [7, 14], [7, 7], [0, 7]]], [B('reactor', 7, 6, 1, 1)]), 23, 29],
    'two hulls': [ship([box(0, 0, 4, 12), box(8, 0, 4, 12)], [B('reactor', 1, 3, 2, 2), B('engine', 9, 10, 2, 2)]), 90, 98],
    'crossing lines': [ship([[[0, 0], [10, 10], [10, 0], [0, 10]]], [B('tank', 0, 4, 2, 2)]), 42, 51],
    messy: [ship([messy], [B('reactor', 6, 6, 3, 3), B('engine', 5, 13, 2, 2)]), 120, 165],
    largest: [ship([box(0, 0, 44, 44)], many), 1900, 1940],
    'blocks outside the outline': [ship([box(0, 0, 6, 6)], [B('reactor', -20, -20, 2, 2), B('tank', 2, 2, 2, 2)]), 34, 37],
  };
  for (const [name, [d, least, most]] of Object.entries(cases)) {
    const n = covered(paintHull(planHull(d), 'violet', 8));
    assert.ok(n >= least && n <= most + 3, `${name}: ${n.toFixed(1)} squares`);
  }
});
