import assert from 'node:assert/strict';
import test from 'node:test';
import type { Scan } from '../../src/app/screens/draw/types.ts';
import { LIMITS } from '../../src/core/ship/design.ts';
import { add, addClear, answer, arrowAt, arrowOf, askSize, blocksOf, boxBetween, boxHull, canPoint, carryOver, copyAcross, corrected, cutsOf, dismiss, emptyBlanks, finish, freed, freeName, gridLines, halves, isUnread, joins, LOWER_RIGHT, lopsided, merge, move, openParcel, otherWays, point, put, questions, readAgain, remove, reopenWork, resize, riddles, solve, startWork, straightened, swap, toRead, turnOn, UPPER_LEFT, wrongSize, type Work } from '../../src/app/screens/draw/work.ts';

const block = (symbol: string, x: number, y: number, w: number, h: number, sure = 1) => ({ symbol, x, y, w, h, sure, guesses: [symbol] }) as Scan['blocks'][number];
const scan = (blocks: Scan['blocks'], unread: Scan['unread'] = []): Scan => ({ id: 'a', version: '1', columns: 20, rows: 16, blocks, unread, blurry: [], small: false, sureLimit: 0.8 });
const square = (x0: number, y0: number, x1: number, y1: number): [number, number][] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

test('asks about unread blocks first, then unsure ones, from the top down', () => {
  const w = startWork(scan([block('tank', 5, 9, 2, 2, 0.5), block('tank', 5, 3, 2, 2, 0.5), block('engine', 9, 3, 2, 2)], [{ x: 1, y: 12, w: 2, h: 2 }]));
  assert.deepEqual(questions(w).map((m) => m.y), [12, 3, 9]);
  const after = answer(w, questions(w)[0].key, 'reactor');
  assert.deepEqual(questions(after).map((m) => m.y), [3, 9]);
  assert.equal(blocksOf(w).length, 3); assert.equal(blocksOf(after).length, 4);
});

test('whether a square is one or 2 by 2 printed ones is asked until it is answered', () => {
  const w = startWork({ ...scan([block('tank', 3, 5, 2, 2)]), scale: 2, maybe: true });
  assert.equal(reopenWork(JSON.parse(JSON.stringify(w)))?.maybe, true);
  assert.equal(carryOver(w, startWork({ ...scan([block('tank', 3, 5, 2, 2)]), scale: 2 })).maybe, true, 'a close-up is no answer');
  assert.equal(askSize(w, false).maybe, false);
  assert.equal(reopenWork({ ...w, scale: 3 }), null);
});
test('the grid that is shown runs along the boxes', () => {
  const two = startWork({ ...scan([block('tank', 3, 5, 2, 2)]), scale: 2 }), one = startWork(scan([block('tank', 3, 5, 2, 2)]));
  assert.deepEqual(gridLines(two, 2, 2.5, 5.5, 'x'), [3, 4, 5]); assert.deepEqual(gridLines(two, 1, 2.5, 4, 'x'), [2.5, 3, 3.5, 4]);
  assert.deepEqual(gridLines(one, 1, 4.5, 7.5, 'y'), [5, 6, 7]); assert.deepEqual(gridLines(one, 2, 2, 7.5, 'y'), [3, 5, 7]);
});

test('a box that is pulled is right: what lies there makes room, and nothing leaves the page', () => {
  const w = startWork(scan([block('tank', 0, 0, 2, 2), block('tank', 2, 0, 2, 2)]));
  assert.deepEqual(resize(w, 0, LOWER_RIGHT, 3, 2).marks.map((m) => [m.x, m.w]), [[0, 3], [3, 1]], 'the neighbour is smaller now');
  assert.deepEqual(resize(w, 0, LOWER_RIGHT, 4, 2).marks.map((m) => m.key), [0], 'nothing was left of it');
  assert.equal(resize(w, 0, UPPER_LEFT, -5, -5), w);
  assert.deepEqual(resize(w, 1, LOWER_RIGHT, 6.4, 99).marks[1], { ...w.marks[1], w: 4, h: LIMITS.block, moved: true });
  assert.equal(resize(w, 1, LOWER_RIGHT, 0, 0).marks[1].w, 1);
  assert.equal(remove(w, 0).marks.length, 1);
});

test('only weapons that can fire sideways keep a notch', () => {
  let w = startWork(scan([{ ...block('cannon', 3, 3, 2, 3), side: 'left' }]));
  assert.ok(canPoint(w.marks[0]));
  assert.equal(blocksOf(w)[0].side, 'left');
  assert.equal(blocksOf(point(w, 0, 'forward'))[0].side, undefined);
  w = answer(w, 0, 'tank');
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
  for (const change of [answer(w, 5, 'cannon'), remove(w, 2), resize(w, 1, LOWER_RIGHT, 6, 4), point(w, 3, 'forward'), add(w, { x: 1, y: 9, w: 1, h: 1, symbol: null, sure: 0, guesses: [] }, { x: 1, y: 9 })!.work]) assert.ok(corrected(change));
  w = resize(point(remove(answer(w, 5, 'cannon'), 2), 3, 'right'), 1, LOWER_RIGHT, 6, 4);
  w = add(resize(w, 4, LOWER_RIGHT, 9, 5), { x: 1, y: 9, w: 1, h: 2, symbol: null, sure: 0, guesses: [] }, { x: 1.5, y: 9.5 })!.work;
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

test('a box with nothing in it is asked about, and is plain hull once it is called empty', () => {
  const w = startWork({ ...scan([block('tank', 2, 2, 2, 2, 0.5)], [{ x: 6, y: 6, w: 2, h: 2 }]), blank: [{ x: 4, y: 2, w: 2, h: 2 }, { x: 9, y: 2, w: 1, h: 1 }] });
  assert.deepEqual(questions(w).map((m) => [m.x, !!m.blank]), [[6, false], [4, true], [9, true], [2, false]]);
  assert.equal(blocksOf(w).length, 1, 'nothing is decided without the player');
  const all = emptyBlanks(w);
  assert.deepEqual(blocksOf(all).map((b) => b.symbol), ['tank']);
  assert.deepEqual(questions(all).map((m) => m.x), [6, 2], 'unread ones with something in them still need an answer');
  assert.ok(corrected(all), 'and turning the page warns that this gets lost');
  assert.deepEqual(reopenWork(JSON.parse(JSON.stringify(all))), all);
});

test('any box can be called empty, and is no field then', () => {
  const w = answer(startWork(scan([block('reactor', 6, 5, 2, 2), { ...block('cannon', 3, 3, 2, 3), side: 'left' }], [{ x: 8, y: 5, w: 2, h: 2 }])), 2, 'empty'), both = answer(w, 1, 'empty');
  assert.deepEqual(blocksOf(both).map((b) => b.symbol), ['reactor']); assert.deepEqual(questions(both), []);
  const hull: [number, number][][] = [[[2, 2], [11, 2], [11, 8], [2, 8]]], { design } = finish(both, hull, 'Swan');
  assert.deepEqual(design.blocks.map((b) => b.symbol), ['reactor']);
  assert.deepEqual(design.hull, [[[-4, -3], [5, -3], [5, 3], [-4, 3]]], 'the hull still covers the place');
});

test('a box that was called empty stays away after a close-up', () => {
  const blank = { ...scan([block('tank', 2, 2, 2, 2)]), blank: [{ x: 4, y: 2, w: 2, h: 2 }] };
  assert.deepEqual(blocksOf(carryOver(emptyBlanks(startWork(blank)), startWork(blank))).map((b) => b.symbol), ['tank']);
});

test('empty fields in a drawing kept from before become plain hull', () => {
  const old = startWork(scan([block('tank', 2, 2, 2, 2), block('tank', 4, 2, 2, 2)]));
  old.marks[1].symbol = 'empty';
  assert.deepEqual(reopenWork(old)!.marks.map((m) => m.symbol), ['tank']);
});

test('points at the one place where left and right differ, and can copy it across', () => {
  const pairs = [block('tank', 2, 2, 2, 2), block('tank', 8, 2, 2, 2), block('engine', 2, 4, 2, 2), block('engine', 8, 4, 2, 2), block('reactor', 4, 2, 4, 4)];
  assert.deepEqual(lopsided(startWork(scan(pairs))), []);
  const wrong = startWork(scan([...pairs, block('cannon', 3, 1, 1, 1), block('laser', 8, 1, 1, 1)])), odd = lopsided(wrong);
  assert.deepEqual(odd.map((o) => o.key), [5]);
  for (const [key, symbol] of [[5, 'cannon'], [6, 'laser']] as const) { const w = copyAcross(wrong, key)!; assert.deepEqual(lopsided(w), []); assert.deepEqual(w.marks.filter((m) => m.y === 1).map((m) => m.symbol), [symbol, symbol]); }
  const missing = copyAcross(startWork(scan([...pairs, block('cannon', 3, 1, 1, 1)])), 5)!;
  assert.equal(missing.marks.length, 7); assert.ok(corrected(missing));
  assert.equal(copyAcross(wrong, 0), null);
  assert.deepEqual(lopsided(startWork(scan([block('tank', 0, 0, 2, 2), block('engine', 3, 1, 1, 2), block('laser', 5, 4, 1, 1), block('cannon', 1, 6, 3, 1)]))), [], 'a ship without a middle is left alone');
});

test('the arrow of a weapon goes round, also while nobody knows yet what is in the box', () => {
  let w = startWork(scan([block('cannon', 3, 3, 2, 3), { ...block('laser', 8, 3, 1, 3, 0.3) }, block('tank', 12, 3, 2, 2)])); const seen: string[] = [];
  for (let i = 0; i < 5; i++) { w = turnOn(w, 1); const m = w.marks[1]; seen.push(`${m.side ?? ''}${m.slant ? '/' : ''}`); }
  assert.deepEqual(seen, ['right/', 'right', 'left', 'left/', '']);
  assert.equal(turnOn(w, 2), w); assert.equal(arrowOf(w.marks[2]), null); assert.deepEqual(arrowOf(w.marks[0]), { x: 4, y: 3, turn: 0 });
  assert.equal(arrowAt(w, 4, 2.8), w.marks[0]); assert.equal(arrowAt(w, 4, 2.4), undefined); assert.equal(arrowAt(w, 13, 1.9), undefined);
  const side = point(w, 0, 'half-left'); assert.deepEqual(arrowOf(side.marks[0]), { x: 3, y: 3, turn: -45 }); assert.deepEqual(blocksOf(side)[0], { symbol: 'cannon', x: 3, y: 3, w: 2, h: 3, side: 'left', slant: true });
});
test('one box is cut in two along any line inside it, and two become one again', () => {
  const w = startWork(scan([block('tank', 4, 4, 2, 3), block('engine', 9, 4, 1, 1)])), m = w.marks[0], cuts = cutsOf(m);
  assert.equal(cuts.length, 3); assert.deepEqual(cuts.map((c) => halves(m, c).map((b) => b.w * b.h)), [[3, 3], [2, 4], [4, 2]]);
  const [a, b] = halves(m, cuts[1]), two = swap(w, [m.key], [{ ...a, symbol: 'reactor', sure: 0.9, guesses: ['reactor'] }, { ...b, symbol: 'tank', sure: 0.4, guesses: ['tank'] }]);
  assert.deepEqual(two.work.marks.map((x) => x.symbol), ['engine', 'reactor', 'tank']); assert.deepEqual(questions(two.work).map((x) => x.key), [two.keys[1]], 'only the unclear half is asked about');
  assert.ok(corrected(two.work));
  const back = joins(two.work, two.keys[0]); assert.deepEqual(back.map((j) => [j.with.key, j.box]), [[two.keys[1], { x: 4, y: 4, w: 2, h: 3 }]]);
});
test('a place that may be one box or two is asked about until the player decides', () => {
  const now = block('tank', 4, 4, 2, 1), or = [block('engine', 4, 4, 1, 1, 0.9), block('engine', 5, 4, 1, 1, 0.9)], w = startWork({ ...scan([now, block('tank', 9, 9, 1, 1)]), doubts: [{ now: [{ x: 4, y: 4, w: 2, h: 1 }], or }] }), [r] = riddles(w);
  assert.equal(riddles(w).length, 1); assert.equal(blocksOf(w).length, 2, 'the likelier one stands meanwhile');
  const two = solve(w, r, 'or'); assert.equal(riddles(two).length, 0); assert.deepEqual(blocksOf(two).map((b) => b.symbol), ['tank', 'engine', 'engine']);
  const one = solve(w, r, 'now'); assert.equal(riddles(one).length, 0); assert.deepEqual(blocksOf(one), blocksOf(w));
  assert.equal(riddles(answer(w, w.marks[0].key, 'reactor')).length, 0, 'an answer settles it, too');
  assert.equal(riddles(reopenWork(JSON.parse(JSON.stringify(w)))!).length, 1); assert.equal(reopenWork({ ...w, doubts: [{ now: 3 }] }), null);
});
test('a symbol in a box that is too small for it is pointed out', () => {
  const w = startWork(scan([block('area', 1, 1, 1, 1), block('area', 4, 1, 2, 2)])); assert.equal(wrongSize(w.marks[0]), 'needs 2 by 2'); assert.equal(wrongSize(w.marks[1]), null);
});
test('a box drawn with the finger snaps to whole squares and replaces everything it touches', () => {
  const page = { columns: 20, rows: 20 } as Work, at = (x: number, y: number) => ({ x, y });
  // From corner to corner, a little inside or outside, in any direction.
  for (const e of [-0.25, 0, 0.25]) assert.deepEqual(boxBetween(page, at(4 + e, 6 + e), at(6 - e, 9 - e)), { x: 4, y: 6, w: 2, h: 3 });
  assert.deepEqual(boxBetween(page, at(6, 9), at(4, 6)), { x: 4, y: 6, w: 2, h: 3 });
  // From the middle of one square to the middle of another, a tap, and off the page.
  assert.deepEqual(boxBetween(page, at(4.5, 6.5), at(5.5, 8.5)), { x: 4, y: 6, w: 2, h: 3 });
  assert.deepEqual(boxBetween(page, at(4.9, 6.1), at(4.9, 6.1)), { x: 4, y: 6, w: 1, h: 1 });
  assert.deepEqual(boxBetween(page, at(18, 18), at(25, 25)), { x: 18, y: 18, w: 2, h: 2 });
  const mark = (key: number, x: number, y: number, w: number, h: number) => ({ key, x, y, w, h, symbol: 'tank' as const, sure: 1, guesses: [] });
  const work = { ...page, marks: [mark(0, 1, 1, 1, 4), mark(1, 2, 1, 1, 1), mark(2, 5, 5, 1, 1)], doubts: [{ now: [{ x: 1, y: 1, w: 1, h: 4 }], or: [{ ...mark(9, 1, 1, 1, 2) }] }], removed: [], next: 3 } as unknown as Work;
  assert.deepEqual(put(work, { x: 1, y: 3, w: 1, h: 2 }).work.marks.map((m) => [m.key, m.y, m.h]), [[0, 1, 2], [1, 1, 1], [2, 5, 1], [3, 3, 2]]); assert.deepEqual(put(work, { x: 1, y: 1, w: 2, h: 4 }).work.marks.map((m) => m.key), [2, 3]);
  assert.equal(riddles(work).length, 1); assert.equal(riddles(dismiss(work, riddles(work)[0])).length, 0);
});

test('a box drawn between the squares shows where it was, and can go to the other side', () => {
  const gun = { ...block('cannon', 3, 3, 1, 2), drawn: { x: 3.5, y: 3, w: 1, h: 2 } }, w = startWork(scan([gun, block('tank', 3, 5, 2, 1)]));
  assert.deepEqual(straightened(w).map((m) => m.key), [0]);
  const [way, ...more] = otherWays(w, 0); assert.equal(more.length, 0); assert.equal(way.to, 'right');
  const right = way.work.marks[0]; assert.deepEqual([right.x, right.drawn!.x], [4, 3.5]); assert.equal(otherWays(way.work, 0)[0].to, 'left');
  assert.deepEqual(otherWays(w, 1), []);
  assert.deepEqual(otherWays(startWork(scan([gun, block('tank', 4, 4, 1, 1)])), 0), [], 'something is in the way');
  assert.deepEqual(blocksOf(w)[0], { symbol: 'cannon', x: 3, y: 3, w: 1, h: 2 }, 'the ship only knows whole squares');
  assert.equal(straightened(resize(w, 0, LOWER_RIGHT, 4, 4)).length, 0, 'the player has said where it is');
  assert.ok(reopenWork(JSON.parse(JSON.stringify(w)))); assert.equal(reopenWork({ ...w, marks: [{ ...w.marks[0], drawn: { x: .3, y: 0, w: 1, h: 1 } }] }), null);
  const kept = carryOver(answer(w, 0, 'laser'), startWork(scan([])), { x: 2, y: 1 }).marks.find((m) => m.symbol === 'laser')!;
  assert.deepEqual([kept.x, kept.y, kept.drawn!.x, kept.drawn!.y], [5, 4, 5.5, 4]);
});

const boxes = (w: Work) => w.marks.map((m) => [m.key, m.x, m.y, m.w, m.h]);
test('one box that was read as two: pulled over the other, dropped on it, or joined, it is one again', () => {
  const w = startWork(scan([block('laser', 4, 4, 2, 3, 0.5), block('tank', 6, 4, 1, 3, 0.5)])), one = [[0, 4, 4, 3, 3]];
  assert.deepEqual(boxes(resize(w, 0, { x: 1, y: 0 }, 7.2, 0)), one);
  assert.deepEqual(boxes(merge(w, 0, 1)), one);
  assert.deepEqual(boxes(move(w, 1, -1, 0)), [[1, 4, 4, 3, 3]]);
  assert.deepEqual(toRead(w, merge(w, 0, 1)).map((m) => m.key), [0], 'and is read again');
  assert.deepEqual(toRead(w, w), []);
  assert.deepEqual(toRead(w, resize(answer(w, 0, 'tank'), 0, { x: 1, y: 0 }, 7, 0)), [], 'the player has said what it is');
});
test('two boxes that were read as one: the free half is looked at when it is made smaller', () => {
  const w = startWork(scan([block('tank', 4, 4, 3, 6)])), less = resize(w, 0, { x: 0, y: 1 }, 0, 7), rest = { x: 4, y: 7, w: 3, h: 3 };
  assert.deepEqual(freed(w, less), [rest]);
  assert.deepEqual(freed(w, move(w, 0, 0, 2)), [], 'a box that was moved leaves nothing behind');
  assert.deepEqual(freed(w, resize(w, 0, LOWER_RIGHT, 6, 7)), [], 'the rest is no box');
  assert.deepEqual(freed(w, put(less, { x: 4, y: 8, w: 1, h: 1 }).work), [], 'the place is taken');
  const seen = { ...rest, symbol: 'tank' as const, sure: 0.9, guesses: [] };
  assert.equal(addClear(less, rest, seen).marks.length, 2);
  assert.equal(addClear(less, rest, { ...seen, sure: 0.5 }), less, 'nothing is added on a guess');
});
test('a box is moved by whole squares, stays on the page, and only joins what it can', () => {
  const w = startWork(scan([block('tank', 0, 4, 2, 2), block('engine', 5, 4, 2, 3)]));
  assert.equal(move(w, 0, 0.4, -0.4), w);
  assert.deepEqual(boxes(move(w, 0, -9, 99))[0], [0, 0, 14, 2, 2]);
  assert.deepEqual(boxes(move(w, 0, 4, 0)), [[0, 4, 4, 2, 2], [1, 6, 4, 1, 3]], 'they make no box together, so the other one gives way');
});
test('an answer that makes no part at the new size is asked about again', () => {
  const w = answer(startWork(scan([block('tank', 4, 4, 2, 3), block('engine', 4, 7, 2, 2)])), 0, 'shotgun'), less = resize(w, 1, { x: 0, y: -1 }, 0, 5);
  assert.equal(wrongSize(w.marks[0]), null); assert.ok(wrongSize(less.marks[0]));
  assert.deepEqual(questions(less).map((m) => m.key), [0]);
});
test('what the server reads late never overrules the player', () => {
  const w = startWork(scan([block('laser', 4, 4, 2, 2, 0.5)])), m = w.marks[0], found = { ...block('tank', 4, 4, 2, 2, 0.9) };
  const now = readAgain(w, 0, m, found).marks[0];
  assert.deepEqual([now.symbol, now.sure, now.guesses], ['tank', 0.9, ['tank', 'laser']]);
  assert.equal(readAgain(answer(w, 0, 'reactor'), 0, m, found).marks[0].symbol, 'reactor');
  assert.equal(readAgain(resize(w, 0, LOWER_RIGHT, 7, 6), 0, m, found).marks[0].symbol, 'laser', 'it has another size by now');
  assert.deepEqual(questions(readAgain(startWork(scan([block('laser', 4, 4, 2, 2)])), 0, m, null)).length, 1, 'without the server the player is asked');
});
