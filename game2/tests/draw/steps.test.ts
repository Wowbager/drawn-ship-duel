import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';
import { READY_SHIPS } from '../../src/core/content/index.ts';
import { newProgress } from '../../src/core/campaign/progress.ts';
import { stock } from '../../src/core/economy/materials.ts';
import { levels, modsFor, SOURCES } from '../../src/core/ship/modifiers.ts';
import { parseDesign } from '../../src/core/ship/design.ts';
import { problems } from '../../src/core/ship/problems.ts';
import { startWork } from '../../src/app/screens/draw/work.ts';
import { earning, sample, TYPES } from '../../src/app/screens/guide/samples.ts';
import { kindOf } from '../../src/view/hull/looks.ts';

// The views bring their styles along, which Node can't read.
registerHooks({ load: (url, c, next) => (url.endsWith('.css') ? { format: 'module', source: '', shortCircuit: true } : next(url, c)) });
const DRAW = '../../src/app/screens/draw/';
const { offered } = await import(`${DRAW}earned.ts`) as typeof import('../../src/app/screens/draw/earned.ts'), { firstWay } = await import(`${DRAW}photo.ts`) as typeof import('../../src/app/screens/draw/photo.ts');
const { findings } = await import(`${DRAW}reading.ts`) as typeof import('../../src/app/screens/draw/reading.ts'), { facts } = await import(`${DRAW}reveal.ts`) as typeof import('../../src/app/screens/draw/reveal.ts');

test('the camera comes first, then the camera app of a phone, then a file', () => {
  assert.equal(firstWay({ live: true, phone: false }), 'live');
  assert.equal(firstWay({ live: false, phone: true }), 'app');
  assert.equal(firstWay({ live: false, phone: false }), 'file');
});
test('while reading, only what the scanner said is told', () => {
  const box = (x: number, sure: number) => ({ symbol: 'tank' as const, x, y: 0, w: 1, h: 1, sure, guesses: ['tank' as const] });
  const say = (blocks: ReturnType<typeof box>[]) => findings(startWork({ id: 'a', version: '1', columns: 9, rows: 9, blocks, unread: [], blurry: [], small: false, sureLimit: 0.8 }));
  assert.deepEqual(say([box(0, 1), box(1, 0.5), box(2, 1)]), ['Page found.', '3 boxes found.', '2 of 3 are clear.']);
  assert.match(say([box(0, 1)]).at(-1)!, /Every box/); assert.match(say([box(0, 0)]).at(-1)!, /None/);
  assert.equal(say([])[1], '0 boxes found.');
});
test('a new ship says what it is and what it costs, and costs nothing in a quick battle', () => {
  const p = newProgress(), d = READY_SHIPS[0].design, poor = { progress: () => ({ ...p, bank: stock({}) }) }, rich = { progress: () => ({ ...p, bank: stock({ metal: 999 }) }) }, text = (l: { text: string }[]) => l.map((v) => v.text).join('\n');
  assert.match(text(facts(d, {}, 'campaign', rich)), /^Scout, \d+ of 28 points\n[^]*Costs \d+ metal to build$/);
  assert.match(text(facts(d, {}, 'campaign', poor)), /You need \d+ more metal/);
  assert.doesNotMatch(text(facts(d, {}, 'quick', poor)), /Costs|need/);
});
test('a cheaper hull is no offer where nothing costs anything', () => {
  assert.deepEqual(offered('space', 'campaign'), modsFor('space')); assert.ok(!offered('space', 'quick').includes('light')); assert.deepEqual(offered('mixed', 'quick'), modsFor('mixed'));
});
test('the ships in the guide are what the guide says they are', () => {
  for (const [kind, id] of TYPES) assert.equal(kindOf(sample(id)), kind);
  for (const s of SOURCES) { const d = parseDesign(earning(s)); assert.equal(levels(d)[s], 3, s); assert.ok(problems(d).every((p) => p.level !== 'error'), s); }
});
