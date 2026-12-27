/** Weapons turn to the side with the power of aiming units. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { aimingOf, directionOf, DIRECTIONS, pointed } from '../../src/core/ship/aiming.ts';
import type { Block } from '../../src/core/ship/design.ts';
import { mirrorBlock } from '../../src/core/ship/mirror.ts';
import { problems } from '../../src/core/ship/problems.ts';
import { shipStats } from '../../src/core/ship/stats.ts';
import { B, craft, range, run } from './helpers.ts';

const deg = (v: number) => Math.round((v * 180) / Math.PI), angles = (...b: Block[]) => shipStats(craft(...b)).mounts.map((m) => deg(m.angle));
const gun = (x: number, more: Partial<Block> = {}) => B('cannon', x, 0, 1, 2, more);

test('forward is free, a turned weapon needs one power for each square', () => {
  assert.deepEqual(angles(gun(3)), [0]);
  assert.deepEqual(angles(gun(3, { side: 'right' })), [0]);
  assert.deepEqual(angles(gun(3, { side: 'right' }), B('aimingUnit', 0, 0, 1, 1)), [90]);
  assert.deepEqual(angles(gun(3, { side: 'right', slant: true }), gun(0, { side: 'left' }), B('aimingUnit', 1, 0, 1, 1)), [45, -90]);
});
test('without enough power some weapons fire forward, and the ship says so', () => {
  const d = craft(gun(0, { side: 'left' }), gun(3, { side: 'right' }), B('cannon', 2, 0, 1, 1, { side: 'right' }), B('aimingUnit', 1, 0, 1, 1)), a = aimingOf(d);
  assert.equal(a.power, 4); assert.equal(a.need, 5); assert.equal(a.without.length, 1); assert.equal(a.more, 0);
  assert.match(problems(d).map((p) => p.text).join(), /One weapon fires forward instead of to the side. 1 more aiming power is needed./);
});
test('power that is left over lets every weapon swing further, up to a limit', () => {
  const swing = (...b: Block[]) => deg(shipStats(craft(...b)).mounts[0].swing);
  assert.equal(swing(gun(3)), 10); assert.equal(swing(B('cannon', 3, 0, 1, 4), B('aimingUnit', 0, 0, 1, 1)), 20); assert.equal(swing(gun(3), B('aimingUnit', 0, 0, 2, 2)), 30);
  assert.equal(swing(gun(3, { side: 'right' }), B('aimingUnit', 0, 0, 1, 1)), 30);
});
test('a slanted weapon hits what is ahead to that side, and one with its own ship in the way can’t fire', () => {
  const { w, a, b } = range(craft(gun(3, { side: 'right', slant: true }), B('aimingUnit', 0, 0, 1, 1)), 0);
  a.heading = 0; b.x = a.x + 8; b.y = a.y - 8; a.controls.broadside = true; run(w, 0.5); assert.ok(w.shells.length > 0);
  const covered = craft(gun(0, { side: 'right' }), B('armour', 1, 0, 2, 2), B('aimingUnit', 3, 0, 1, 1));
  assert.equal(shipStats(covered).mounts.length, 0); assert.match(problems(covered).map((p) => p.text).join(), /can’t fire/);
});
test('directions come and go unchanged, and mirror', () => {
  for (const d of DIRECTIONS) assert.equal(directionOf(pointed(gun(0, { side: 'left', slant: true }), d.id)), d.id);
  assert.equal(directionOf(mirrorBlock(gun(0, { side: 'left', slant: true }), 4)), 'half-right');
});
