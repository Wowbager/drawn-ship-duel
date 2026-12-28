/** What projectiles do to each other: physical ones collide with everything, energy ones only with physical ones. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { STEP, type BattleEvent, type RocketState } from '../../src/core/battle/types.ts';
import type { World } from '../../src/core/battle/world.ts';
import { collide } from '../../src/core/battle/weapons/projectiles.ts';
import { openCloud } from '../../src/core/battle/weapons/clouds.ts';
import { weaponOf, type PartId, partOf } from '../../src/core/ship/parts.ts';
import type { Block } from '../../src/core/ship/design.ts';
import { WEAPONS, type RocketSpec } from '../../src/core/ship/weapons.ts';
import { B, craft, range } from './helpers.ts';

const SIZES = [[1, 2], [1, 3], [1, 4], [2, 3], [2, 4]] as const, torpedo = (w: number, h: number) => B('torpedo', 0, 0, w, h), missile = B('missile', 0, 0, 1, 2);
/** Something of the right-hand side in the air, flying left unless told otherwise. */
function launch(w: World, b: Block, x: number, y: number, more: Partial<RocketState> = {}): RocketState {
  const spec = weaponOf(b)!.spec as RocketSpec, r: RocketState = { id: w.newId(), team: 1, part: partOf(b) as PartId, body: spec.body, x, y, heading: -Math.PI / 2, vx: -spec.speed, vy: 0, hp: spec.hp, life: 9, spec, ...more };
  w.rockets.push(r);
  return r;
}
const steps = (w: World, n: number) => { let blasts = 0; for (let i = 0; i < n; i++) { w.step(STEP); blasts += w.events.filter((e) => e.kind === 'blast').length; } return blasts; };
/** Whether what comes at a ship with this weapon, firing all the time, is still whole after flying `seconds`. */
function passes(weapon: Block, b: Block, x: number, seconds: number) {
  const { w, a } = range(craft(weapon), 60), r = launch(w, b, x, 30, { heading: 0, vx: 0, vy: 0 });
  // Held in place in front of the ship, so that nothing but the weapon can set it off.
  a.controls.fire = true; a.energy = 1e6;
  for (let i = 0; i < seconds / STEP; i++) { r.x = x; r.y = 30; r.vx = r.vy = 0; w.step(STEP); if (!w.rockets.includes(r)) return false; }
  return true;
}

test('cannon and shotgun shots fly through torpedoes, and still hit rockets', () => {
  for (const gun of [B('cannon', 0, 0, 1, 2), B('shotgun', 0, 0, 2, 3)]) {
    for (const [w, h] of SIZES) assert.ok(passes(gun, torpedo(w, h), 38, 2), `${gun.symbol} against ${w}x${h}`);
    assert.ok(!passes(gun, missile, 38, 2), gun.symbol);
  }
});
test('bubbles and webs leave torpedoes alone, and still set off rockets', () => {
  const inWeb = (b: Block) => { const { w } = range(craft(), 60), r = launch(w, b, 45, 30); openCloud(w, WEAPONS.plasmaWeb.cloud, 0, 'electricity', 45, 30); steps(w, 2); return w.rockets.includes(r); };
  for (const [w, h] of SIZES) { assert.ok(passes(B('area', 1, 0, 2, 2), torpedo(w, h), 36, 3), `${w}x${h}`); assert.ok(inWeb(torpedo(w, h)), `${w}x${h}`); }
  assert.ok(!passes(B('area', 1, 0, 2, 2), missile, 36, 3)); assert.ok(!inWeb(missile));
});
test('lasers and lightning pass through torpedoes, and still hit rockets', () => {
  for (const [lw, lh] of [[1, 1], [1, 3], [2, 2]]) {
    const laser = B('laser', 0, 0, lw, lh);
    for (const [w, h] of SIZES) assert.ok(passes(laser, torpedo(w, h), 34, 2), `${lw}x${lh} against ${w}x${h}`);
    assert.ok(!passes(laser, missile, 34, 2), `${lw}x${lh}`);
  }
});
test('an enemy rocket or missile and a torpedo set each other off, however fast they are', () => {
  for (const [w, h] of SIZES) for (const b of [missile, B('rocket', 0, 0, 1, 3)]) for (const shift of [0, 0.25, 0.5, 0.75]) {
    const { w: world } = range(craft(), 60);
    launch(world, torpedo(w, h), 50 + shift, 30);
    const spec = weaponOf(b)!.spec as RocketSpec;
    launch(world, b, 45, 30, { team: 0, heading: Math.PI / 2, vx: spec.speed });
    assert.equal(steps(world, 40), 2, `${b.symbol} against ${w}x${h}`); assert.equal(world.rockets.length, 0);
  }
});
test('torpedoes pass their own side’s missiles and enemy torpedoes', () => {
  for (const [b, team] of [[missile, 1], [torpedo(1, 4), 0]] as const) {
    const { w } = range(craft(), 60);
    launch(w, torpedo(1, 4), 47, 30); launch(w, b, 45, 30, { team, heading: Math.PI / 2, vx: 15 });
    assert.equal(steps(w, 12), 0); assert.equal(w.rockets.length, 2);
  }
});
test('a torpedo goes off as a shockwave, a rocket and a missile as a fireball', () => {
  for (const [b, body] of [...SIZES.map(([w, h]) => [torpedo(w, h), 'energy'] as const), [missile, 'physical'], [B('rocket', 0, 0, 1, 3), 'physical']] as const) {
    const { w } = range(craft(), 60), r = launch(w, b, 45, 30, { life: STEP / 2 }), blasts: BattleEvent[] = [];
    for (let i = 0; i < 3; i++) { w.step(STEP); blasts.push(...w.events.filter((e) => e.kind === 'blast')); }
    assert.equal(blasts.length, 1); assert.ok(blasts[0].kind === 'blast' && blasts[0].body === body && blasts[0].radius === (r.spec as RocketSpec).blast, `${b.symbol} ${b.w}x${b.h}`);
  }
});

test('every projectile is physical or energy, and only two energy ones pass through each other', () => {
  const bodies = Object.entries(WEAPONS).flatMap(([id, s]) => ('body' in s ? [[id, s.body] as const] : []));
  assert.deepEqual(bodies.filter(([, b]) => b === 'physical').map(([id]) => id), ['lightRocket', 'heavyRocket', 'missile', 'missileVolley', 'acidRocket']);
  for (const a of ['physical', 'energy'] as const) for (const b of ['physical', 'energy'] as const) {
    assert.equal(collide({ team: 0, body: a }, { team: 1, body: b }), a === 'physical' || b === 'physical');
    assert.ok(!collide({ team: 0, body: a }, { team: 0, body: b }));
  }
});
test('enemy rockets and missiles blow each other up, and friends fly on', () => {
  const rocket = B('rocket', 0, 0, 1, 3);
  for (const [a, b] of [[missile, missile], [missile, rocket], [rocket, rocket]]) for (const shift of [0, 0.25, 0.5, 0.75]) for (const team of [0, 1] as const) {
    const { w } = range(craft(), 60), spec = weaponOf(b)!.spec as RocketSpec;
    launch(w, a, 50 + shift, 30, { spec: { ...(weaponOf(a)!.spec as RocketSpec), turn: undefined } }); launch(w, b, 45, 30, { team, heading: Math.PI / 2, vx: spec.speed, spec: { ...spec, turn: undefined } });
    assert.equal(steps(w, 12), team ? 0 : 2); assert.equal(w.rockets.length, team ? 2 : 0);
  }
});
test('an explosion sets off enemy rockets near it, but neither friends nor torpedoes', () => {
  for (const by of [missile, torpedo(1, 4)]) {
    const { w } = range(craft(), 60), still = { vx: 0, vy: 0, life: 9 };
    launch(w, by, 45, 30, { ...still, team: 0, hp: 0 });
    const foe = launch(w, missile, 45, 31, still), friend = launch(w, missile, 45, 29.5, { ...still, team: 0 }), ball = launch(w, torpedo(1, 4), 46, 30, still), far = launch(w, missile, 45, 40, still);
    w.step(STEP); w.step(STEP);
    assert.ok(!w.rockets.includes(foe)); assert.ok(w.rockets.includes(ball)); assert.ok(w.rockets.includes(far));
    // The one that was set off is an enemy of `friend`, so its own explosion reaches it: a chain.
    assert.ok(!w.rockets.includes(friend));
  }
});
test('acid eats away at enemy rockets and leaves torpedoes alone', () => {
  const { w } = range(craft(), 60), still = { vx: 0, vy: 0 }, spec = { ...(weaponOf(missile)!.spec as RocketSpec), speed: 0 };
  const m = launch(w, missile, 45, 30, { ...still, spec }), t = launch(w, torpedo(1, 4), 45, 30, { ...still, spec: { ...(weaponOf(torpedo(1, 4))!.spec as RocketSpec), speed: 0 } });
  openCloud(w, WEAPONS.acidRocket.cloud, 0, 'acid', 45, 30);
  steps(w, 5); assert.ok(m.hp < spec.hp && m.hp > 0); steps(w, 20); assert.ok(!w.rockets.includes(m)); assert.ok(w.rockets.includes(t));
});
test('a shot that hits a missile is used up, and one that passes a torpedo is not', () => {
  for (const [b, left] of [[missile, 0], [torpedo(1, 4), 1]] as const) {
    const { w, a } = range(craft(B('cannon', 0, 0, 1, 2)), 60);
    a.controls.fire = true; for (let i = 0; i < 30 && !w.shells.length; i++) w.step(STEP); a.controls.fire = false;
    const s = w.shells[0]; launch(w, b, s.x + s.vx * 0.05, s.y + s.vy * 0.05, { vx: 0, vy: 0 });
    steps(w, 6); assert.equal(w.shells.length, left, b.symbol);
  }
});
