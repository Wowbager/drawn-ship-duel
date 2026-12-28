/** Any field can hold any part it is large enough for, and its size decides what the part is good at. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { blockPrice, MATERIALS } from '../../src/core/economy/materials.ts';
import { parseDesign, SYMBOLS, type SymbolId } from '../../src/core/ship/design.ts';
import { blockStats, partInfo, partOf, sizeProblem, weaponOf } from '../../src/core/ship/parts.ts';
import { problems } from '../../src/core/ship/problems.ts';
import { shipClass } from '../../src/core/ship/classes.ts';
import { damagePerSecond, type WeaponSpec } from '../../src/core/ship/weapons.ts';
import { B, craft, range, run } from './helpers.ts';

const stats = (symbol: SymbolId, w: number, h: number) => blockStats({ symbol, w, h });
const gun = (symbol: SymbolId, w: number, h: number) => weaponOf({ symbol, w, h })!.spec as Extract<WeaponSpec, { range: number }>;

test('a tall engine pushes, a wide one turns, a large square does both', () => {
  for (const [a, b] of [[1, 2], [1, 3], [2, 3], [2, 4], [3, 4]]) {
    const tall = stats('engine', a, b), wide = stats('engine', b, a);
    assert.ok(tall.power > wide.power && wide.turn > tall.turn, `${a}x${b}`);
  }
  const square = stats('engine', 3, 3), nine = stats('engine', 1, 9);
  assert.ok(square.power > nine.power && square.turn > nine.turn);
});
test('a longer cannon reaches further, a wider one hits harder', () => {
  for (const [w, h] of [[1, 4], [2, 3], [2, 4]]) {
    const is = gun('cannon', w, h), long = gun('cannon', w, h + 2), wide = gun('cannon', w + 2, h);
    assert.ok(long.range > is.range && damagePerSecond(wide) > damagePerSecond(long) * 1.2 && wide.damage > is.damage, `${w}x${h}`);
  }
  const s = gun('shotgun', 3, 3), narrow = gun('shotgun', 1, 3); assert.ok(s.kind === 'shell' && s.pellets === 12 && narrow.kind === 'shell' && narrow.pellets === 4 && narrow.spread < s.spread);
  assert.equal(sizeProblem({ symbol: 'shotgun', w: 1, h: 2 }), 'needs 1 by 3'); assert.ok(shipClass('frigate').largest.weapon >= 3, 'the smallest shotgun fits a frigate');
  assert.equal(partOf({ symbol: 'torpedo', w: 2, h: 4 }), 'quantum');
  const v = gun('missile', 3, 1); assert.ok(v.kind === 'rocket' && v.volley === 6);
});
test('length aims and speeds up, width adds amount', () => {
  const any = (symbol: SymbolId, w: number, h: number) => weaponOf({ symbol, w, h })!.spec as any;
  const shot = any('shotgun', 2, 3), long = any('shotgun', 2, 5), wide = any('shotgun', 4, 3), both = any('shotgun', 4, 6);
  assert.ok(long.spread < shot.spread && wide.spread > shot.spread && Math.abs(both.spread - shot.spread) < 1e-9);
  assert.ok(any('cannon', 2, 2).rate > any('cannon', 1, 2).rate && any('cannon', 1, 6).speed > any('cannon', 1, 4).speed);
  assert.ok(any('cannon', 1, 9).speed <= any('cannon', 1, 4).speed * 1.5 + 1e-9);
  assert.ok(any('laser', 3, 4).width > 0 && !any('laser', 1, 3).width);
  const rocket = any('rocket', 1, 3), big = any('rocket', 2, 3);
  assert.ok(big.blast > rocket.blast && big.speed < rocket.speed && any('rocket', 1, 5).speed > rocket.speed);
  assert.ok(any('torpedo', 2, 2).blast > any('torpedo', 1, 2).blast);
  assert.ok(any('area', 1, 6).range > any('area', 1, 4).range);
});
test('more squares widen webs, acid and bubbles', () => {
  const cloud = (w: number, h: number) => { const s = gun('area', w, h); return (s.kind === 'shell' || s.kind === 'rocket') && s.cloud ? s.cloud.radius : 0; };
  assert.ok(cloud(4, 2) > cloud(3, 2) && cloud(1, 5) > cloud(1, 4) && cloud(2, 4) > cloud(1, 4));
  const bubble = (k: number) => { const s = weaponOf({ symbol: 'area', w: k, h: k })!.spec; return s.kind === 'field' ? s.radius : 0; };
  assert.equal(bubble(2), 7); assert.ok(bubble(3) > 7 && bubble(3) < 14);
});
test('no weapon gets much more damage out of a square by being another size', () => {
  for (const symbol of ['cannon', 'shotgun', 'laser', 'rocket', 'missile', 'torpedo'] as const) for (let w = 1; w < 5; w++) for (let h = 1; h < 7; h++) {
    const b = { symbol, w, h }, base = partInfo(partOf(b)), [bw, bh] = base.sizes[0], g = weaponOf(b);
    if (!g || !base.weapon) continue;
    const each = damagePerSecond(g.spec) / (w * h), usual = damagePerSecond(base.weapon.spec) / (bw * bh);
    assert.ok(each > usual * 0.55 && each < usual * 1.45, `${symbol} ${w}x${h}: ${each.toFixed(1)}, usual ${usual.toFixed(1)}`);
  }
});
test('boosters have a largest size, and grow evenly up to it', () => {
  assert.ok(Math.abs(stats('reloader', 1, 2).rateBoost - 0.22) < 0.01);
  assert.equal(sizeProblem({ symbol: 'amplifier', w: 2, h: 3 }), 'can be 2 by 2 at most'); assert.equal(stats('amplifier', 3, 3).damageBoost, 0);
});
test('every size has a price, and more squares never cost less', () => {
  for (const symbol of SYMBOLS) if (symbol !== 'empty') for (let w = 1; w < 5; w++) for (let h = 1; h < 6; h++) {
    const p = blockPrice({ symbol, w, h }); assert.ok(p.metal > 0 && MATERIALS.every((m) => Number.isInteger(p[m])));
    if (partOf({ symbol, w, h }) === partOf({ symbol, w: w + 1, h })) assert.ok(blockPrice({ symbol, w: w + 1, h }).metal >= p.metal);
  }
});
test('a part on too small a field is pointed out', () => {
  const d = craft(B('area', 0, 0, 1, 1), B('cannon', 2, 0, 1, 2));
  assert.match(problems(d).map((p) => p.text).join(), /Pulsar needs 2 by 2. On this field it does nothing./);
});

test('torpedoes leave at full speed, and no damage sets a large one off', () => {
  const { w, a, b } = range(craft(B('torpedo', 0, 0, 1, 4)), 14);
  a.controls.fire = true; run(w, 0.1); a.controls.fire = false;
  assert.ok(Math.abs(Math.hypot(w.rockets[0].vx, w.rockets[0].vy) - 15) < 0.5);
  run(w, 1.5); assert.ok(b.armour < b.stats.armour);
  const big = range(craft(B('torpedo', 0, 0, 2, 4), B('tank', 2, 0, 2, 4)), 25); big.a.energy = 1e6; big.a.controls.fire = true; run(big.w, 0.05);
  big.w.rockets[0].hp -= 1e6; run(big.w, 0.1); assert.equal(big.w.rockets.length, 1);
});

test('ships of version 1 open as what they were', () => {
  const old = (...blocks: object[]) => parseDesign({ version: 1, name: 'Old', hull: [[[0, 0], [8, 0], [8, 8], [0, 8]]], blocks }).blocks;
  assert.deepEqual(old({ symbol: 'cannon', x: 0, y: 0, w: 2, h: 3, side: 'left' }, { symbol: 'cannon', x: 2, y: 0, w: 2, h: 3 }, { symbol: 'cannon', x: 4, y: 0, w: 1, h: 3, side: 'right' }).map((b) => b.symbol), ['shotgun', 'cannon', 'cannon']);
  assert.equal(old({ symbol: 'missile', x: 0, y: 0, w: 1, h: 3 })[0].symbol, 'rocket');
  // A range extender left one corner of its box to its neighbour.
  assert.deepEqual(old({ symbol: 'rangeExtender', x: 1, y: 0, w: 2, h: 3 }, { symbol: 'tank', x: 0, y: 0, w: 2, h: 1 }), [{ symbol: 'rangeExtender', x: 1, y: 1, w: 2, h: 2 }, { symbol: 'empty', x: 2, y: 0, w: 1, h: 1 }, { symbol: 'tank', x: 0, y: 0, w: 2, h: 1 }]);
  assert.deepEqual(old({ symbol: 'rangeExtender', x: 1, y: 0, w: 2, h: 3 }), [{ symbol: 'rangeExtender', x: 1, y: 0, w: 2, h: 3 }]);
});
test('the scanner knows the same smallest and largest sizes as the game', () => {
  const game = Object.fromEntries(SYMBOLS.filter((s) => s !== 'empty').map((s) => [s, Array.from({ length: 81 }, (_, i) => (sizeProblem({ symbol: s, w: (i % 9) + 1, h: Math.floor(i / 9) + 1 }) ? 0 : 1)).join('')]));
  assert.deepEqual(JSON.parse(readFileSync(new URL('../../server/tests/answers/fits.json', import.meta.url), 'utf8')), game, 'when sizes change on purpose, change shapes.py and answers/fits.json too');
});
