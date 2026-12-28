import test from 'node:test';
import assert from 'node:assert/strict';
import { CLASSIC_SHIPS, ENEMIES } from '../../src/core/content/index.ts';
import { QUIET_LIMIT, secondsToDraw } from '../../src/core/battle/goals.ts';
import { Pilot } from '../../src/core/battle/pilot.ts';
import { openCloud } from '../../src/core/battle/weapons/clouds.ts';
import { STEP, type BattleEvent } from '../../src/core/battle/types.ts';
import { WEAPONS } from '../../src/core/ship/weapons.ts';
import { TUNING } from '../../src/core/tuning.ts';
import { B, battle, craft, fight, range, run, ship, target } from './helpers.ts';

const [raider, fortress, charger] = ['raider', 'fortress', 'charger'].map((id) => CLASSIC_SHIPS.find((s) => s.id === id)!.design);
const near = (a: number, b: number, by: number, what = '') => assert.ok(Math.abs(a - b) <= by, `${what} ${a}, not ${b}`);

test('energy only recharges after a full second without firing', () => {
  const w = battle([fortress], [raider]), s = w.ships[0], cost = WEAPONS.pulsar.cost * 4;
  s.controls.fire = true; run(w, 3);
  const after = s.energy;
  near(after, s.stats.energy - 3 * cost - cost, 1.5, 'fires without any recharge');
  s.controls.fire = false; run(w, 0.95); assert.equal(s.energy, after);
  run(w, 1); assert.ok(s.energy > after + 50);
});

test('rockets fly straight, and explode when shot down', () => {
  const w = battle([raider], [fortress]), s = w.ships[0];
  w.ships[1].y = 45; s.y = 10;
  s.controls.fire = true; w.step(STEP); s.controls.fire = false;
  const before = w.rockets.map((r) => r.heading);
  run(w, 0.5);
  assert.ok(before.length > 0); assert.deepEqual(w.rockets.map((r) => r.heading), before);
  w.rockets[0].hp = 0; w.step(STEP);
  assert.equal(w.rockets.length, before.length - 1);
  assert.equal(w.events.filter((e) => e.kind === 'blast').length, 1);
});

test('a full bubble blunts a salvo but does not cancel it', () => {
  const [open, inside] = [false, true].map((bubble) => {
    const w = battle([raider], [fortress]), [a, b] = w.ships;
    Object.assign(a, { x: 20, y: 25, heading: Math.PI / 2 }); Object.assign(b, { x: 40, y: 25, heading: 0 });
    b.controls.fire = bubble; run(w, 2.2); a.controls.fire = true; run(w, 1.5);
    return b.stats.armour - b.armour;
  });
  assert.ok(inside > 0 && inside < open / 2, `lost ${inside} and ${open}`);
});

test('a bubble outlives the button by two seconds and shrinks away in the last one', () => {
  const { w, a } = range(craft(B('area', 1, 0, 2, 2)), 40), size = () => a.bubble[0], cost = WEAPONS.pulsar.cost;
  const hold = (on: boolean, seconds: number) => { a.controls.fire = on; run(w, seconds); };
  hold(true, 1); near(size(), 0.5, 0.02, 'half grown');
  hold(false, 0.5); near(size(), 0.75, 0.02, 'still growing');
  hold(false, 1); near(size(), 0.5, 0.03, 'shrinking');
  const energy = a.energy;
  hold(true, 0.5); near(size(), 0.75, 0.03, 'growing again'); near(energy - a.energy, cost / 2, 0.2, 'only the running cost');
  hold(true, 1); assert.equal(size(), 1);
  hold(false, 0.95); assert.equal(size(), 1);
  hold(false, 0.55); near(size(), 0.5, 0.03, 'last second');
  hold(false, 0.55); assert.equal(size(), 0);
  a.energy = cost + 0.5; a.stats.recharge = 0; hold(true, 1); assert.ok(size() > 0);
  hold(true, 1.7); assert.equal(size(), 0, 'dry tanks count as released');
});

test('side guns fire by themselves, only within 20 degrees, and only when told to', () => {
  const shots = (bearing: number, on = true) => {
    const { w, a, b } = range(craft(B('shotgun', 2, 0, 2, 3, { side: 'right' }), B('aimingUnit', 1, 0, 1, 2)), 0);
    a.heading = 0; b.x = a.x + Math.cos(bearing) * 12; b.y = a.y + Math.sin(bearing) * 12;
    a.controls.broadside = on; run(w, 0.3); return w.shells.length > 0;
  };
  assert.ok(shots(0)); assert.ok(shots(0.25)); assert.ok(!shots(1)); assert.ok(!shots(Math.PI)); assert.ok(!shots(0, false));
});

test('side guns stop while energy is low, so that the tanks can refill', () => {
  const sides = [B('shotgun', 2, 0, 2, 3, { side: 'right' }), B('aimingUnit', 1, 0, 1, 2), B('reactor', 0, 3, 3, 1)];
  const hold = (d: ReturnType<typeof craft>, energy: number, seconds: number) => {
    const { w, a } = range(d, 0), foe = w.ships[1]; let shots = 0;
    a.heading = 0; foe.x = a.x + 12; foe.y = a.y; a.energy = energy; foe.armour = foe.stats.armour = 1e6; w.step(STEP); a.controls.broadside = true;
    for (let i = 0; i < seconds * 60; i++) { w.step(STEP); shots += w.events.filter((e) => e.kind === 'fired').length; }
    return { shots, share: a.energy / a.stats.energy, rest: a.sideRest };
  };
  const mixed = craft(...sides, B('cannon', 0, 0, 1, 2)), full = battle([mixed], [target]).ships[0].stats.energy;
  const low = hold(mixed, full * 0.2, 3);
  assert.ok(low.rest && low.shots === 0 && low.share > 0.2, `${low.shots} shots, ${low.share} left`);
  assert.ok(hold(mixed, full, 2).shots > 2);
  // Over a long time it neither gets stuck nor stops for good.
  const long = hold(mixed, full * 0.2, 120); assert.ok(long.shots > 5);
  // Without front weapons nothing has to be kept.
  assert.ok(hold(craft(...sides), full * 0.2 + 1, 0.5).shots > 0);
});

test('rockets fired while gliding sideways still hit', () => {
  const { w, a, b } = range(craft(B('rocket', 0, 0, 1, 3)), 14);
  a.vy = 7; a.controls.fire = true; w.step(STEP); a.controls.fire = false; run(w, 1.5);
  assert.ok(b.armour < b.stats.armour);
});

test('forward weapons swing 10 degrees at most', () => {
  const { w, a, b } = range(craft(B('cannon', 0, 0, 1, 4)), 14);
  b.y += 9; a.controls.fire = true; run(w, 0.5); assert.ok(Math.abs(a.swung[0]) <= Math.PI / 18 + 1e-9);
  b.y = 31; run(w, 0.5); assert.ok(Math.abs(a.swung[0]) < 0.15 && a.swung[0] !== 0);
});

test('shields take damage before armour, then grow back very slowly after a quiet spell', () => {
  const w = battle([raider], [charger]), [a, b] = w.ships;
  Object.assign(a, { x: 40, y: 50, heading: Math.PI / 2 }); Object.assign(b, { x: 60, y: 50 });
  a.controls.fire = true; run(w, 1.5); a.controls.fire = false; run(w, 1.5); w.rockets = [];
  const hurt = b.shield;
  assert.equal(b.armour, b.stats.armour); assert.ok(hurt < b.stats.shield);
  run(w, 1); assert.equal(b.shield, hurt);
  run(w, TUNING.shieldPause + 6); assert.ok(b.shield > hurt && b.shield < hurt + 20);
});

test('lasers stop at the first enemy and never hurt friends', () => {
  const w = battle([charger, fortress], [fortress]), [a, friend, foe] = w.ships, nose = 60 - a.stats.radius;
  Object.assign(a, { x: 60, y: 60, heading: 0 }); Object.assign(friend, { x: 60, y: nose - 3 }); Object.assign(foe, { x: 60, y: nose - 9 });
  a.controls.fire = true;
  let hits = 0;
  for (let i = 0; i < 12; i++) { w.step(STEP); hits += w.events.filter((e) => e.kind === 'beam' && e.hit && e.target === 2).length; }
  assert.ok(hits > 0 && foe.armour < foe.stats.armour);
  assert.equal(friend.armour, friend.stats.armour);
});

test('guided rockets turn to hit a target off to the side, unguided ones miss', () => {
  const hit = (d: ReturnType<typeof craft>) => {
    const { w, a, b } = range(d, 10); b.y += 7;
    a.controls.fire = true; w.step(STEP); a.controls.fire = false; const shots = w.rockets.length;
    run(w, 2); return [shots, b.armour < b.stats.armour];
  };
  assert.deepEqual(hit(craft(B('missile', 0, 0, 1, 2))), [1, true]);
  assert.deepEqual(hit(craft(B('missile', 0, 0, 2, 1))), [4, true]);
  assert.deepEqual(hit(craft(B('rocket', 0, 0, 1, 3))), [1, false]);
});

test('acid leaves a cloud that shields nearly ignore', () => {
  const once = (foe = target) => { const r = range(craft(B('area', 0, 0, 3, 2)), 10, foe); r.a.controls.fire = true; r.w.step(STEP); r.a.controls.fire = false; run(r.w, 6); return r; };
  const bare = once(), shielded = once(craft(B('energyShield', 0, 0, 4, 4)));
  assert.equal(bare.w.clouds.length, 0);
  near(bare.b.stats.armour - bare.b.armour, 14, 0.5, '7 a second for 2 seconds');
  assert.equal(shielded.b.armour, shielded.b.stats.armour); near(shielded.b.stats.shield - shielded.b.shield, 1.4, 0.1);
});

test('a web stays closed while fire is held, one per launcher, then hurts and slows', () => {
  const { w, a, b } = range(craft(B('area', 0, 0, 1, 4)), 30);
  a.controls.fire = true; run(w, 1); assert.deepEqual([w.shells.length, w.shells[0].web, w.clouds.length], [1, true, 0]);
  a.controls.fire = false; w.step(STEP); assert.deepEqual([w.shells.length, w.clouds.length], [0, 1]);
  assert.ok(w.events.some((e) => e.kind === 'opened' && e.cloud === w.clouds[0].id));
  Object.assign(b, { x: w.clouds[0].x, y: w.clouds[0].y, vx: 5 }); run(w, 1);
  assert.ok(b.vx < 2.5); near(b.stats.armour - b.armour, 8, 0.5);
});

test('a web sets off enemy rockets at its edge, and lets its own side through', () => {
  const lost = (team: 0 | 1) => {
    const { w, b } = range(craft(B('rocket', 0, 0, 1, 3)), 14), spec = WEAPONS.plasmaWeb.cloud;
    openCloud(w, spec, team, 'electricity', 37, 30); w.clouds[0].radius = 2;
    w.ships[0].controls.fire = true; w.step(STEP); w.ships[0].controls.fire = false;
    let blasts = 0, x = 0;
    for (let i = 0; i < 120; i++) { w.step(STEP); for (const e of w.events) if (e.kind === 'blast') { blasts++; x = e.x; } }
    return { blasts, x, hurt: b.armour < b.stats.armour };
  };
  const theirs = lost(1), ours = lost(0);
  assert.equal(theirs.blasts, 1); assert.ok(theirs.x < 37 && !theirs.hurt, `went off at ${theirs.x}`);
  assert.ok(ours.hurt);
});

test('lightning and the laser beam deal their damage per second', () => {
  const loss = (gap: number, d: ReturnType<typeof craft>) => { const { w, a, b } = range(d, gap); a.controls.fire = true; run(w, 2); return (b.stats.armour - b.armour) / 2; };
  near(loss(5, craft(B('laser', 1, 0, 2, 2))), 30, 1); near(loss(4, craft(B('laser', 1, 0, 1, 1))), 25, 2);
});

test('events and states say exactly what the contract promises', () => {
  const seen = new Set<BattleEvent['kind']>(), ids = new Map<number, unknown>();
  for (const [l, r] of [[[charger], [raider, ENEMIES.protractor.design, ENEMIES.compass.design]], [[raider], [fortress]], [[fortress], [charger]], [[CLASSIC_SHIPS.find((s) => s.id === 'lantern')!.design], [fortress]]]) fight(battle(l, r), 60, (w) => {
    for (const e of w.events) {
      seen.add(e.kind);
      if ('ship' in e && e.ship !== null) assert.ok(w.ships[e.ship]);
      if (e.kind === 'fired' || e.kind === 'beam') {
        const m = w.ships[e.ship].stats.mounts[e.mount], kinds = e.kind === 'beam' ? ['beam'] : ['rocket', 'shell'];
        assert.ok(kinds.includes(m.spec.kind));
      }
      if (e.kind === 'hurt') assert.ok(e.damage > 0 && Math.hypot(e.local.x, e.local.y) <= w.ships[e.ship].stats.radius + 1e-6, 'damage lands on the ship');
    }
    if (l[0] !== charger) return;
    for (const thing of [...w.rockets, ...w.shells, ...w.clouds]) { const known = ids.get(thing.id); assert.ok(!known || known === thing); ids.set(thing.id, thing); }
  });
  assert.deepEqual([...seen].sort(), ['beam', 'blast', 'crash', 'destroyed', 'fired', 'hurt', 'impact', 'opened', 'shieldHit']);
});

test('a minute without progress is a draw, and wearing down a shield is progress', () => {
  const idle = battle([target], [target]); run(idle, QUIET_LIMIT / 2);
  near(secondsToDraw(idle), QUIET_LIMIT / 2, 0.1); assert.equal(idle.winner, null);
  run(idle, QUIET_LIMIT / 2 + 0.1); assert.equal(idle.winner, -1);

  const shielded = craft(B('energyShield', 0, 0, 4, 4)), slow = battle([target], [shielded]), foe = slow.ships[1]; foe.stats.shieldGrowth = 0;
  for (let i = 0; i < 9; i++) { run(slow, 20); foe.shield -= 3; } // three times as long as the limit, and armour never touched
  assert.equal(foe.armour, foe.stats.armour); assert.equal(slow.winner, null);

  // A shield that always grows back to where it was goes nowhere.
  const stuck = battle([target], [shielded]), s = stuck.ships[1];
  for (let i = 0; i < 9 && stuck.winner === null; i++) { s.shield = s.stats.shield - 10; run(stuck, 10); s.shield = s.stats.shield; }
  assert.equal(stuck.winner, -1);
});

test('the result stands once there is one', () => {
  const w = battle([raider], [target]);
  w.ships[1].armour = 0; w.step(STEP); assert.equal(w.winner, 0);
  w.ships[0].armour = 0; w.step(STEP); assert.equal(w.winner, 0);
});

test('the same seed always gives the same fight, another seed another one', () => {
  const log = (seed: number) => { const w = fight(battle([charger, fortress], [raider, ENEMIES.protractor.design, ENEMIES.setSquare.design], seed), 20); return JSON.stringify([w.time, w.ships.map((s) => [s.x, s.y, s.heading, s.armour, s.energy, s.shield]), w.shells.length, w.rockets.length]); };
  assert.equal(log(7), log(7)); assert.notEqual(log(7), log(8));
});

test('raider beats fortress, and charger beats groups', () => {
  const wins = (l: typeof raider, r: (typeof raider)[], n: number) => { let k = 0; for (let seed = 1; seed <= n; seed++) if (fight(battle([l], r, seed)).winner === 0) k++; return k / n; };
  assert.ok(wins(raider, [fortress], 40) > 0.55);
  assert.ok(wins(charger, [raider, raider, fortress], 12) > 0.9);
});

test('computer pilots pass and circle each other instead of ramming, and their fights end', () => {
  let near = 0, all = 0;
  for (const d of [...CLASSIC_SHIPS.map((s) => s.design), ENEMIES.setSquare.design, ENEMIES.longRuler.design]) for (let seed = 1; seed <= 3; seed++) {
    const w = fight(battle([d], [d], seed), 120, ({ ships: [a, b] }) => { all++; if (d !== fortress && Math.hypot(a.x - b.x, a.y - b.y) < a.stats.radius + b.stats.radius) near++; });
    assert.notEqual(w.winner, null, `${d.name} goes on forever`);
  }
  assert.ok(near / all < 0.06, `${((100 * near) / all).toFixed(1)}% of the time in contact`);
});

test('computer pilots attack instead of keeping out of reach', () => {
  let shots = 0;
  for (let seed = 1; seed <= 6; seed++) fight(battle([raider], [charger], seed), 30, (w) => { shots += w.events.filter((e) => e.kind === 'fired' && e.ship === 0).length; });
  assert.ok(shots / 6 >= 4, `${shots / 6} shots a fight`);
});

const row = (n: number, make: (x: number, y: number) => ReturnType<typeof B>) => ship([25, 20], ...Array.from({ length: n }, (_, i) => make(i % 25, Math.floor(i / 25))));
const ODD = {
  'a single block of armour': ship([3, 3], B('armour', 0, 0, 1, 1)), 'only a reactor': ship([3, 3], B('reactor', 0, 0, 3, 3)), 'a laser without power': ship([3, 3], B('laser', 0, 0, 1, 3)),
  'only an engine': ship([3, 3], B('engine', 0, 0, 3, 3)), 'more drain than power': ship([5, 4], B('reactiveArmour', 0, 0, 4, 4), B('cannon', 4, 0, 1, 2)),
  '500 blocks': row(500, (x, y) => B(y % 4 ? (y % 4 > 1 ? 'reactor' : 'tank') : x % 2 ? 'cannon' : 'engine', x, y, 1, 1)), '500 boosters': row(500, (x, y) => (y ? B(x % 2 ? 'amplifier' : 'reloader', x, y, 1, 1) : B(x % 2 ? 'laser' : 'cannon', x, y, 1, 1))),
  'a hull that crosses itself': { ...ship([4, 4], B('missile', 1, 1, 1, 2)), hull: [[[0, 0], [4, 4], [4, 0], [0, 4]]] as [number, number][][] }, 'a flat hull': { ...ship([4, 4], B('engine', 0, 0, 1, 1)), hull: [[[0, 0], [2, 2], [4, 4]]] as [number, number][][] },
  'blocks far outside the hull': ship([2, 2], B('engine', 60, 60, 2, 2), B('rocket', 0, 0, 1, 2)), 'an enormous hull': ship([80, 80], B('engine', 40, 70, 2, 2), B('missile', 40, 1, 2, 1), B('tank', 40, 40, 4, 4)),
};
for (const [name, d] of Object.entries(ODD)) test(`${name} makes a fight without nonsense`, () => {
  for (const foe of [charger, d]) {
    const w = fight(battle([d], [foe]), foe === d ? 8 : 20, (w) => { for (const s of w.ships) for (const v of [s.x, s.y, s.vx, s.vy, s.heading, s.spin, s.energy, s.armour, s.shield]) if (!Number.isFinite(v)) assert.fail(`not a number after ${w.time} seconds`); });
    for (const t of [...w.rockets, ...w.shells]) assert.ok(Number.isFinite(t.x) && Number.isFinite(t.y));
  }
});
test('a weak ship hit very hard slows down instead of being flung to infinity', () => {
  const w = battle([ship([12, 12], B('engine', 5, 11, 2, 1), B('armour', 0, 0, 4, 4))], [target]), s = w.ships[0];
  Object.assign(s.stats, { accel: 0.05, topSpeed: 0.0675 }); Object.assign(s, { vx: 400, vy: -300 }); s.controls.thrust = 1;
  for (let i = 0; i < 600; i++) { w.step(STEP); assert.ok(Math.hypot(s.vx, s.vy) <= 501); }
});
test('ships on top of each other, and empty sides, are no problem', () => {
  const w = battle([raider], [fortress]), [a, b] = w.ships; Object.assign(a, { x: 30, y: 30 }); Object.assign(b, { x: 30, y: 30 });
  fight(w, 5); assert.ok(Number.isFinite(a.x) && Number.isFinite(b.x) && Math.hypot(a.x - b.x, a.y - b.y) > 1);
  assert.equal(battle([], [raider]).winner, 1); assert.equal(battle([], []).winner, -1);
});

/** Frigates of the same recipe, apart from where their guns point. */
const sideShip = ship([6, 8], B('cannon', 0, 1, 1, 3, { side: 'left' }), B('cannon', 5, 1, 1, 3, { side: 'right' }), B('reactor', 1, 1, 2, 2), B('reactor', 3, 1, 2, 2), B('tank', 1, 3, 2, 2), B('tank', 3, 3, 2, 2), B('engine', 0, 7, 2, 1), B('engine', 4, 7, 2, 1), B('engine', 2, 6, 1, 2), B('engine', 3, 6, 1, 2));
test('computer pilots keep side guns on a slow enemy', () => {
  let hits = 0, time = 0;
  for (let seed = 1; seed <= 6; seed++) { const w = fight(battle([sideShip], [target], seed), 40, (w) => { hits += w.events.filter((e) => e.kind === 'impact' && e.ship === 1).length; }); time += w.time; }
  assert.ok(hits / time > 0.6, `${(hits / time).toFixed(2)} hits a second`);
});
test('thinking ahead stays quick enough for phones, even with sixteen ships', () => {
  const w = battle(Array(8).fill(raider), Array(8).fill(raider)), pilots = w.ships.map((_, i) => new Pilot(w, i));
  let spent = 0, frames = 0;
  for (; frames < 600 && w.winner === null; frames++) { const t = performance.now(); w.ships.forEach((s, i) => { s.controls = pilots[i].think(STEP); }); spent += performance.now() - t; w.step(STEP); }
  assert.ok(spent / frames < (process.env.CI ? 16 : 4), `${(spent / frames).toFixed(2)} ms a frame`);
});
