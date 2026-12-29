import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import test from 'node:test';
import { newProgress } from '../../src/core/campaign/progress.ts';
import { READY_SHIPS } from '../../src/core/content/index.ts';
import { stock } from '../../src/core/economy/materials.ts';
import { build, locked, type Means } from '../../src/core/economy/yard.ts';
import { COPY_SHIP, FIRST_SHIPS } from '../../src/core/content/first-ships.ts';
import { classOf, classPoints } from '../../src/core/ship/classes.ts';
import type { ShipDesign } from '../../src/core/ship/design.ts';
import { findFold } from '../../src/core/ship/mirror.ts';
import { shipStats } from '../../src/core/ship/stats.ts';
import { YardLesson, type Seen } from '../../src/app/screens/editor/lesson.ts';
import { Keeper } from '../../src/app/store/keeper.ts';
import { setTips } from '../../src/app/tips-on.ts';

registerHooks({ load: (url, c, next) => (url.endsWith('.css') ? { format: 'module', source: '', shortCircuit: true } : next(url, c)) });
const APP = '../../src/app/';
const { tipFor, goodOn } = await import(`${APP}screens/editor/tips.ts`) as typeof import('../../src/app/screens/editor/tips.ts');
const { adviceFor, bringsMost } = await import(`${APP}campaign/next.ts`) as typeof import('../../src/app/campaign/next.ts');
const { drawables, meansFor, readLink, writeLink } = await import(`${APP}screens/draw/means.ts`) as typeof import('../../src/app/screens/draw/means.ts');
const { advice, chosen, keepList, takeOver } = await import(`${APP}screens/draw/chosen.ts`) as typeof import('../../src/app/screens/draw/chosen.ts');
const { STEPS, lookAt, pointsAt } = await import(`${APP}screens/draw/steps.ts`) as typeof import('../../src/app/screens/draw/steps.ts');

const ready = (id: string) => READY_SHIPS.find((s) => s.id === id)!.design;
const start: Means = { bank: stock({ metal: 110 }), found: ['metal'], classes: ['scout'] };
const bench = (design: ShipDesign, means: Means | null = start) => ({ design, mods: {}, fold: findFold(design), means, build: null });
const without = (d: ShipDesign, symbol: string): ShipDesign => ({ ...d, blocks: d.blocks.map((b) => (b.symbol === symbol ? { symbol: 'empty' as const, x: b.x, y: b.y, w: b.w, h: b.h } : b)) });

test('the tips lead every ready scout to a full ship that can be built, step by step', () => {
  for (const { design } of READY_SHIPS.filter((r) => classOf(r.design)?.id === 'scout')) {
    let d = design, tip = tipFor(bench(d)), n = 0;
    for (; tip; tip = tipFor(bench(d)), n++) { assert.ok(n < 8, 'the tips go round in circles'); d = tip.result.design; }
    assert.equal(classOf(d)!.id, 'scout'); assert.equal(locked(d, start.found).blocks.length, 0);
    assert.ok(build({ design: d, mods: {}, build: null }, start), `${design.name} can't be built`);
  }
});
test('what is missing comes first: a part that can’t be had yet, a weapon, an engine', () => {
  const swap = tipFor(bench(ready('firefly')))!;
  assert.equal(swap.id, 'locked'); assert.match(swap.text, /haven’t found isotopes/); assert.equal(locked(swap.result.design, start.found).blocks.length, 0);
  const unarmed = tipFor(bench(without(ready('wasp'), 'cannon')))!;
  assert.equal(unarmed.id, 'need'); assert.match(unarmed.text, /no weapon yet/); assert.ok(shipStats(unarmed.result.design).mounts.length);
  assert.match(tipFor(bench(without(ready('wasp'), 'engine')))!.text, /only drift/);
});
test('a tip never costs more than there is, and says what it costs', () => {
  assert.match(tipFor(bench(ready('beetle')))!.text, /It costs \d+ metal\.$/);
  assert.equal(tipFor(bench(ready('beetle'), { ...start, bank: stock({ metal: 53 }) })), null);
  assert.doesNotMatch(tipFor(bench(ready('beetle'), null))!.text, /costs/);
});
test('a ship of a class that is still closed gets no tip, and one put aside stays away', () => {
  assert.equal(tipFor(bench(ready('mantis'))), null);
  assert.equal(tipFor(bench(ready('wasp')), new Set(['fill', 'gun'])), null);
});
test('a newly found material is worth a try, but only instead of plain metal', () => {
  const m: Means = { bank: stock({ metal: 300, crystal: 20, isotopes: 20 }), found: ['metal', 'crystal', 'isotopes'], classes: ['scout', 'frigate'] }, aside = new Set(['fill'] as const);
  assert.equal(tipFor(bench(ready('wasp'), m), aside)!.id, 'gun'); assert.equal(tipFor(bench(ready('stingray'), m), aside), null);
});
test('the part marked as good is one the field takes', () => {
  const d = ready('wasp');
  for (const [i, b] of d.blocks.entries()) assert.equal(goodOn(bench(d), i) !== null, b.symbol === 'empty');
});

const seen = (o: Partial<Seen> = {}): Seen => ({ picked: null, empty: 2, ready: false, can: true, ...o });
test('the first visit follows what the player does, and waits for nothing they have done already', () => {
  const l = new YardLesson(seen()), id = () => l.step?.id ?? null;
  assert.equal(id(), 'part'); l.see(seen()); assert.equal(id(), 'part');
  l.see(seen({ picked: 'part' })); assert.equal(id(), 'field');
  l.see(seen({ picked: 'empty' })); assert.equal(id(), 'put');
  l.see(seen()); assert.match(l.step!.text, /again/);
  l.see(seen({ picked: 'part', empty: 1 })); assert.equal(id(), 'look'); l.next(); assert.equal(id(), 'build');
  l.see(seen({ empty: 1, ready: true })); assert.ok(l.done);
});
test('shortcuts, ships without room, ships that can’t be paid for, and quick battles', () => {
  const fast = new YardLesson(seen()); fast.see(seen({ picked: 'empty' })); assert.equal(fast.step!.id, 'put');
  const drag = new YardLesson(seen()); drag.see(seen({ empty: 0 })); assert.equal(drag.step!.id, 'look');
  const at = new YardLesson(seen()); at.see(seen({ ready: true })); assert.ok(at.done);
  const full = new YardLesson(seen({ empty: 0, can: false })); full.see(seen({ empty: 0, can: false, picked: 'part' })); full.next();
  assert.match(full.step!.text, /what is still missing/); assert.ok(full.step!.next); full.next(); assert.ok(full.done);
  assert.deepEqual(new YardLesson(seen(), false).steps.includes('build'), false);
});

test('the hangar says what comes next', async () => {
  const k = await Keeper.open(null), s = k.addShip({ place: 'campaign', source: 'copy', design: ready('wasp') });
  assert.equal(adviceFor(k, s)!.go!.to, 'shipyard');
  k.settle(s.id, build(s, start)!);
  assert.equal(adviceFor(k, k.ship(s.id)!)!.go!.to, 'plans');
  const poor = k.addShip({ place: 'campaign', source: 'copy', design: ready('beetle') });
  k.setProgress({ ...k.progress(), bank: stock({ metal: 5 }) });
  const far = adviceFor(k, poor)!;
  assert.match(far.text, /brings metal/); assert.deepEqual(far.go!.to, { mission: bringsMost(k.progress(), 'metal')!.id });
  setTips(k, false); assert.equal(adviceFor(k, poor), null);
  assert.equal(bringsMost(newProgress(), 'crystal'), null);
});
test('what can be drawn comes from the campaign, and is everything in a quick battle or on a phone that wasn’t told', async () => {
  const store = await Keeper.open(null), flow = (o: object) => ({ app: { store }, place: 'campaign', scanner: false, ...o }) as never;
  assert.equal(meansFor(flow({}))!.bank.metal, 110); assert.equal(meansFor(flow({ place: 'quick' })), null); assert.equal(meansFor(flow({ scanner: true })), null);
  assert.deepEqual(meansFor(flow({ scanner: true, given: { to: 'a', means: start } })), start);
  const now = drawables(start); assert.equal(now.now.flatMap(([, l]) => l).length, 7); assert.equal(now.later.length, 12); assert.ok(now.later.every((d) => d.no));
  assert.equal(drawables(null).later.length, 0);
});
test('the code on the computer tells the phone what the player owns and which list they chose', () => {
  const all = { to: 'aB_-9', means: { ...start, bank: stock({ metal: 110, crystal: 3 }) }, open: 'lists' as const, pick: { classId: 'scout' as const, sheetId: 'all-round' } };
  assert.deepEqual(readLink(writeLink(all)), all);
  assert.equal(writeLink({ to: 'aB_-9', means: null }), 'aB_-9'); assert.deepEqual(readLink('aB_-9'), { to: 'aB_-9', means: null });
  assert.deepEqual(readLink(writeLink({ to: 'x', means: null, open: 'steps' })), { to: 'x', means: null, open: 'steps' });
  assert.deepEqual(readLink(''), { to: null, means: null }); assert.deepEqual(readLink('x.1-2.9.7.nowhere.titan-x'), { to: 'x', means: null });
});
test('a drawing is told what it lacks: first what no ship can do without, then what is on the list', async () => {
  const store = await Keeper.open(null), wasp = ready('wasp').blocks;
  takeOver(store, { to: 'x', means: start, pick: { classId: 'scout', sheetId: 'tank' } });
  const list = chosen(store)!; assert.equal(list.name, 'Heavy');
  keepList(store, { ...list, done: [0] }); takeOver(store, { to: 'x', means: start, pick: { classId: 'scout', sheetId: 'tank' } }); assert.deepEqual(chosen(store)!.done, [0]);
  assert.match(advice(wasp.filter((b) => b.symbol !== 'engine'), list)!.text, /no engine/);
  const less = advice(wasp, list)!; assert.ok(less.list); assert.match(less.text, /Heavy: .*2 × Armour/);
  assert.equal(advice(wasp, null), null); assert.equal(advice([], list), null);
});
test('the lesson shows each kind of box once, and never one that comes later', () => {
  assert.equal(new Set(STEPS.flatMap((s) => s.symbol ?? [])).size, 5);
  assert.equal(lookAt(2, { symbol: 'cannon' }), 'plain'); assert.equal(lookAt(2, { symbol: 'reactor' }), 'hot'); assert.equal(lookAt(2, { symbol: 'tank' }), 'none'); assert.equal(lookAt(0, { symbol: 'armour' }), 'plain'); assert.equal(lookAt(6, { symbol: 'armour' }), 'plain');
  for (const s of STEPS) for (const words of [s.ask, s.say, s.copy]) assert.ok(words.length < 90, words);
});
test('the boxes on a scanned page keep their own looks: no other style names a bare .mark', () => {
  for (const f of ['ships/ships.css', 'ships/hangar.css']) assert.doesNotMatch(readFileSync(new URL(`${APP}${f}`, import.meta.url), 'utf8'), /\.mark\b/);
});

test('sizes are given in squares of the player’s own paper, and the paper settles what the scanner can’t tell', async () => {
  const { keepPaper, paperOf, perSquare, sizeAfter } = await import(`${APP}screens/draw/paper-kind.ts`) as typeof import('../../src/app/screens/draw/paper-kind.ts');
  const { shapes } = await import(`${APP}screens/draw/parts.ts`) as typeof import('../../src/app/screens/draw/parts.ts');
  const store = await Keeper.open(null), of = (m: Means | null, s: string) => { const d = drawables(m), l = [...d.now.flatMap(([, x]) => x), ...d.later]; return l.find((x) => x.symbol === s)!; }, plain = (t: string) => t.replaceAll('\u00a0', ' ');
  assert.equal(paperOf(store), null); assert.equal(perSquare(store), 1);
  takeOver(store, readLink(writeLink({ to: 'x', means: start, paper: 'small' }))); assert.equal(paperOf(store), 'small'); assert.equal(perSquare(store), 2);
  keepPaper(store, 'large'); assert.equal(perSquare(store), 1);
  assert.equal(plain(shapes(of(start, 'cannon'), 1)), '1 × 1, 1 × 2 or 2 × 1'); assert.equal(plain(shapes(of(start, 'cannon'), 2)), '2 × 2, 2 × 4 or 4 × 2'); assert.equal(plain(shapes(of(start, 'armour'), 2)), '2 × 2');
  assert.equal(plain(shapes(of(null, 'reactor'), 1)), '1 × 1 and larger, up to 9 squares');
  assert.equal(sizeAfter(null, { scale: 2, maybe: true }), 'ask'); assert.equal(sizeAfter(null, { scale: 1 }), 'fine');
  assert.equal(sizeAfter('small', { scale: 2, maybe: true }), 'fine'); assert.equal(sizeAfter('small', { scale: 1, maybe: true }), 'reread'); assert.equal(sizeAfter('small', { scale: 1 }), 'ask'); assert.equal(sizeAfter('large', { maybe: true }), 'fine');
});
test('the numbers of the lesson make the ships it shows, and fit a scout', () => {
  for (const s of STEPS.filter((x) => x.symbol)) for (const d of [COPY_SHIP, ...FIRST_SHIPS]) assert.equal(d.blocks.filter((b) => b.symbol === s.symbol && b.w === 1 && b.h === s.h).length, s.n, `${d.name}: ${s.symbol}`);
  assert.equal(pointsAt(STEPS.length - 1), classPoints(COPY_SHIP)); assert.ok(pointsAt(STEPS.length - 1) <= 28);
});
