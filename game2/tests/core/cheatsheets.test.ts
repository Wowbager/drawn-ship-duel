import test from 'node:test';
import assert from 'node:assert/strict';
import { CHEAT_SHEETS, compareSheet } from '../../src/core/ship/cheatsheets.ts';
import { CLASSES, pointsOf } from '../../src/core/ship/classes.ts';
import type { ShipDesign } from '../../src/core/ship/design.ts';

test('every cheat sheet uses exactly the points of its class', () => {
  for (const c of CLASSES) {
    assert.equal(CHEAT_SHEETS[c.id].length, 4);
    assert.equal(new Set(CHEAT_SHEETS[c.id].map((s) => s.id)).size, 4);
    for (const s of CHEAT_SHEETS[c.id]) assert.equal(pointsOf(s.fields), c.points, `${c.name} ${s.name}`);
  }
});
test('a ship is compared field by field, and empty fields count for nothing', () => {
  const d: ShipDesign = { version: 2, name: 'T', hull: [[[0, 0], [9, 0], [9, 9], [0, 9]]], blocks: [{ symbol: 'cannon', x: 0, y: 0, w: 1, h: 2 }, { symbol: 'engine', x: 1, y: 0, w: 1, h: 3 }, { symbol: 'empty', x: 3, y: 0, w: 2, h: 2 }] };
  assert.deepEqual(compareSheet(d, CHEAT_SHEETS.scout[0]), [
    { type: 'weapon', have: 2, want: 4, more: 2 }, { type: 'engine', have: 3, want: 2, more: -1 }, { type: 'energy', have: 0, want: 8, more: 8 }, { type: 'defence', have: 0, want: 2, more: 2 },
  ]);
});
