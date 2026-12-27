import test from 'node:test';
import assert from 'node:assert/strict';
import ship1 from '../src/ships/ship1.json' with { type: 'json' };
import ship2 from '../src/ships/ship2.json' with { type: 'json' };
import ship3 from '../src/ships/ship3.json' with { type: 'json' };
import { blockStats, shipStats, type ShipDesign } from '../src/sim/design.ts';
import { World } from '../src/sim/world.ts';
import { Pilot } from '../src/sim/ai.ts';
import { TUNING } from '../src/sim/tuning.ts';

const [one, two, three] = [ship1, ship2, ship3] as ShipDesign[];
const dt = 1 / 60;
const run = (w: World, seconds: number) => { for (let i = 0; i < seconds * 60; i++) w.step(dt); };
const count = (d: ShipDesign, type: string) => d.blocks.filter((b) => b.type === type).length;

test('block counts match the design doc', () => {
  assert.deepEqual(['rocket', 'reactor', 'tank', 'armour', 'speedEngine', 'turnEngine'].map((t) => count(one, t)), [6, 2, 4, 1, 6, 6]);
  assert.deepEqual(['pulsar', 'reactor', 'armouredTank', 'speedEngine'].map((t) => count(two, t)), [4, 4, 10, 2]);
  assert.deepEqual(['neutron', 'laser', 'shotgun', 'reactor', 'tank', 'energyShield', 'titanEngine'].map((t) => count(three, t)), [6, 3, 10, 10, 10, 7, 13]);
});

test('no two blocks overlap', () => {
  for (const d of [one, two, three]) for (const a of d.blocks) for (const b of d.blocks)
    assert.ok(a === b || a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y);
});

test('energy only recharges after a full second without firing', () => {
  const w = new World([[two], [one]]), s = w.ships[0];
  s.controls.fire = true; run(w, 3);
  const after = s.energy;
  assert.ok(Math.abs(after - (s.stats.energy - 3 * s.stats.fireCost - 4 * TUNING.pulsars[2].cost)) < 1.5, 'fires with no recharge at all');
  s.controls.fire = false; run(w, 0.95);
  assert.equal(s.energy, after);
  run(w, 1);
  assert.ok(s.energy > after + 50);
});

test('ship 1 empties its tanks in about 8 seconds', () => {
  const w = new World([[one], [two]]), s = w.ships[0];
  s.controls.fire = true; run(w, 10);
  assert.ok(s.energy < 8);
  assert.ok(Math.abs(s.stats.fireSeconds - 7.9) < 0.2);
});

test('rockets fly straight', () => {
  const w = new World([[one], [two]]), s = w.ships[0];
  w.ships[1].y = 45; s.y = 10;
  s.controls.fire = true; w.step(dt); s.controls.fire = false;
  const before = w.rockets.map((r) => r.heading);
  run(w, 0.5);
  assert.ok(before.length > 0);
  assert.deepEqual(w.rockets.map((r) => r.heading), before);
});

test('a full bubble blunts a salvo but does not cancel it', () => {
  const loss = [true, false].map((shield) => {
    const w = new World([[one], [two]]), [a, b] = w.ships;
    Object.assign(a, { x: 20, y: 25, heading: Math.PI / 2 }); Object.assign(b, { x: 40, y: 25, heading: 0 });
    b.controls.fire = shield; run(w, 2.2);
    a.controls.fire = true; run(w, 1.5);
    return b.stats.armour - b.armour;
  });
  assert.ok(loss[0] > 0 && loss[0] < loss[1] / 2, `lost ${loss}`);
});

test('a rocket explodes when it is shot down', () => {
  const w = new World([[one], [two]]), [a, b] = w.ships;
  Object.assign(a, { x: 20, y: 25, heading: Math.PI / 2 }); Object.assign(b, { x: 40, y: 25 });
  a.controls.fire = true; w.step(dt); a.controls.fire = false;
  assert.equal(w.rockets.length, 1);
  w.rockets[0].hp = 0; w.step(dt);
  assert.equal(w.rockets.length, 0);
  assert.equal(w.events.filter((e) => e.kind === 'blast').length, 1);
});

test('ship 2 carries four Mk2 pulsars', () => {
  assert.deepEqual(shipStats(two).pulsars.map((p) => p.spec), Array(4).fill(TUNING.pulsars[2]));
});

test('ship 1 is far quicker and more agile than ship 2', () => {
  const a = shipStats(one), b = shipStats(two);
  assert.ok(a.topSpeed > 3 * b.topSpeed && a.topTurn > 5 * b.topTurn);
});

test('the same seed always gives the same fight', () => {
  const fight = () => {
    const w = new World([[one], [two]], 7), p = [new Pilot(w, 0), new Pilot(w, 1)];
    for (let i = 0; i < 1800; i++) { w.ships.forEach((s, k) => { s.controls = p[k].think(dt); }); w.step(dt); }
    return JSON.stringify(w.ships.map((s) => [s.x, s.y, s.armour, s.energy]));
  };
  assert.equal(fight(), fight());
});

test('reactors gain half a point per square with every size, up to the 4x4', () => {
  const each = [1, 2, 3, 4].map((n) => blockStats({ type: 'reactor', x: 0, y: 0, w: n, h: n }).recharge / n ** 2);
  assert.deepEqual(each, [2, 2.5, 3, 3.5]);
});

test('ship 3 has mirrored shotguns at 70 to 110 degrees', () => {
  const angles = three.blocks.filter((b) => b.type === 'shotgun').map((b) => b.angle!).sort((a, b) => a - b);
  assert.deepEqual(angles, [-110, -100, -90, -80, -70, 70, 80, 90, 100, 110]);
  // Each points out of its own side of the hull.
  for (const g of shipStats(three).guns) if (g.side) assert.ok(Math.sign(g.x) === Math.sign(g.angle));
});

test('side guns only fire on the side where an enemy is', () => {
  const w = new World([[three], [two]]), [a, b] = w.ships;
  Object.assign(a, { x: 60, y: 50, heading: 0 }); Object.assign(b, { x: 76, y: 50 });
  a.controls.broadside = true; w.step(dt); run(w, 0.15);
  assert.ok(w.bullets.length > 0 && w.bullets.every((k) => k.x > a.x));
  b.x = 140; w.bullets = []; run(w, 1);
  assert.equal(w.bullets.length, 0);
});

test('shields take damage before armour, then grow back very slowly after a quiet spell', () => {
  const w = new World([[one], [three]]), [a, b] = w.ships;
  Object.assign(a, { x: 40, y: 50, heading: Math.PI / 2 }); Object.assign(b, { x: 60, y: 50 });
  a.controls.fire = true; run(w, 1.5); a.controls.fire = false; run(w, 1.5); w.rockets = [];
  assert.equal(b.armour, b.stats.armour);
  const hurt = b.shield; assert.ok(hurt < b.stats.shield);
  run(w, 1); assert.equal(b.shield, hurt);
  run(w, TUNING.shieldPause + 6); assert.ok(b.shield > hurt && b.shield < hurt + 20);
  assert.ok(b.stats.shield / b.stats.shieldGrowth > 120, 'a full repair takes minutes');
});

test('lasers stop at the first enemy and never hurt friends', () => {
  const w = new World([[three, two], [two]]), [a, friend, foe] = w.ships;
  // The friend sits right in the line of fire, the foe just behind it.
  const nose = 60 - a.stats.radius;
  Object.assign(a, { x: 60, y: 60, heading: 0 }); Object.assign(friend, { x: 60, y: nose - 3 }); Object.assign(foe, { x: 60, y: nose - 9 });
  a.controls.fire = true;
  let hits = 0;
  for (let i = 0; i < 12; i++) { w.step(dt); hits += w.events.filter((e) => e.kind === 'beam' && e.hit).length; }
  assert.ok(hits > 0 && foe.armour < foe.stats.armour);
  assert.equal(friend.armour, friend.stats.armour);
});

test('the strength order is ship 3, ship 1, ship 2', () => {
  const wins = (x: ShipDesign, foes: ShipDesign[]) => {
    let n = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const w = new World([[x], foes], seed), p = w.ships.map((s) => new Pilot(w, s.index));
      while (w.winner === null && w.time < 180) { w.ships.forEach((s, k) => { s.controls = p[k].think(dt); }); w.step(dt); }
      if (w.winner === 0) n++;
    }
    return n / 20;
  };
  assert.ok(wins(one, [two]) > 0.5);
  assert.ok(wins(three, [one, one, two]) > 0.9);
});

test('computer pilots attack instead of keeping out of reach', () => {
  // Shots fired by the first ship, over a few fights.
  const shots = (d: ShipDesign, foe: ShipDesign, fightsBack = true) => {
    let n = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const w = new World([[d], [foe]], seed), p = w.ships.map((s) => new Pilot(w, s.index));
      while (w.winner === null && w.time < 30) {
        w.ships.forEach((s, k) => { if (k === 0 || fightsBack) s.controls = p[k].think(dt); }); w.step(dt);
        n += w.events.filter((e) => (e.kind === 'shot' && e.team === 0) || e.kind === 'beam').length;
      }
    }
    return n / 6;
  };
  assert.ok(shots(one, three) >= 4, 'raiders shoot at a ship whose guns reach further');
  const short = craft(B('beam', 0, 0, 2, 2), B('reactor', 2, 0, 2, 2), B('speedEngine', 0, 2, 4, 2));
  assert.ok(shots(short, two, false) > 10, 'short weapons go through the bubbles');
});

test('a drawn ship without engines, power or weapons still makes a playable fight', () => {
  const odd = (...blocks: ShipDesign['blocks']): ShipDesign => ({ id: 'odd', name: 'Odd', role: '', hull: [[[0, 0], [3, 0], [3, 3], [0, 3]]], blocks });
  for (const d of [odd({ type: 'armour', x: 0, y: 0, w: 1, h: 1 }), odd({ type: 'reactor', x: 0, y: 0, w: 3, h: 3 }), odd({ type: 'laser', x: 0, y: 0, w: 1, h: 3 })]) {
    const w = new World([[d], [three]], 1), pilots = w.ships.map((s) => new Pilot(w, s.index));
    for (let i = 0; i < 60 * 60 && w.winner === null; i++) { w.ships.forEach((s, k) => { s.controls = pilots[k].think(dt); }); w.step(dt); }
    for (const s of w.ships) assert.ok([s.x, s.y, s.vx, s.vy, s.heading, s.energy, s.armour].every(Number.isFinite));
    assert.equal(w.winner, 1);
  }
});

// The numbers below come from Event Horizon's own data.
const B = (type: string, x: number, y: number, w: number, h: number, more = {}) => ({ type, x, y, w, h, ...more }) as ShipDesign['blocks'][number];
const tanks = B('tank', 0, 4, 4, 4);
const craft = (...blocks: ShipDesign['blocks']): ShipDesign => ({ id: 'test', name: 'Test', role: '', hull: [[[0, 0], [4, 0], [4, 8], [0, 8]]], blocks: [tanks, ...blocks] });
const target: ShipDesign = { ...craft(B('armour', 0, 0, 4, 4)), id: 'target' };
/** Both ships at rest, `gap` apart, the shooter facing the target. */
const range = (d: ShipDesign, gap: number, foe = target) => {
  const w = new World([[d], [foe]]), [a, b] = w.ships;
  Object.assign(a, { x: 30, y: 30, heading: Math.PI / 2 }); Object.assign(b, { x: 30 + gap, y: 30, heading: 0 });
  return { w, a, b };
};

test('new blocks have the original stats', () => {
  const s = (type: string, w: number, h: number) => blockStats(B(type, 0, 0, w, h));
  const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-9, `${a} is not ${b}`);
  near(s('reactiveArmour', 2, 2).armour, 100); near(s('reactiveArmour', 2, 2).drain, 20); near(s('reactiveArmour', 2, 2).mass, 0.4);
  near(s('energyShield', 1, 1).shield, 8); near(s('energyShield', 2, 2).shield, 40); near(s('energyShield', 3, 3).shield, 108); near(s('energyShield', 2, 2).mass, 0.16);
  near(s('shieldGenerator', 2, 2).shieldGrowth, 12); near(s('shieldGenerator', 2, 2).drain, 2); near(s('shieldGenerator', 2, 2).mass, 0.2);
  near(s('antimatter', 3, 3).recharge, 30); near(s('antimatter', 3, 3).mass, 0.5);
  near(s('acid', 3, 2).mass, 0.3);
});

test('boosters change every weapon and add up', () => {
  const pick = (...b: ShipDesign['blocks']) => shipStats(craft(B('pulse', 0, 0, 1, 2), B('beam', 2, 0, 2, 2), ...b)).guns;
  const [gun, beam] = pick(), [fast, still] = pick(B('reloader', 0, 2, 2, 2), B('reloader', 2, 2, 2, 2));
  assert.equal(fast.spec.rate, gun.spec.rate * 2); assert.equal(still.spec.rate, beam.spec.rate, 'a steady beam has no firing rate');
  const [strong] = pick(B('amplifier', 0, 2, 2, 2), B('rangeExtender', 2, 1, 2, 3));
  assert.ok(Math.abs(strong.spec.damage - gun.spec.damage * 1.5) < 1e-9 && Math.abs(strong.spec.cost - gun.spec.cost * 1.7) < 1e-9 && Math.abs(strong.spec.range - gun.spec.range * 1.2) < 1e-9);
});

test('guided rockets turn to hit a target off to the side, unguided ones miss', () => {
  const hit = (type: string, w: number, h: number) => {
    const { w: world, a, b } = range(craft(B(type, 0, 0, w, h)), 10);
    b.y += 7; a.controls.fire = true; world.step(dt); a.controls.fire = false; const shots = world.rockets.length;
    run(world, 2); return [shots, b.armour < b.stats.armour];
  };
  assert.deepEqual(hit('missile', 1, 2), [1, true]);
  assert.deepEqual(hit('missiles', 2, 1), [4, true]);
  assert.deepEqual(hit('rocket', 1, 3), [1, false]);
});

test('acid leaves a cloud that shields nearly ignore', () => {
  const { w, a, b } = range(craft(B('acid', 0, 0, 3, 2)), 10);
  a.controls.fire = true; w.step(dt); a.controls.fire = false; run(w, 6);
  assert.equal(w.clouds.length, 0);
  assert.ok(Math.abs(b.stats.armour - b.armour - 14) < 0.5, `7 a second for 2 seconds, not ${b.stats.armour - b.armour}`);
  const s = range(craft(B('acid', 0, 0, 3, 2)), 10, craft(B('energyShield', 0, 0, 4, 4)));
  s.a.controls.fire = true; s.w.step(dt); s.a.controls.fire = false; run(s.w, 6);
  assert.equal(s.b.armour, s.b.stats.armour); assert.ok(Math.abs(s.b.stats.shield - s.b.shield - 1.4) < 0.1);
});

test('a plasma web opens when fire is released, then hurts and slows', () => {
  const { w, a, b } = range(craft(B('plasmaWeb', 0, 0, 1, 4)), 30);
  a.controls.fire = true; run(w, 1); assert.equal(w.bullets.length, 1); assert.equal(w.clouds.length, 0);
  a.controls.fire = false; w.step(dt); assert.equal(w.bullets.length, 0); assert.equal(w.clouds.length, 1);
  Object.assign(b, { x: w.clouds[0].x, y: w.clouds[0].y, vx: 5 }); run(w, 1);
  assert.ok(b.vx < 2.5 && Math.abs(b.stats.armour - b.armour - 8) < 0.5);
});

test('lightning and the laser beam deal their original damage per second', () => {
  const loss = (gap: number, ...blocks: ShipDesign['blocks']) => { const { w, a, b } = range(craft(...blocks), gap); a.controls.fire = true; run(w, 2); return (b.stats.armour - b.armour) / 2; };
  assert.ok(Math.abs(loss(5, B('beam', 1, 0, 2, 2)) - 30) < 1);
  assert.ok(Math.abs(loss(4, B('lightning', 1, 0, 1, 1)) - 25) < 2);
});

test('a notched weapon fires sideways by itself, within 20 degrees, unless the hull covers it', () => {
  const shots = (bearing: number, more = {}) => {
    const { w, a, b } = range(craft(B('shotgun', 2, 0, 2, 3, { angle: 90, ...more })), 0);
    a.heading = 0; b.x = a.x + Math.cos(bearing) * 12; b.y = a.y + Math.sin(bearing) * 12;
    a.controls.broadside = true; run(w, 0.5); return w.bullets.length > 0 || b.armour < b.stats.armour;
  };
  assert.ok(shots(0)); assert.ok(shots(0.25)); assert.ok(!shots(1)); assert.ok(!shots(Math.PI)); assert.ok(!shots(0, { blocked: true }));
});

test('forward weapons swing 10 degrees at most', () => {
  const { w, a, b } = range(craft(B('neutron', 0, 0, 1, 4)), 14); b.y += 9; a.controls.fire = true; run(w, 0.5);
  assert.ok(Math.abs(a.gunAim[0]) <= Math.PI / 18 + 1e-9);
  b.y = 31; run(w, 0.5); assert.ok(Math.abs(a.gunAim[0]) < 0.15 && a.gunAim[0] !== 0);
});
