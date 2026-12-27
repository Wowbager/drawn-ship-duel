import test from 'node:test';
import assert from 'node:assert/strict';
import { isCovered } from '../../src/core/ship/stats.ts';
import { DIRECTIONS } from '../../src/core/ship/aiming.ts';
import { cellsOf, LIMITS, parseDesign, SYMBOLS, type Block, type Point, type ShipDesign } from '../../src/core/ship/design.ts';
import { partOf } from '../../src/core/ship/parts.ts';
import { problems } from '../../src/core/ship/problems.ts';
import { READY_SHIPS } from '../../src/core/content/index.ts';
import { addAt, addPart, blockAt, drawField, drawnBox, isDone, leastSize, misfit, moveBlock, pullEdge, removeBlock, resizeBlock, setDirection, setSize, stepSize, type Result } from '../../src/app/screens/editor/blocks.ts';
import { findFold, twinBlock, twinPoint } from '../../src/core/ship/mirror.ts';
import { canWrap, crossings, insertPoint, lineAt, movePoint, pointAt, removeOutline, removePoint, wrapBlocks, type HullResult } from '../../src/app/screens/editor/outline.ts';
import { place, takeOut, trade } from '../../src/app/screens/editor/place.ts';
import { Session } from '../../src/app/screens/editor/session.ts';
import { boundsOf, fit, keep, toPaper, toScreen, zoomAt } from '../../src/app/screens/editor/camera.ts';

const B = (symbol: Block['symbol'], x: number, y: number, w = 1, h = 1, side?: Block['side']): Block => ({ symbol, x, y, w, h, ...(side && { side }) });
const ship = (blocks: Block[], hull: Point[][] = [[[0, 0], [10, 0], [10, 12], [0, 12]]]): ShipDesign => ({ version: 2, name: 'T', hull, blocks });
const ok = <T extends Result | HullResult>(r: T) => { if ('why' in r) assert.fail(r.why); return r as Exclude<T, { why: string }>; };
const no = (r: Result | HullResult) => { assert.ok('why' in r, 'should be refused'); return r; };

test('blocks move, but never onto each other', () => {
  const d = ship([B('tank', 0, 0, 2, 2), B('reactor', 3, 0, 2, 2)]);
  assert.equal(ok(moveBlock(d, 0, 1, 0)).design.blocks[0].x, 1);
  const r = no(moveBlock(d, 0, 2, 0)) as { wanted: Block[] };
  assert.equal(r.wanted[0].x, 2);
  assert.equal(d.blocks[0].x, 0);
  no(moveBlock(d, 0, 500, 0));
});
test('only the squares of shaped blocks count', () => {
  const d = ship([B('antimatter', 2, 2, 3, 3), B('tank', 0, 0), B('tank', 9, 9)]);
  assert.ok(isDone(moveBlock(d, 1, 2, 2)), 'the corner of the plus is free');
  no(moveBlock(d, 1, 3, 2));
});
test('a field takes any size on which its part still works', () => {
  const d = ship([B('area', 4, 4, 2, 2), B('tank', 0, 0)]);
  assert.match((no(resizeBlock(d, 0, 1, 1)) as { why: string }).why, /Pulsar needs 2 by 2/);
  assert.deepEqual(ok(resizeBlock(d, 0, 4, 5)).design.blocks[0], B('area', 4, 4, 4, 5));
  assert.deepEqual(ok(resizeBlock(d, 1, 99, 0.2)).at, 1); assert.equal(ok(resizeBlock(ship([B('tank', 0, 0)], [[[0, 0], [40, 0], [40, 9]]]), 0, 99, 1)).design.blocks[0].w, LIMITS.block);
  for (const s of SYMBOLS) { const [w, h] = leastSize(s); assert.equal(misfit({ symbol: s, w, h }), null, s); }
});
test('one step at a time, and across the middle two', () => {
  const d = ship([B('tank', 4, 4, 2, 2)]);
  assert.equal(ok(stepSize(d, 0, 1, 0)).design.blocks[0].w, 3); assert.deepEqual(ok(stepSize(d, 0, 1, 0, 10)).design.blocks[0], B('tank', 3, 4, 4, 2));
  no(stepSize(ship([B('tank', 4, 4)]), 0, -1, 0));
});
test('pulling an edge moves that edge only', () => {
  const d = ship([B('tank', 4, 4, 2, 2)]);
  assert.deepEqual(ok(pullEdge(d, 0, -1, 0, -2, 5)).design.blocks[0], B('tank', 2, 4, 4, 2)); assert.deepEqual(ok(pullEdge(d, 0, 1, 1, 1, 1)).design.blocks[0], B('tank', 4, 4, 3, 3));
  assert.deepEqual(ok(pullEdge(d, 0, 1, 0, 1, 0, 10)).design.blocks[0], B('tank', 3, 4, 4, 2), 'both edges, when it lies across the middle');
});
test('empty fields give way to anything that needs the room', () => {
  const d = ship([B('tank', 4, 4), B('empty', 5, 4, 2, 2), B('armour', 7, 4)]), r = ok(resizeBlock(d, 0, 2, 1));
  assert.deepEqual(r.design.blocks, [B('tank', 4, 4, 2, 1), B('armour', 7, 4)]); assert.equal(r.at, 0);
  assert.equal(ok(resizeBlock(ship([B('empty', 5, 4, 2, 2), B('tank', 4, 4)]), 1, 2, 1)).at, 0, 'the chosen one is found again when one before it went');
});
test('fields are drawn from square to square, on hull only', () => {
  assert.deepEqual(drawnBox({ x: 5, y: 6 }, { x: 3, y: 2 }), { x: 3, y: 2, w: 3, h: 5 });
  assert.deepEqual(drawnBox({ x: 4, y: 1 }, { x: 6, y: 1 }, 10), { x: 3, y: 1, w: 4, h: 1 }, 'over the middle it grows to both sides');
  assert.deepEqual(drawnBox({ x: 1, y: 1 }, { x: 2, y: 1 }, 10), { x: 1, y: 1, w: 2, h: 1 });
  const d = ship([B('tank', 4, 4, 2, 2)]);
  const r = ok(drawField(d, { x: 1, y: 1, w: 2, h: 3 }, 'empty', 10)); assert.deepEqual(r.design.blocks.slice(1), [B('empty', 1, 1, 2, 3), B('empty', 7, 1, 2, 3)]); assert.equal(r.at, 1);
  no(drawField(d, { x: 4, y: 3, w: 1, h: 2 }, 'empty')); no(drawField(d, { x: 11, y: 3, w: 2, h: 2 }, 'empty')); assert.match((no(drawField(d, { x: 1, y: 1, w: 1, h: 1 }, 'area')) as { why: string }).why, /needs/);
});
test('size decides the version', () => {
  let d = ship([B('laser', 4, 4)]);
  assert.equal(partOf(d.blocks[0]), 'lightning');
  d = ok(resizeBlock(d, 0, 1, 3)).design; assert.equal(partOf(d.blocks[0]), 'laserCannon');
  d = ok(resizeBlock(d, 0, 2, 2)).design; assert.equal(partOf(d.blocks[0]), 'laserBeam');
});
test('a field that is too small for its part can still be moved and made larger', () => {
  const d = ship([B('rocket', 4, 4)]);
  assert.deepEqual(ok(moveBlock(d, 0, 1, 1)).design.blocks[0], B('rocket', 5, 5)); assert.deepEqual(ok(resizeBlock(d, 0, 1, 2)).design.blocks[0], B('rocket', 4, 4, 1, 2));
});
test('the edges opposite the grip stay where they are', () => {
  const d = ship([B('tank', 4, 4, 2, 2)]);
  assert.deepEqual(ok(resizeBlock(d, 0, 3, 4, null, { right: true, bottom: true })).design.blocks[0], B('tank', 3, 2, 3, 4));
  assert.deepEqual(ok(resizeBlock(d, 0, 1, 1)).design.blocks[0], B('tank', 4, 4));
});
test('a chosen size finds room on another side', () => {
  const d = ship([B('rocket', 4, 4, 1, 2), B('tank', 4, 6, 1, 1)]);
  assert.deepEqual(ok(setSize(d, 0, 1, 3)).design.blocks[0], B('rocket', 4, 3, 1, 3));
  no(setSize(ship([B('rocket', 4, 4, 1, 2), B('tank', 4, 6), B('tank', 4, 3)]), 0, 1, 3));
});
test('every weapon can be turned, and nothing else', () => {
  const d = ship([B('cannon', 4, 4, 2, 3), B('tank', 0, 0)]);
  for (const { id } of DIRECTIONS) assert.deepEqual(ok(setDirection(d, 0, id)).design.blocks[0], { ...B('cannon', 4, 4, 2, 3), ...(id !== 'forward' && { side: id.endsWith('left') ? 'left' : 'right' }), ...(id.startsWith('half') && { slant: true }) });
  no(setDirection(d, 1, 'left'));
  assert.ok(!('side' in ok(setDirection(ok(setDirection(d, 0, 'left')).design, 0, 'forward')).design.blocks[0]));
});
test('new blocks go to the closest free place inside the hull', () => {
  const d = ship([B('tank', 4, 4, 2, 2)]);
  for (const s of SYMBOLS) {
    const n = ok(addPart(d, s, { x: 5, y: 5 }));
    assert.equal(n.at, 1); assert.equal(n.design.blocks[1].symbol, s);
    assert.ok(problems(n.design).every((p) => p.level !== 'error'));
  }
  assert.match((no(addPart(ship([B('tank', 0, 0, 2, 2)], [[[0, 0], [2, 0], [2, 2], [0, 2]]]), 'empty', { x: 1, y: 1 })) as { why: string }).why, /larger/);
});
test('the last field stays', () => {
  no(removeBlock(ship([B('tank', 0, 0)]), 0));
});
test('there is a limit to the number of blocks', () => {
  const many = ship(Array.from({ length: LIMITS.blocks }, (_, i) => B('tank', i % 40, Math.floor(i / 40))), [[[0, 0], [60, 0], [60, 40], [0, 40]]]);
  no(addAt(many, B('tank', 50, 20)));
});

test('mirrored: both sides move, resize, turn and go together', () => {
  const d = ship([B('cannon', 1, 4, 2, 3, 'left'), B('cannon', 7, 4, 2, 3, 'right'), B('tank', 4, 0, 2, 2), B('tank', 0, 10)]), fold = findFold(d);
  assert.equal(fold, 10);
  let r = ok(moveBlock(d, 0, 1, 2, fold)).design;
  assert.deepEqual([r.blocks[0], r.blocks[1]], [B('cannon', 2, 6, 2, 3, 'left'), B('cannon', 6, 6, 2, 3, 'right')]);
  r = ok(setDirection(d, 1, 'forward', fold)).design; assert.deepEqual(r.blocks.slice(0, 2).map((b) => b.side), [undefined, undefined]);
  r = ok(resizeBlock(d, 0, 1, 3, fold)).design; assert.deepEqual([r.blocks[0].x, r.blocks[1].x, r.blocks[1].w], [1, 8, 1]);
  assert.equal(ok(removeBlock(d, 1, fold)).design.blocks.length, 2);
  assert.equal(ok(removeBlock(d, 3, fold)).design.blocks.length, 3, 'without a twin only itself');
  assert.equal(twinBlock(d, 3, fold), null);
});
test('mirrored: a block across the middle stays there', () => {
  const d = ship([B('tank', 4, 0, 2, 2)]);
  assert.deepEqual(ok(moveBlock(d, 0, 3, 1, 10)).design.blocks[0], B('tank', 4, 1, 2, 2));
  assert.deepEqual(ok(resizeBlock(d, 0, 4, 2, 10)).design.blocks[0], B('tank', 3, 0, 4, 2));
  assert.match((no(resizeBlock(d, 0, 3, 2, 10)) as { why: string }).why, /middle/);
});
test('mirrored: two halves can’t be pushed into each other', () => {
  const d = ship([B('tank', 1, 4, 2, 2), B('tank', 7, 4, 2, 2)]);
  assert.ok(isDone(moveBlock(d, 0, 2, 0, 10)));
  no(moveBlock(d, 0, 3, 0, 10));
});
test('mirrored: new blocks come in pairs, except in the middle', () => {
  const d = ship([B('tank', 4, 5, 2, 2)]);
  const side = ok(addPart(d, 'reactor', { x: 1, y: 5 }, 10)).design;
  assert.equal(side.blocks.length, 3); assert.equal(twinBlock(side, 1, 10), 2);
  assert.equal(ok(addAt(d, B('armour', 4, 0, 2, 2), 10)).design.blocks.length, 2);
});
test('the middle line is found on ready-made ships', () => {
  for (const { design } of READY_SHIPS) {
    const fold = findFold(design), alone = design.blocks.filter((_, i) => twinBlock(design, i, fold) === null).length;
    assert.ok(alone <= design.blocks.length / 10, `${design.name}: ${alone} without a twin`);
  }
});

const square: Point[][] = [[[0, 0], [10, 0], [10, 10], [0, 10]]];
test('outlines never cross themselves', () => {
  const d = ship([B('tank', 4, 4)], square);
  assert.equal(crossings(square[0]), 0);
  assert.deepEqual(ok(movePoint(d, { outline: 0, point: 0 }, -1, -1)).design.hull[0][0], [-1, -1]);
  no(movePoint(d, { outline: 0, point: 0 }, 12, 5));
  no(movePoint(d, { outline: 0, point: 0 }, 10, 0));
  no(movePoint(d, { outline: 0, point: 0 }, 5, 10)); // onto the opposite line
  no(movePoint(d, { outline: 0, point: 0 }, 300, 0));
});
test('a drawn outline that already crosses can still be repaired', () => {
  const d = ship([B('tank', 4, 4)], [[[0, 0], [10, 10], [10, 0], [0, 12]]]);
  assert.equal(crossings(d.hull[0]), 1);
  assert.equal(crossings(ok(movePoint(d, { outline: 0, point: 1 }, 5, -4)).design.hull[0]), 0);
  assert.ok('design' in movePoint(d, { outline: 0, point: 0 }, -1, 0));
});
test('points are added and removed, at least three stay', () => {
  const d = ship([B('tank', 4, 4)], square), r = ok(insertPoint(d, { outline: 0, point: 3 }, -2, 5));
  assert.deepEqual(r.design.hull[0][4], [-2, 5]); assert.deepEqual(r.at, { outline: 0, point: 4 });
  const three = ok(removePoint(d, { outline: 0, point: 0 })).design;
  no(removePoint(three, { outline: 0, point: 0 }));
  no(insertPoint(d, { outline: 0, point: 0 }, 0.05, 0));
});
test('removing a point may not make the outline cross', () => {
  const d = ship([B('tank', 1, 1)], [[[0, 0], [10, 0], [10, 10], [4, 1], [0, 10]]]);
  assert.equal(crossings(d.hull[0]), 0);
  const spike = ship([B('tank', 1, 1)], [[[0, 0], [10, 0], [10, 10], [5, 5], [5, 12], [0, 10], [0, 9], [6, 4]]]);
  for (let point = 0; point < spike.hull[0].length; point++) { const r = removePoint(spike, { outline: 0, point }); if ('design' in r) assert.ok(crossings(r.design.hull[0]) <= crossings(spike.hull[0])); }
});
test('mirrored: both halves of the outline change', () => {
  const d = ship([B('tank', 4, 4)], [[[5, -2], [10, 0], [10, 10], [0, 10], [0, 0]]]), at = (point: number) => ({ outline: 0, point });
  assert.deepEqual(twinPoint(d, at(1), 10), at(4));
  let h = ok(movePoint(d, at(1), 11, 1, 10)).design.hull[0]; assert.deepEqual([h[1], h[4]], [[11, 1], [-1, 1]]);
  h = ok(movePoint(d, at(0), 7, -3, 10)).design.hull[0]; assert.deepEqual(h[0], [5, -3]);
  const side = ok(insertPoint(d, at(1), 11, 5, 10));
  assert.deepEqual(side.design.hull[0], [[5, -2], [10, 0], [11, 5], [10, 10], [0, 10], [-1, 5], [0, 0]]); assert.deepEqual(side.at, at(2));
  const other = ok(insertPoint(d, at(3), -1, 5, 10));
  assert.deepEqual(other.design.hull[0], side.design.hull[0]); assert.deepEqual(other.at, at(5));
  for (const x of [8, 2]) { const r = ok(insertPoint(d, at(2), x, 11, 10)); assert.deepEqual(r.design.hull[0].slice(3, 5), [[8, 11], [2, 11]]); assert.equal(r.design.hull[0][r.at!.point][0], x); }
  assert.equal(ok(insertPoint(d, at(2), 5.1, 12, 10)).design.hull[0].length, 6);
  assert.equal(ok(removePoint(d, at(1), 10)).design.hull[0].length, 3);
  const pods = ship([B('tank', 4, 4)], [square[0], [[-4, 0], [-2, 0], [-2, 4], [-4, 4]], [[12, 0], [14, 0], [14, 4], [12, 4]]]);
  assert.deepEqual(ok(movePoint(pods, { outline: 1, point: 0 }, -5, -1, 10)).design.hull[2][1], [15, -1]);
  const both = ok(insertPoint(pods, { outline: 1, point: 3 }, -5, 2, 10)).design.hull;
  assert.deepEqual(both[1][4], [-5, 2]); assert.deepEqual(both[2][2], [15, 2]);
});
test('pods can be taken away or put around a block that lies outside', () => {
  const d = ship([B('tank', 4, 4), B('rocket', 12, 3, 1, 3), B('tank', 9, 11, 2, 2)]);
  assert.ok(canWrap(d, 1) && !canWrap(d, 0));
  const r = ok(wrapBlocks(d, [1])).design;
  assert.equal(r.hull.length, 2);
  assert.equal(ok(removeOutline(r, 1)).design.hull.length, 1);
  no(removeOutline(d, 0)); no(wrapBlocks(d, [0]));
});
test('fingers find what is closest', () => {
  const d = ship([B('tank', 0, 0), B('reactor', 3, 0)]);
  assert.equal(blockAt(d, 0.5, 0.5), 0); assert.equal(blockAt(d, 2, 0.5), null);
  assert.equal(blockAt(d, 2.2, 0.5, 1), 1); assert.equal(blockAt(d, 2, 0.5, 1.1, 0), 0); assert.equal(blockAt(d, 2, 0.5, 1.1, 1), 1);
  assert.deepEqual(pointAt(d, 9.5, 0.5, 1), { outline: 0, point: 1 }); assert.equal(pointAt(d, 5, 5, 1), null);
  assert.equal(lineAt(d, 5, 0.3, 1)?.point, 0);
});

const open = (d: ShipDesign) => { const saves: ShipDesign[] = []; return { s: new Session(d, (x) => saves.push(x), () => {}), saves }; };
test('undo and redo walk through every step, and every step is saved', () => {
  const { s, saves } = open(ship([B('tank', 0, 0)]));
  for (let i = 0; i < 200; i++) assert.equal(s.apply(moveBlock(s.design, 0, i % 2 ? -1 : 1, 0)), null);
  s.apply(moveBlock(s.design, 0, 0, 5));
  assert.equal(saves.length, 201);
  for (let i = 0; i < 201; i++) s.undo();
  assert.deepEqual(s.design, s.start); assert.ok(!s.canUndo && s.canRedo); s.undo();
  assert.deepEqual(saves.at(-1), s.start);
  for (let i = 0; i < 201; i++) s.redo();
  assert.equal(s.design.blocks[0].y, 5); assert.ok(!s.canRedo);
  s.undo(); s.apply(moveBlock(s.design, 0, 0, 1)); assert.ok(!s.canRedo, 'a new change forgets what was undone');
});
test('a drag is one step, a refused place is never kept', () => {
  const { s, saves } = open(ship([B('tank', 0, 0), B('tank', 3, 0)])), from = s.design;
  s.preview(moveBlock(from, 0, 1, 0)); s.preview(moveBlock(from, 0, 2, 0)); s.preview(moveBlock(from, 0, 3, 0));
  assert.equal(s.ghosts[0].x, 3); assert.equal(s.design.blocks[0].x, 2); assert.equal(saves.length, 0);
  assert.equal(s.drop(), null);
  assert.equal(saves.length, 1); assert.equal(s.ghosts.length, 0);
  s.undo(); assert.equal(s.design, from);
  s.preview(moveBlock(from, 0, 1, 0)); s.cancel(); assert.equal(s.design, from); assert.ok(!s.canUndo);
});
test('refusals explain and change nothing; nothing is saved without a change', () => {
  const { s, saves } = open(ship([B('tank', 0, 0), B('tank', 1, 0)]));
  assert.ok(s.apply(moveBlock(s.design, 0, 1, 0))); s.apply(moveBlock(s.design, 0, 0, 0));
  assert.equal(saves.length, 0); assert.ok(!s.canUndo);
});
test('going back to the original can be undone', () => {
  const { s } = open(ship([B('tank', 0, 0)])), original = s.design;
  s.apply(moveBlock(s.design, 0, 3, 3)); const edited = s.design;
  s.replace(original); assert.deepEqual(s.design, original); s.undo(); assert.equal(s.design, edited);
  s.rename('  New   name '); assert.equal(s.design.name, 'New name'); s.undo(); assert.equal(s.design.name, 'T');
});
test('modifiers are part of the steps, and saved with them', () => {
  const saved: unknown[] = [], s = new Session(ship([B('tank', 0, 0)]), (_, m) => saved.push(m), () => {}, { id: 'light' });
  s.setMods({ id: 'light' }); assert.equal(saved.length, 0, 'the same choice is no change');
  s.setMods({ id: 'engine' }); s.apply(moveBlock(s.design, 0, 1, 0)); assert.deepEqual(s.mods, { id: 'engine' });
  s.undo(); s.undo(); assert.deepEqual(s.mods, { id: 'light' }); assert.deepEqual(saved.at(-1), { id: 'light' });
});
test('random editing never makes a ship that can’t be saved', () => {
  let seed = 7;
  const rnd = (n: number) => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) % n;
  for (const { design } of READY_SHIPS) for (const mirror of [false, true]) {
    const { s } = open(design); s.setMirror(mirror);
    for (let k = 0; k < 250; k++) {
      const d = s.design, i = rnd(d.blocks.length), o = rnd(d.hull.length), spot = { outline: o, point: rnd(d.hull[o].length) }, [x, y] = d.hull[o][spot.point];
      const jobs = [() => moveBlock(d, i, rnd(9) - 4, rnd(9) - 4, s.fold), () => resizeBlock(d, i, rnd(6) + 1, rnd(6) + 1, s.fold, { right: !!rnd(2) }), () => setDirection(d, i, DIRECTIONS[rnd(5)].id, s.fold), () => pullEdge(d, i, rnd(3) - 1, rnd(3) - 1, rnd(7) - 3, rnd(7) - 3, s.fold), () => drawField(d, drawnBox({ x: rnd(12), y: rnd(16) }, { x: rnd(12), y: rnd(16) }, s.fold), SYMBOLS[rnd(SYMBOLS.length)], s.fold),
        () => place(d, i, SYMBOLS[rnd(SYMBOLS.length)], s.fold), () => takeOut(d, i, s.fold), () => trade(d, i, rnd(d.blocks.length), s.fold), () => removeBlock(d, i, s.fold), () => addPart(d, SYMBOLS[rnd(SYMBOLS.length)], { x: rnd(15), y: rnd(20) }, s.fold),
        () => movePoint(d, spot, x + rnd(5) - 2, y + rnd(5) - 2, s.fold), () => insertPoint(d, spot, x + rnd(7) - 3, y + rnd(7) - 3, s.fold), () => removePoint(d, spot, s.fold)];
      const why = s.apply(jobs[rnd(jobs.length)]());
      if (why) assert.ok(why.length > 10);
      assert.deepEqual(parseDesign(s.design), s.design);
      assert.ok(new Set(s.design.blocks.flatMap((b) => cellsOf(b).map(String))).size === s.design.blocks.reduce((n, b) => n + cellsOf(b).length, 0));
    }
    while (s.canUndo) s.undo();
    assert.equal(s.design, design);
  }
});
test('zooming keeps the paper under the finger, and the ship in sight', () => {
  const room = { w: 390, h: 400 }, b = boundsOf(READY_SHIPS[2].design), c = fit(b, room), p = toPaper(c, room, 250, 150), z = zoomAt(c, room, 250, 150, 1.7, b), q = toScreen(z, room, p.x, p.y);
  assert.ok(Math.abs(q.x - 250) < 1e-6 && Math.abs(q.y - 150) < 1e-6);
  const far = keep({ x: 1e6, y: -1e6, z: 1e6 }, b, room);
  assert.ok(far.z <= 110 && far.x <= b.x1 && far.y >= b.y0);
});
test('a new part never lands in front of a turned weapon while there is other room', () => {
  const d = ship([B('cannon', 1, 1, 2, 3, 'left'), B('cannon', 7, 1, 2, 3, 'right')]), r = ok(addPart(d, 'aimingUnit', { x: 2, y: 2.5 }, 10, [1, 3])).design;
  assert.ok(r.blocks.every((b) => !isCovered(r, b))); assert.equal(r.blocks.filter((b) => b.symbol === 'aimingUnit').length, 2);
});
