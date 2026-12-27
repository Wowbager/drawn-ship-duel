import test from 'node:test';
import assert from 'node:assert/strict';
import { isDone, type Result } from '../../src/app/screens/editor/blocks.ts';
import { twinBlock } from '../../src/core/ship/mirror.ts';
import { landing, place, putOn, takeOut, trade } from '../../src/app/screens/editor/place.ts';
import { READY_SHIPS } from '../../src/core/content/index.ts';
import { cellsOf, isEmpty, parseDesign, SYMBOLS, type Block, type ShipDesign } from '../../src/core/ship/design.ts';
import { sizeProblem } from '../../src/core/ship/parts.ts';

const B = (symbol: Block['symbol'], x: number, y: number, w = 1, h = 1, side?: Block['side']): Block => ({ symbol, x, y, w, h, ...(side && { side }) });
const ship = (...blocks: Block[]): ShipDesign => ({ version: 2, name: 'T', hull: [[[0, 0], [10, 0], [10, 12], [0, 12]]], blocks });
const ok = (r: Result) => { if (!isDone(r)) assert.fail(r.why); return r; };
const why = (r: Result) => { assert.ok(!isDone(r), 'should be refused'); return r.why; };
const squares = (d: ShipDesign) => d.blocks.flatMap((b) => cellsOf(b).map(String)).sort();
const count = (d: ShipDesign, s: Block['symbol']) => d.blocks.filter((b) => b.symbol === s).length;

test('a part fills the field it is put on, empty or not, and keeps its place in the list', () => {
  const d = ship(B('empty', 2, 2, 2, 5), B('tank', 5, 5));
  assert.deepEqual(ok(place(d, 0, 'reactor')).design.blocks, [B('reactor', 2, 2, 2, 5), B('tank', 5, 5)]);
  const r = ok(place(d, 1, 'armour')); assert.deepEqual(r.design.blocks[1], B('armour', 5, 5)); assert.equal(r.at, 1);
  assert.equal(ok(place(d, 1, 'tank')).design, d, 'the same part again changes nothing');
});
test('a field that is too small says what the part needs, and nothing changes shape by itself', () => {
  const d = ship(B('empty', 4, 4), B('empty', 4, 5), B('empty', 5, 4), B('empty', 5, 5));
  assert.equal(why(place(d, 0, 'area')), 'Pulsar needs 2 by 2. This field is 1 by 1.');
  assert.match(why(place(d, 0, 'rangeExtender')), /needs 2 by 2/); assert.match(why(place(d, 0, 'antimatter')), /3 by 3/);
  assert.match(why(place(ship(B('empty', 0, 0, 3, 3)), 0, 'reloader')), /at most/);
});
test('both sides change together', () => {
  const d = ship(B('empty', 1, 2, 2, 3), B('empty', 7, 2, 2, 3), B('empty', 4, 6, 2, 2)), guns = ok(place(d, 1, 'shotgun', 10)).design;
  assert.deepEqual(guns.blocks.slice(0, 2), [B('shotgun', 1, 2, 2, 3), B('shotgun', 7, 2, 2, 3)]);
  assert.equal(count(ok(place(d, 1, 'shotgun')).design, 'shotgun'), 1, 'one side only without a fold');
  assert.deepEqual(ok(takeOut(guns, 0, 10)).design.blocks, d.blocks);
  assert.equal(count(ok(place(d, 2, 'area', 10)).design, 'area'), 1, 'a field across the middle is its own other side');
});
test('another weapon keeps the direction, anything else drops it', () => {
  const d = ship({ ...B('cannon', 1, 2, 2, 3, 'left'), slant: true });
  assert.deepEqual(ok(place(d, 0, 'torpedo')).design.blocks[0], { ...B('torpedo', 1, 2, 2, 3, 'left'), slant: true });
  assert.deepEqual(ok(place(d, 0, 'tank')).design.blocks[0], B('tank', 1, 2, 2, 3));
});
test('parts change places and the fields stay as they are', () => {
  const d = ship(B('tank', 1, 1), B('tank', 8, 1), B('armour', 2, 5, 2, 1), B('armour', 6, 5, 2, 1)), r = ok(trade(d, 0, 2, 10)).design;
  assert.deepEqual(r.blocks, [B('armour', 1, 1), B('armour', 8, 1), B('tank', 2, 5, 2, 1), B('tank', 6, 5, 2, 1)]);
  assert.deepEqual(ok(trade(d, 0, 2)).design.blocks.map((b) => b.symbol), ['armour', 'tank', 'tank', 'armour']);
  assert.equal(ok(trade(d, 0, 1, 10)).design, d, 'the two sides are alike');
  assert.match(why(trade(ship(B('area', 1, 1, 2, 2), B('tank', 5, 5)), 0, 1)), /Pulsar needs 2 by 2/);
  assert.match(why(trade(ship(B('tank', 1, 1), B('area', 5, 5, 2, 2)), 0, 1)), /Pulsar needs 2 by 2/, 'also when it is the other part that has no room');
});
test('moving never makes one part into two, or two into one', () => {
  const d = ship(B('tank', 1, 1), B('tank', 8, 1), B('empty', 4, 6, 2, 2), B('empty', 2, 9), B('empty', 7, 9), B('armour', 4, 3, 2, 2));
  for (let i = 0; i < d.blocks.length; i++) for (let j = 0; j < d.blocks.length; j++) if (!isEmpty(d.blocks[i])) { const r = trade(d, i, j, 10); if (isDone(r)) for (const s of ['tank', 'armour'] as const) assert.equal(count(r.design, s), count(d, s), `${i} to ${j}`); }
});
test('a side gun that crosses the ship turns around', () => {
  const r = ok(trade(ship(B('cannon', 1, 1, 2, 3, 'left'), B('empty', 7, 6, 2, 3)), 0, 1)).design; assert.equal(r.blocks[1].side, 'right');
});
test('a shaped part leaves its whole field, or its squares when neighbours stand in the corners', () => {
  const d = ship(B('antimatter', 2, 2, 3, 3), B('tank', 2, 2), B('empty', 6, 6, 3, 3)), out = ok(takeOut(d, 0)).design;
  parseDesign(out); assert.equal(count(out, 'empty'), 6); assert.deepEqual(squares(out), squares(d));
  assert.deepEqual(ok(takeOut(ship(B('antimatter', 2, 2, 3, 3)), 0)).design.blocks, [B('empty', 2, 2, 3, 3)]);
  assert.match(why(place(d, 0, 'tank')), /no room/, 'a plain part would cover the neighbour in the corner');
});
test('on every ready-made ship every part finds its place or a reason, and no field ever changes', () => {
  for (const { design: d } of READY_SHIPS) for (const fold of [null, d.hull.flat().reduce((n, p) => Math.max(n, p[0]), -99) + d.hull.flat().reduce((n, p) => Math.min(n, p[0]), 99)]) for (let i = 0; i < d.blocks.length; i++) for (const symbol of SYMBOLS) {
    const r = place(d, i, symbol, fold === null ? null : Math.round(fold)), { w, h } = d.blocks[i];
    if (!isDone(r)) { assert.ok(sizeProblem({ symbol, w, h }) || /no room/.test(r.why), r.why); continue; }
    parseDesign(r.design); assert.equal(r.design.blocks[r.at!].symbol, symbol); assert.deepEqual(r.design.blocks.map((b) => [b.x, b.y, b.w, b.h]), d.blocks.map((b) => [b.x, b.y, b.w, b.h]));
    if (twinBlock(d, i, fold) !== null && fold !== null && twinBlock(d, i, fold) !== i) assert.notEqual(twinBlock(r.design, r.at!, fold), null, `${symbol} on ${d.name} is even`);
  }
});
test('where a part would land is known before it is dropped', () => {
  const d = ship(B('empty', 1, 2), B('empty', 8, 2), B('tank', 4, 4)), r = putOn(d, { from: 2 }, 0, 10);
  assert.deepEqual(landing(d, r), [B('tank', 1, 2)]); assert.equal(landing(d, putOn(d, { symbol: 'armour' }, 0, 10)).length, 2); assert.deepEqual(landing(d, { why: '' }), []);
});
