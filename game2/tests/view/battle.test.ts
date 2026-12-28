import test from 'node:test';
import assert from 'node:assert/strict';
import { PART_IDS, partInfo } from '../../src/core/ship/parts.ts';
import { seededRandom } from '../../src/core/geometry.ts';
import { Camera } from '../../src/view/battle/camera.ts';
import { lookOf } from '../../src/view/effects/looks.ts';
import { jagged } from '../../src/view/effects/places.ts';
import { MOST_SPARKS, Sparks } from '../../src/view/effects/sparks.ts';
import { MATERIALS } from '../../src/view/palette.ts';

const at = (x: number, y: number, team: 0 | 1, radius = 3, alive = true) => ({ x, y, vx: 0, vy: 0, team, alive, stats: { radius } });
const screen = { width: 800, height: 600 }, none = { left: 0, right: 0, top: 0, bottom: 0 };

test('every weapon has a look in the colours of its material', () => {
  for (const id of PART_IDS) {
    const w = partInfo(id).weapon;
    if (!w) continue;
    const look = lookOf(id);
    assert.equal(look.glow, MATERIALS[w.material].glow);
    for (const v of [look.width, look.length, look.flash, look.light]) assert.ok(Number.isFinite(v) && v >= 0, id);
  }
  assert.ok(lookOf('pulseSmall').width < lookOf('pulseCannon').width);
  assert.ok(lookOf('smallWeb').width < lookOf('plasmaWeb').width);
});
test('only torpedoes are plasma, so none of them can be taken for a flare', () => {
  for (const id of PART_IDS) { const { weapon, symbol } = partInfo(id); if (weapon) assert.equal(weapon.material === 'plasma', symbol === 'torpedo', id); }
});
test('watching shows every living ship', () => {
  const c = new Camera(), ships = [at(10, 10, 0), at(100, 60, 1), at(500, 500, 1, 3, false)];
  c.update(ships, null, screen, none, 0, true);
  for (const s of ships.slice(0, 2)) { const p = c.toScreen(s.x, s.y); assert.ok(p.x > 0 && p.x < 800 && p.y > 0 && p.y < 600); }
  assert.ok(c.zoom > 6);
});
test('a pilot never loses sight of the own ship, however far the others are', () => {
  const c = new Camera(), ships = [at(5, 5, 0), at(140, 90, 1), at(60, 80, 1)], insets = { left: 60, right: 60, top: 50, bottom: 0 };
  c.page = { w: 150, h: 104 };
  c.update(ships, 0, screen, insets, 0, true);
  for (let i = 0; i < 300; i++) {
    ships[0].x = 75 + 70 * Math.sin(i / 20); ships[0].y = 50 + 45 * Math.cos(i / 13);
    c.update(ships, 0, screen, insets, 1 / 60);
    const p = c.toScreen(ships[0].x, ships[0].y);
    assert.ok(p.x > 60 && p.x < 740 && p.y > 50 && p.y < 600, `${p.x} ${p.y}`);
    assert.ok(c.zoom >= 6.4);
  }
});
test('a wreck stays in view for a moment', () => {
  const c = new Camera(), ships = [at(10, 30, 0), at(50, 30, 1)];
  c.update(ships, null, screen, none, 0, true);
  ships[1].alive = false;
  for (let i = 0; i < 60; i++) c.update(ships, null, screen, none, 1 / 60);
  assert.ok(c.toScreen(50, 30).x < 800);
  for (let i = 0; i < 400; i++) c.update(ships, null, screen, none, 1 / 60);
  assert.ok(Math.abs(c.x - 10) < 1);
});
test('jagged lines keep their ends', () => {
  const p = jagged(1, 2, 9, 4, 0.4, 5, seededRandom(3));
  assert.equal(p.length, 66);
  assert.deepEqual([p[0], p[1], p.at(-2), p.at(-1)], [1, 2, 9, 4]);
});
test('sparks never pass their limit', () => {
  const s = new Sparks();
  for (let i = 0; i < 100; i++) { s.spray(0, 0, 0, 1, 40, 0xffffff, 1); s.ring(0, 0, 1, 2, 0xffffff, 1, 1); }
  assert.ok(s.count > 300 && s.count <= MOST_SPARKS);
});
