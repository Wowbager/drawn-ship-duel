import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';
import { listsFor } from '../../src/core/economy/ideas.ts';
import { covers, MATERIALS, stock } from '../../src/core/economy/materials.ts';
import type { Means } from '../../src/core/economy/yard.ts';

registerHooks({ load: (url, c, next) => (url.endsWith('.css') ? { format: 'module', source: '', shortCircuit: true } : next(url, c)) });
const APP = '../../src/app/screens/draw/';
const { sheetSvg } = await import(`${APP}sheet.ts`) as typeof import('../../src/app/screens/draw/sheet.ts');
const { sheetKey } = await import(`${APP}sheet-key.ts`) as typeof import('../../src/app/screens/draw/sheet-key.ts');
const { drawables } = await import(`${APP}means.ts`) as typeof import('../../src/app/screens/draw/means.ts');

const fresh: Means = { bank: stock({ metal: 110 }), found: ['metal'], classes: ['scout'] }, rich: Means = { bank: stock(Object.fromEntries(MATERIALS.map((m) => [m, 900]))), found: MATERIALS, classes: ['scout', 'frigate', 'cruiser'] };
const key = (m: Means | null, list?: Parameters<typeof sheetKey>[2]) => sheetKey(drawables(m).now.flatMap(([, l]) => l), m, list), poor = { ...fresh, bank: stock({ metal: 5 }) };

test('the sheet tells what an empty box is for, without drawing one', () => {
  const svg = sheetSvg(key(null));
  assert.match(svg, />Empty box:<\/text><text[^>]*>plain hull</);
  for (const m of [null, fresh, rich, poor]) assert.doesNotMatch(sheetSvg(key(m)), /undefined|NaN|null|d=""/);
});
test('it shows the symbols that can be drawn, with their sizes', () => {
  const svg = sheetSvg(key(fresh));
  assert.match(svg, />Cannon<\/text><text[^>]*>1×1 1×2 2×1</); assert.ok(!svg.includes('>Laser<')); assert.match(sheetSvg(key(rich)), />Laser</);
});
test('it proposes only ships that can be paid for, or says that they can’t', () => {
  const now = key(fresh);
  assert.equal(now.title, 'Ships you can build now'); assert.equal(now.ships.length, 3);
  for (const s of now.ships) assert.ok(listsFor('scout', fresh).some((i) => !i.short && covers(fresh.bank, i.price) && i.pieces.every((p, n) => p.n === s.pieces[n]?.n && p.symbol === s.pieces[n].symbol)), s.name);
  assert.equal(key(poor).title, 'Ships to save up for'); assert.equal(key(null).title, 'Ships to try');
});
test('a chosen list stands alone, each symbol once with how many and how large', () => {
  const k = key(fresh, { name: 'Gunship', pieces: [{ symbol: 'cannon', w: 1, h: 2, n: 2 }, { symbol: 'tank', w: 1, h: 2, n: 2 }, { symbol: 'tank', w: 1, h: 1, n: 1 }] }), svg = sheetSvg(k);
  assert.equal(k.ships.length, 1); assert.match(svg, />Gunship</); assert.match(svg, />2 of<\/tspan> 1×2</); assert.match(svg, />1 of<\/tspan> 1×1</);
});
test('modifiers and classes follow what is open: nothing in a scout can be mixed up', () => {
  assert.deepEqual(key(fresh).mods.map((m) => m.source), ['apart', 'arms', 'space']); assert.equal(key(rich).mods.length, 4);
  assert.deepEqual(key(fresh).classes.map((c) => c.open), [true, false, false]);
});
test('everything stays on the page, also for a player who has all', () => {
  for (const m of [null, fresh, rich, poor]) for (const [, y] of sheetSvg(key(m)).matchAll(/<text x="[^"]+" y="([^"]+)"/g)) assert.ok(Number(y) < 295, y);
});
