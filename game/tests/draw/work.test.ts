import assert from 'node:assert/strict';
import test from 'node:test';
import type { Scan } from '../../src/app/screens/draw/types.ts';
import { LIMITS } from '../../src/core/ship/design.ts';
import { add, answer, blocksOf, boxHull, canPointSideways, carryOver, corrected, finish, freeName, isUnread, markAt, openParcel, point, questions, remove, reopenWork, resize, startWork } from '../../src/app/screens/draw/work.ts';

const block = (symbol: string, x: number, y: number, w: number, h: number, sure = 1) => ({ symbol, x, y, w, h, sure, guesses: [symbol] }) as Scan['blocks'][number];
const scan = (blocks: Scan['blocks'], unread: Scan['unread'] = []): Scan => ({ id: 'a', version: '1', columns: 20, rows: 16, blocks, unread, blurry: [], small: false, sureLimit: 0.8 });
const square = (x0: number, y0: number, x1: number, y1: number): [number, number][] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

test('asks about unread blocks first, then unsure ones, from the top down', () => {
  const w = startWork(scan([block('tank', 5, 9, 2, 2, 0.5), block('tank', 5, 3, 2, 2, 0.5), block('engine', 9, 3, 2, 2)], [{ x: 1, y: 12, w: 2, h: 2 }]));
  assert.deepEqual(questions(w).map((m) => m.y), [12, 3, 9]);
  const after = answer(w, questions(w)[0].key, 'reactor')!;
  assert.deepEqual(questions(after).map((m) => m.y), [3, 9]);
  assert.equal(blocksOf(w).length, 3); assert.equal(blocksOf(after).length, 4);
});

test('blocks never end up on top of each other or off the page', () => {
  const w = startWork(scan([block('tank', 0, 0, 2, 2), block('tank', 2, 0, 2, 2)]));
  assert.equal(resize(w, 0, 'end', 3, 2), w);
  assert.equal(resize(w, 0, 'start', -5, -5), w);
  assert.deepEqual(resize(w, 1, 'end', 6.4, 99).marks[1], { ...w.marks[1], w: 4, h: LIMITS.block, side: undefined, moved: true });
  assert.equal(resize(w, 1, 'end', 0, 0).marks[1].w, 1);
  assert.equal(remove(w, 0).marks.length, 1);
});

test('antimatter takes its own shape, also when only a part of it was found', () => {
  const w = startWork(scan([], [{ x: 6, y: 5, w: 1, h: 1 }])), a = answer(w, 0, 'antimatter')!;
  assert.deepEqual([a.marks[0].w, a.marks[0].h], [3, 3]);
  assert.equal(markAt(a, a.marks[0].x + 0.5, a.marks[0].y + 0.5), undefined, 'the corners of a plus are free');
  assert.ok(markAt(a, 6.5, 5.5));
  const full = startWork(scan([block('tank', 0, 0, 20, 5), block('tank', 0, 6, 20, 10), block('tank', 0, 5, 6, 1)], [{ x: 6, y: 5, w: 1, h: 1 }]));
  assert.equal(answer(full, 3, 'antimatter'), null);
});

test('only weapons that can fire sideways keep a notch', () => {
  let w = startWork(scan([{ ...block('cannon', 3, 3, 2, 3), side: 'left' }]));
  assert.ok(canPointSideways(w.marks[0]));
  assert.equal(blocksOf(w)[0].side, 'left');
  assert.equal(blocksOf(point(w, 0, undefined))[0].side, undefined);
  w = answer(w, 0, 'tank')!;
  assert.equal(blocksOf(w)[0].side, undefined);
});

test('a missed block is added where the player tapped, unread until it gets an answer', () => {
  const w = startWork(scan([block('tank', 4, 4, 3, 3)])), found = { x: 3, y: 4, w: 2, h: 3, symbol: 'tank', sure: 0.9, guesses: ['tank'] } as const;
  const a = add(w, { ...found, guesses: ['tank'] }, { x: 3.4, y: 5.2 })!;
  const m = a.work.marks[1];
  assert.deepEqual([m.x, m.y, m.w, m.h, isUnread(m)], [3, 5, 1, 1, true], 'the box overlaps, so one square is used');
  assert.equal(add(w, { ...found, guesses: [] }, { x: 5, y: 5 }), null);
});

test('the finished ship starts at 0, 0 and its picture lies under it', () => {
  const w = startWork(scan([block('reactor', 6, 5, 3, 3), block('engine', 6, 8, 3, 2)])), { design, cut, at } = finish(w, [square(5, 4, 10, 11)], 'Swan');
  assert.deepEqual(design.blocks.map((b) => [b.x, b.y]), [[0, 0], [0, 3]]);
  assert.deepEqual(design.hull, [square(-1, -1, 4, 6)]);
  assert.deepEqual([cut.x - at.x, cut.y - at.y, cut.w], [6, 5, at.w]);
  assert.ok(cut.x + cut.w <= w.columns && cut.y + cut.h <= w.rows && cut.x >= 0);
});

test('without a usable outline the ship gets one along its blocks', () => {
  const w = startWork(scan([block('reactor', 6, 5, 3, 3), block('engine', 6, 8, 3, 2), block('missile', 12, 5, 2, 3)]));
  assert.throws(() => finish(w, [], 'Swan'), 'never silently instead of the drawn outline');
  assert.deepEqual(finish(w, null, 'Swan').design.hull, [square(0, 0, 3, 5), square(6, 0, 8, 3)]);
});

test('outlines along blocks: corners that touch stay apart, holes are left out', () => {
  const b = (x: number, y: number, w = 1, h = 1) => ({ symbol: 'tank' as const, x, y, w, h });
  assert.equal(boxHull([b(0, 0), b(1, 1)]).length, 2);
  assert.deepEqual(boxHull([b(0, 0, 3, 1), b(0, 1), b(2, 1), b(0, 2, 3, 1)]), [square(0, 0, 3, 3)]);
  assert.equal(boxHull([b(0, 0, 2, 1), b(0, 1)])[0].length, 6);
});

test('every correction survives a close-up, also when the page has grown', () => {
  const at = { x: 3, y: 1 };
  let w = startWork(scan([block('tank', 2, 2, 2, 2), block('reactor', 4, 2, 3, 3), block('area', 9, 9, 3, 3), { ...block('cannon', 12, 2, 2, 3), side: 'left' }, block('laser', 8, 2, 1, 2, 0.4)], [{ x: 2, y: 4, w: 2, h: 2 }]));
  assert.ok(!corrected(w));
  for (const change of [answer(w, 5, 'cannon')!, remove(w, 2), resize(w, 1, 'end', 6, 4), point(w, 3, undefined), add(w, { x: 1, y: 9, w: 1, h: 1, symbol: null, sure: 0, guesses: [] }, { x: 1, y: 9 })!.work]) assert.ok(corrected(change));
  w = resize(point(remove(answer(w, 5, 'cannon')!, 2), 3, 'right'), 1, 'end', 6, 4);
  w = add(resize(w, 4, 'end', 9, 5), { x: 1, y: 9, w: 1, h: 2, symbol: null, sure: 0, guesses: [] }, { x: 1.5, y: 9.5 })!.work;
  // The close-up sees everything the way it was read at first, but knows the laser now, and one block more.
  const fresh = startWork(scan([block('tank', 5, 3, 2, 2), block('reactor', 7, 3, 3, 3), block('area', 12, 10, 3, 3), { ...block('cannon', 15, 3, 2, 3), side: 'left' }, block('laser', 11, 3, 1, 3), block('laser', 5, 5, 2, 2), block('engine', 9, 12, 1, 2)]));
  const now = carryOver(w, fresh, at), has = (x: number, y: number) => now.marks.find((m) => m.x === x && m.y === y);
  assert.deepEqual(blocksOf(now).map((b) => `${b.symbol} ${b.x} ${b.y} ${b.w} ${b.h} ${b.side}`).sort(), ['cannon 15 3 2 3 right', 'cannon 5 5 2 2 undefined', 'engine 9 12 1 2 undefined', 'laser 11 3 1 3 undefined', 'reactor 7 3 2 2 undefined', 'tank 5 3 2 2 undefined']);
  assert.equal(has(12, 10), undefined, 'stays removed');
  assert.deepEqual([has(4, 10)?.symbol, has(4, 10)?.h], [null, 2], 'a block that was added waits for its answer');
  assert.deepEqual(questions(now).map((m) => m.symbol), [null]);
  // And once more, with the page as it is now.
  assert.deepEqual(blocksOf(carryOver(now, fresh)), blocksOf(now));
  assert.equal(new Set(now.marks.map((m) => m.key)).size, now.marks.length);
});

test('a close-up may still show something else where a block was removed', () => {
  const w = remove(startWork(scan([block('area', 2, 2, 4, 4)])), 0), fresh = startWork(scan([block('tank', 2, 2, 2, 2), block('tank', 4, 2, 2, 2)]));
  assert.equal(carryOver(w, fresh).marks.length, 2);
});

test('kept work is only opened again when it is whole', () => {
  const w = startWork(scan([block('tank', 2, 2, 2, 2)]));
  assert.deepEqual(reopenWork(JSON.parse(JSON.stringify(w))), w);
  for (const bad of [null, 1, 'x', [], {}, { ...w, marks: 1 }, { ...w, marks: [null] }, { ...w, removed: undefined }, { ...w, removed: [{ x: 1 }] }, { ...w, marks: [{ ...w.marks[0], symbol: 'bomb' }] }, { ...w, marks: [{ ...w.marks[0], x: -1 }] }]) assert.equal(reopenWork(bad), null);
});

test('a ship from the phone is checked like any other', () => {
  const { design, at } = finish(startWork(scan([block('reactor', 6, 5, 3, 3)])), null, 'Swan');
  assert.deepEqual(openParcel({ ship: design, picture: { jpeg: 'AAAA', at } }).picture, { jpeg: 'AAAA', at });
  for (const picture of [null, 1, { jpeg: '<script>', at }, { jpeg: 'AAAA' }, { jpeg: 'AAAA', at: { ...at, w: 0 } }, { jpeg: 'AAAA', at: { ...at, x: 1e9 } }]) assert.deepEqual(openParcel({ ship: design, picture }), { ship: design });
  for (const bad of [null, {}, { ship: {} }, { ship: { ...design, blocks: [] } }, 'x']) assert.throws(() => openParcel(bad));
});

test('names that are still free', () => {
  assert.equal(freeName([]), 'My ship'); assert.equal(freeName(['My ship', 'My ship 2']), 'My ship 3');
});
