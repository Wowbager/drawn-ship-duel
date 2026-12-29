import assert from 'node:assert/strict';
import test from 'node:test';
import { START } from '../../src/core/campaign/missions.ts';
import { COPY_SHIP, FIRST_SHIPS } from '../../src/core/content/first-ships.ts';
import { basicMissing, bestIdeas, drawable, ideas, lacking, listsFor } from '../../src/core/economy/ideas.ts';
import { buildPrice, covers, stock } from '../../src/core/economy/materials.ts';
import { lockOf, type Means } from '../../src/core/economy/yard.ts';
import { CHEAT_SHEETS } from '../../src/core/ship/cheatsheets.ts';
import { CLASSES, classOf, shipClass } from '../../src/core/ship/classes.ts';
import { SYMBOLS } from '../../src/core/ship/design.ts';
import { sizeProblem } from '../../src/core/ship/parts.ts';
import { problems } from '../../src/core/ship/problems.ts';
import { shipStats } from '../../src/core/ship/stats.ts';

const start: Means = { bank: stock(START.bank), found: ['metal'], classes: ['scout'] };
const all: Means['found'] = ['metal', 'crystal', 'isotopes', 'plasma'];
const MANY: Means[] = [start, { bank: stock({ metal: 140, crystal: 9, isotopes: 7 }), found: ['metal', 'crystal', 'isotopes'], classes: ['scout', 'frigate'] }, { bank: stock({ metal: 600, crystal: 80, isotopes: 50, plasma: 20 }), found: all, classes: ['scout', 'frigate', 'cruiser'] }];

test('every idea can be paid for, uses only what was found, and fits its class', () => {
  for (const m of MANY) {
    const best = bestIdeas(m);
    assert.ok(best && best.list.length >= 3);
    for (const i of best.list) {
      assert.ok(covers(m.bank, i.price)); assert.ok(i.points <= shipClass(best.classId).points);
      for (const p of i.pieces) assert.equal(lockOf({ ...p, x: 0, y: 0 }, m), null);
      for (const s of ['reactor', 'tank', 'engine']) assert.ok(i.pieces.some((p) => p.symbol === s), `${i.sheet.name} has no ${s}`);
      assert.ok(i.pieces.reduce((n, p) => n + p.n, 0) <= 24, 'too much to draw');
    }
  }
});
test('the largest class that can be paid for comes first, and nobody gets an idea they can’t pay for', () => {
  assert.equal(bestIdeas(start)!.classId, 'scout'); assert.equal(bestIdeas(MANY[2])!.classId, 'cruiser');
  assert.equal(bestIdeas({ ...MANY[2], bank: stock({ metal: 70 }) })!.classId, 'scout');
  assert.equal(bestIdeas({ ...start, bank: stock({ metal: 20 }) }), null);
  assert.ok(new Set(ideas(MANY[1], 'frigate').map((i) => i.pieces[0].symbol)).size >= 3, 'the weapons differ');
});

test('the ships of the first lesson fly, are scouts, and can be paid for with what everybody starts with', () => {
  const count = (d: typeof COPY_SHIP) => d.blocks.map((b) => `${b.symbol} ${b.w}x${b.h}`).sort().join();
  for (const d of [COPY_SHIP, ...FIRST_SHIPS]) {
    assert.deepEqual(problems(d), [], d.name); assert.equal(classOf(d)?.id, 'scout'); assert.ok(covers(start.bank, buildPrice(d)), d.name);
    const s = shipStats(d); assert.ok(s.fireSeconds > 1.6 && s.refillSeconds < 12);
    assert.equal(count(d), count(COPY_SHIP), 'the steps name the same boxes for all of them'); assert.equal(basicMissing(d.blocks), null);
  }
});
test('every class has a list for each of its sheets, also for someone who is short of metal', () => {
  for (const c of CLASSES) { assert.equal(listsFor(c.id, null).length, CHEAT_SHEETS[c.id].length); for (const i of listsFor(c.id, null)) assert.ok(!i.short && i.points <= c.points); }
  assert.ok(listsFor('scout', start).every((i) => !i.short));
  const poor = listsFor('scout', { ...start, bank: stock({ metal: 5 }) });
  assert.equal(poor.length, 4); assert.ok(poor.every((i) => i.short && i.pieces.every((p) => !lockOf({ ...p, x: 0, y: 0 }, start))));
});
test('what can be drawn follows what was found, down to the size of the box', () => {
  const now = (u: Means | null) => SYMBOLS.filter((s) => s !== 'empty' && !drawable(s, u).no);
  assert.deepEqual(new Set(now(start)), new Set(['reactor', 'tank', 'armouredTank', 'armour', 'engine', 'cannon', 'aimingUnit']));
  assert.equal(now(null).length, SYMBOLS.length - 1);
  assert.deepEqual(drawable('cannon', start), { symbol: 'cannon', w: 1, h: 1, most: 2, sizes: [[1, 1], [1, 2], [2, 1]], no: null });
  assert.match(drawable('laser', start).no!, /crystal/); assert.match(drawable('missile', start).no!, /isotopes/);
  // All lasers come together, down to the smallest.
  const more: Means = { ...start, found: ['metal', 'crystal'] }, laser = drawable('laser', more);
  assert.equal(laser.no, null); assert.equal(laser.w * laser.h, 1);
  for (const s of SYMBOLS) for (const m of [start, more, null]) { const d = drawable(s, m); assert.equal(sizeProblem(d), null); assert.ok(d.no || !lockOf({ ...d, x: 0, y: 0 }, m)); }
});
test('a drawing is compared with its list by squares, and the basics come first', () => {
  const list = listsFor('scout', start)[0].pieces, drawn = list.flatMap((p) => Array.from({ length: p.n }, () => ({ symbol: p.symbol, x: 0, y: 0, w: p.w, h: p.h })));
  assert.deepEqual(lacking(drawn, list), []);
  assert.deepEqual(lacking(drawn.filter((b) => b.symbol !== 'engine'), list), [{ symbol: 'engine', n: 1 }]);
  assert.deepEqual(lacking([...drawn.filter((b) => b.symbol !== 'cannon'), { symbol: 'cannon', x: 0, y: 0, w: 2, h: 2 }], list), []);
  assert.equal(basicMissing([]), 'weapon'); assert.equal(basicMissing(drawn.filter((b) => b.symbol !== 'engine')), 'engine'); assert.equal(basicMissing(drawn), null);
});
