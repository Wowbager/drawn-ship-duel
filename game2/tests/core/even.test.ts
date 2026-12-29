/** Both sides of a hull are made even where the boxes are even, and nowhere else. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { parseDesign, type Block, type Point, type ShipDesign } from '../../src/core/ship/design.ts';
import { evenBands, evenSides } from '../../src/core/ship/even.ts';
import { problems } from '../../src/core/ship/problems.ts';

const B = (symbol: Block['symbol'], x: number, y: number, w: number, h: number): Block => ({ symbol, x, y, w, h }), ship = (hull: Point[][], blocks: Block[]) => parseDesign({ version: 1, name: 'Test', hull, blocks });
const mirrored = (d: ShipDesign, middle: number, rows: (y: number) => boolean = () => true) => { const all = d.hull.flat().filter((p) => rows(p[1])); return all.every(([x, y]) => all.some(([u, v]) => Math.abs(2 * middle - x - u) < 0.006 && Math.abs(v - y) < 0.006)); };
const PAIRS = [B('tank', 0, 0, 2, 2), B('tank', 4, 0, 2, 2), B('reactor', 2, 0, 2, 2), B('engine', 0, 2, 2, 2), B('engine', 4, 2, 2, 2), B('tank', 2, 2, 2, 2)];

test('a trembling hand is evened out', () => {
  const d = ship([[[0, -0.5], [3, -2], [6.5, 0], [6, 4.25], [3, 4], [-0.5, 4]]], PAIRS), e = evenSides(d)!;
  assert.ok(e); assert.ok(mirrored(e, 3)); assert.deepEqual(e.blocks, d.blocks); assert.equal(e.name, d.name);
  assert.equal(evenSides(e), null, 'and then stays as it is');
});
test('a slanted hull stays where it was drawn', () => {
  // The two shoulders are a tenth of a square apart. Neither may move further than to the middle between them.
  const d = ship([[[1.87, -1.62], [4.23, -1.7], [6, 0], [6, 4], [0, 4], [0, 0]]], PAIRS), e = evenSides(d)!;
  assert.ok(e); assert.ok(mirrored(e, 3));
  for (const [x, y] of d.hull[0]) assert.ok(e.hull[0].some(([u, v]) => Math.hypot(x - u, y - v) <= 0.07), `${x}, ${y} moved`);
  for (const p of [[6, 0], [6, 4], [0, 4], [0, 0]]) assert.ok(e.hull[0].some(([x, y]) => x === p[0] && y === p[1]), 'corners on the squares stay on them');
});
test('a wing on one side only is meant like that', () => {
  const d = ship([[[0, 0], [3, -2], [6, 0], [9, 2], [6, 4], [0, 4]]], PAIRS), e = evenSides(d);
  assert.ok(!e || e.hull.flat().some(([x]) => x === 9));
});
test('boxes that differ leave the hull alone', () => {
  assert.equal(evenSides(ship([[[0, 0], [5, -0.5], [5.5, 4], [0, 4]]], [B('tank', 0, 0, 1, 2), B('reactor', 1, 0, 3, 3), B('engine', 0, 3, 2, 1)])), null);
});
test('only the even part of a ship is evened out', () => {
  // The front has a box on the left alone, the engines are a pair.
  const blocks = [B('tank', 0, 0, 1, 3), B('reactor', 1, 0, 3, 3), B('engine', 0, 3, 2, 3), B('engine', 4, 3, 2, 3)], d = ship([[[0, 0], [4, 0], [4, 3], [6.5, 3.25], [6, 6.25], [0, 6], [-0.5, 3]]], blocks), bands = evenBands(blocks), e = evenSides(d)!;
  assert.deepEqual(bands, [{ fold: 6, from: 3, to: Infinity }]);
  assert.ok(e); assert.ok(mirrored(e, 3, (y) => y > 3.3)); assert.ok(e.hull[0].some(([x, y]) => x === 4 && y === 0)); assert.ok(e.hull[0].some(([x, y]) => x === 0 && y === 0));
});
test('the three real drawings come out even, with sound hulls', () => {
  const drawn = JSON.parse(readFileSync(new URL('./drawn-hulls.json', import.meta.url), 'utf8')) as { hull: Point[][]; blocks: Block[] }[];
  const errors = (d: ShipDesign) => problems(d).filter((p) => p.level === 'error').length;
  for (const [i, s] of drawn.entries()) {
    const d = ship(s.hull, s.blocks), e = evenSides(d);
    assert.ok(e, `drawing ${i + 1}`); assert.ok(errors(e) <= errors(d));
    if (i < 2) assert.ok(mirrored(e, [9.5, 10][i] - (Math.min(...s.blocks.map((b) => b.x)) - Math.min(...d.blocks.map((b) => b.x)))), `drawing ${i + 1} is even`);
  }
});
