import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CLASSES, classFit, classOf, classPoints, countFields, fieldType } from '../../src/core/ship/classes.ts';
import { parseDesign } from '../../src/core/ship/design.ts';
import { problems } from '../../src/core/ship/problems.ts';
import { build } from '../../tools/builds.ts';
import { B, ship } from './helpers.ts';

const [scout, frigate, cruiser] = CLASSES;

test('field types are Event Horizon’s own', () => {
  const type = (...a: Parameters<typeof B>) => fieldType(B(...a));
  for (const s of ['reactor', 'antimatter', 'reloader', 'amplifier', 'rangeExtender', 'shieldGenerator', 'tank'] as const) assert.equal(type(s, 0, 0, 2, 2), 'energy', s);
  for (const s of ['armour', 'reactiveArmour', 'armouredTank', 'energyShield'] as const) assert.equal(type(s, 0, 0, 2, 2), 'defence', s);
  assert.equal(type('engine', 0, 0, 3, 3), 'engine'); assert.equal(type('area', 0, 0, 2, 2), 'weapon');
});

test('points follow the fields, not which weapon stands on them', () => {
  const d = (s: 'laser' | 'cannon' | 'rocket') => ship([4, 6], B(s, 0, 0, 1, 3), B('reactor', 0, 3, 2, 2), B('armour', 2, 3, 2, 2), B('engine', 0, 5, 2, 1));
  assert.deepEqual(countFields(d('laser')), { weapon: 3, engine: 2, energy: 4, defence: 4 });
  assert.equal(classPoints(d('laser')), 3 * 3 + 2 + 4 + 4 * 3);
  assert.equal(classPoints(d('rocket')), classPoints(d('laser'))); assert.equal(classPoints(d('cannon')), classPoints(d('laser')));
  // Four small blocks count like the large one they replace, and unused hull is free.
  const small = ship([9, 9], B('laser', 0, 0, 1, 3), ...[0, 1].flatMap((x) => [B('reactor', x, 3, 1, 1), B('reactor', x, 4, 1, 1)]), B('armour', 2, 3, 2, 2), B('engine', 0, 5, 2, 1));
  assert.equal(classPoints(small), classPoints(d('laser')));
});

test('a class limits points and the largest block', () => {
  const tiny = ship([2, 4], B('cannon', 0, 0, 1, 2), B('reactor', 1, 0, 1, 1), B('engine', 0, 3, 1, 1));
  assert.equal(classOf(tiny)?.id, 'scout');
  const block = ship([4, 4], B('cannon', 0, 0, 1, 2), B('reactor', 1, 0, 2, 2), B('engine', 0, 3, 1, 1)), fit = classFit(block, scout);
  assert.equal(fit.over, 0); assert.deepEqual(fit.tooLarge.map((b) => b.symbol), ['reactor']); assert.equal(classOf(block)?.id, 'frigate');
  const heavy = ship([6, 6], ...[0, 2, 4].flatMap((x) => [B('armour', x, 0, 2, 2), B('armour', x, 2, 2, 2)])), much = classFit(heavy, frigate);
  assert.equal(much.over, 72 - frigate.points); assert.equal(classOf(heavy)?.id, 'cruiser');
  assert.equal(classOf(ship([4, 4], B('reactor', 0, 0, 4, 4))), null);
});

test('every class allows more than the one before', () => {
  for (const [a, b] of [[scout, frigate], [frigate, cruiser]]) { assert.ok(a.points < b.points && a.fleet < b.fleet); for (const [t, n] of Object.entries(a.largest)) assert.ok(n <= b.largest[t as keyof typeof b.largest]); }
});

test('generated ships hold exactly the fields asked for', () => {
  for (const c of CLASSES) for (let seed = 1; seed <= 20; seed++) {
    const fields = { weapon: 4, engine: 4, energy: 8, defence: 2 * (seed % 3) }, { design } = build({ seed, fields, sizes: c.largest });
    assert.deepEqual(countFields(design), fields); assert.deepEqual(classFit(design, c).tooLarge, [], `${c.id} ${seed}`);
  }
});

test('the sample ships are the largest their class allows, and fly without problems', () => {
  for (const c of CLASSES) {
    const d = parseDesign(JSON.parse(readFileSync(new URL(`../../tools/samples/${c.id}.json`, import.meta.url), 'utf8')));
    assert.equal(classOf(d)?.id, c.id);
    assert.equal(classPoints(d), c.points);
    assert.deepEqual(problems(d), []);
  }
});
