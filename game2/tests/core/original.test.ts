// Everything that is meant to match Event Horizon, checked against its published data (github.com/PavelZinchenko/event-horizon-main, read 24 December 2026).
// Differences on purpose are listed in docs/differences.md.
import test from 'node:test';
import assert from 'node:assert/strict';
import type { Block, SymbolId } from '../../src/core/ship/design.ts';
import { blockStats, weaponOf, type PartStats } from '../../src/core/ship/parts.ts';
import { TUNING } from '../../src/core/tuning.ts';

const block = (symbol: SymbolId, w: number, h: number, more: Partial<Block> = {}): Block => ({ symbol, x: 0, y: 0, w, h, ...more });
/** Totals per block, weight in the original's units. */
const SYSTEMS: [name: string, symbol: SymbolId, w: number, h: number, Partial<PartStats>][] = [
  ['NuclearReactor S', 'reactor', 1, 1, { recharge: 2, mass: 50 }], ['NuclearReactor M', 'reactor', 2, 2, { recharge: 10, mass: 200 }], ['NuclearReactor L', 'reactor', 3, 3, { recharge: 27, mass: 450 }],
  ['AntiMatterReactor', 'antimatter', 3, 3, { recharge: 30, mass: 500 }],
  ['FuelCell S', 'tank', 1, 1, { energy: 5, mass: 20 }], ['FuelCell M', 'tank', 2, 2, { energy: 24, mass: 80 }], ['FuelCell L', 'tank', 3, 3, { energy: 63, mass: 180 }],
  ['ArmoredFuelCell S', 'armouredTank', 1, 1, { energy: 5, armour: 4, mass: 80 }], ['ArmoredFuelCell M', 'armouredTank', 2, 2, { energy: 24, armour: 20, mass: 320 }], ['ArmoredFuelCell L', 'armouredTank', 3, 3, { energy: 63, armour: 54, mass: 720 }],
  ['TitaniumArmor S', 'armour', 1, 1, { armour: 8, mass: 100 }], ['TitaniumArmor M', 'armour', 2, 2, { armour: 40, mass: 400 }], ['TitaniumArmor L', 'armour', 3, 3, { armour: 108, mass: 900 }],
  ['ReactiveArmor S', 'reactiveArmour', 1, 1, { armour: 20, drain: 5, mass: 100 }], ['ReactiveArmor M', 'reactiveArmour', 2, 2, { armour: 100, drain: 20, mass: 400 }], ['ReactiveArmor L', 'reactiveArmour', 3, 3, { armour: 270, drain: 45, mass: 900 }],
  ['ShieldCapacitor S', 'energyShield', 1, 1, { shield: 8, drain: 0.5, mass: 40 }], ['ShieldCapacitor M', 'energyShield', 2, 2, { shield: 40, drain: 2, mass: 160 }], ['ShieldCapacitor L', 'energyShield', 3, 3, { shield: 108, drain: 4.5, mass: 360 }],
  ['ShieldGenerator S', 'shieldGenerator', 1, 1, { shieldGrowth: 2, drain: 0.5, mass: 50 }], ['ShieldGenerator M', 'shieldGenerator', 2, 2, { shieldGrowth: 12, drain: 2, mass: 200 }], ['ShieldGenerator L', 'shieldGenerator', 3, 3, { shieldGrowth: 36, drain: 4.5, mass: 450 }],
  ['FusionDrive S', 'engine', 1, 1, { power: 1, turn: 1, drain: 1, mass: 25 }], ['FusionDrive M', 'engine', 1, 2, { power: 3, turn: 1, drain: 3, mass: 50 }], ['FusionDrive L', 'engine', 2, 2, { power: 6, turn: 3, drain: 6, mass: 100 }],
  ['NuclearDrive M', 'engine', 2, 1, { power: 1, turn: 4, drain: 2, mass: 40 }], ['NuclearDrive T', 'engine', 3, 3, { power: 20, turn: 20, drain: 10, mass: 600 }],
  ['AutomatedReloader S', 'reloader', 1, 1, { rateBoost: 0.1, drain: 0.5, mass: 10 }], ['AutomatedReloader M', 'reloader', 2, 2, { rateBoost: 0.5, drain: 1, mass: 40 }],
  ['HighEnergyFocus S', 'amplifier', 1, 1, { damageBoost: 0.1, costBoost: 0.1, drain: 0.5, mass: 10 }], ['HighEnergyFocus M', 'amplifier', 2, 2, { damageBoost: 0.5, costBoost: 0.5, drain: 1, mass: 40 }],
];
for (const [name, symbol, w, h, want] of SYSTEMS) test(`${name}`, () => {
  const got = blockStats(block(symbol, w, h));
  for (const [k, v] of Object.entries(got) as [keyof PartStats, number][]) {
    if (k === 'shieldGrowth' && symbol === 'energyShield') continue; // repairs at a snail's pace, on purpose
    const wanted = (want[k] ?? 0) / (k === 'mass' ? 1000 : 1);
    assert.ok(Math.abs(v - wanted) < 1e-9, `${k} is ${v}, the original has ${wanted}`);
  }
});

/** Rockets: acceleration = speed / (0.1 + inertia). Homing: 0.5 speed / (0.2 + 2 inertia), turning 120 / (0.2 + 2 inertia). Radii are half the original's sizes. */
const WEAPONS: [name: string, block: Block, Record<string, unknown>][] = [
  ['PulseCannon S1', block('cannon', 1, 1), { rate: 2, spread: 1, speed: 20, range: 8, damage: 2, cost: 0.5, pellets: 1 }],
  ['PulseCannon S2', block('cannon', 1, 2), { rate: 5, spread: 2, speed: 20, range: 16, damage: 2, cost: 0.5, pellets: 1 }],
  ['NeutronBlaster M1', block('cannon', 1, 3), { rate: 4, spread: 5, speed: 15, range: 15, damage: 3, cost: 1, pellets: 1 }],
  ['NeutronBlaster M2', block('cannon', 1, 4), { rate: 4, spread: 5, speed: 15, range: 18, damage: 5, cost: 3, pellets: 1 }],
  ['NeutronBlaster L1', block('cannon', 2, 3), { rate: 5, spread: 5, speed: 18, range: 18, damage: 6, cost: 3, pellets: 1 }],
  ['PlasmaMultiCannon M1', block('shotgun', 2, 3), { rate: 3, spread: 35, speed: 30, range: 18, damage: 3.5, cost: 8 * 1.5, pellets: 8 }],
  ['LightningCannon S3', block('laser', 1, 1), { rate: 5, spread: 60, range: 5, damage: 20 * 0.25, cost: 0.2 }],
  ['LaserCannon M1', block('laser', 1, 3), { rate: 8, spread: 0, range: 10, damage: 20 * 0.1, cost: 1 }],
  ['LaserBeam M1', block('laser', 2, 2), { range: 7, damage: 30 / 10, cost: 6 / 10, rate: 10 }],
  ['RocketLauncher M1', block('rocket', 1, 2), { rate: 2, spread: 15, speed: 30, accel: 30 / 0.15, range: 30, hp: 2, cost: 2, damage: 6, blast: 3 }],
  ['RocketLauncher M2', block('rocket', 1, 3), { rate: 1.5, spread: 15, speed: 30, accel: 30 / 0.2, range: 40, hp: 3, cost: 4, damage: 16, blast: 4.5 }],
  ['MissileLauncher M1', block('missile', 2, 1), { rate: 1, volley: 4, spread: 120, speed: 15, accel: 7.5 / 0.24, turn: 500, range: 15, hp: 1, cost: 2, damage: 3, blast: 1 }],
  ['MissileLauncher M3', block('missile', 1, 2), { rate: 1, spread: 10, speed: 20, accel: 10 / 0.3, turn: 400, range: 20, hp: 2, cost: 2, damage: 10, blast: 2 }],
  ['AcidMissileLauncher L1', block('area', 3, 2), { rate: 1, spread: 20, speed: 15, accel: 7.5 / 0.3, turn: 400, range: 30, hp: 2, cost: 2, cloud: { radius: 3, seconds: 2, damage: 7, slow: 0, acid: true } }],
  ['PlasmaWeb S1', block('area', 1, 3), { rate: 0.25, spread: 2, speed: 15, range: 15, damage: 6, cost: 5, cloud: { radius: 3, seconds: 6, damage: 6, slow: 2.5, acid: false } }],
  ['PlasmaWeb M1', block('area', 1, 4), { rate: 0.25, spread: 2, speed: 10, range: 25, damage: 8, cost: 15, cloud: { radius: 4, seconds: 10, damage: 8, slow: 4, acid: false } }],
  // Torpedoes keep one speed; only the quantum one has inertia (0.2) and follows enemies.
  ['ProtonTorpedo S1', block('torpedo', 1, 2), { rate: 1, spread: 1, speed: 10, accel: Infinity, range: 15, cost: 3, damage: 6, blast: 1.5 }],
  ['ProtonTorpedo M2', block('torpedo', 1, 3), { rate: 2, spread: 2, speed: 12, accel: Infinity, range: 20, cost: 7, damage: 10, blast: 3 }],
  ['ProtonTorpedo L1', block('torpedo', 1, 4), { rate: 1, spread: 2, speed: 15, accel: Infinity, range: 30, cost: 5, damage: 15, blast: 5 }],
  ['QuantumTorpedo', block('torpedo', 2, 3), { rate: 0.5, spread: 0, speed: 5, accel: 2.5 / 0.6, turn: 120 / 0.6, range: 30, cost: 10, damage: 40, blast: 5 }],
  ['AntiMatterTorpedo', block('torpedo', 2, 4), { rate: 0.25, spread: 0, speed: 30, accel: Infinity, hp: Infinity, range: 60, cost: 100, damage: 250, blast: 15 }],
  ['Pulsar M1', block('area', 2, 2, { weak: true }), { radius: 5, damage: 15, cost: 4, growSeconds: 2, lasts: 2 }],
  ['Pulsar M2', block('area', 2, 2), { radius: 7, damage: 25, cost: 8, growSeconds: 2, lasts: 2 }],
];
for (const [name, b, want] of WEAPONS) test(name, () => {
  const spec = weaponOf(b)!.spec as unknown as Record<string, unknown>;
  for (const [k, v] of Object.entries(want)) if (typeof v === 'number') assert.ok(spec[k] === v || Math.abs((spec[k] as number) - v) < 1e-9, `${k} is ${spec[k]}, the original has ${v}`); else assert.deepEqual(spec[k], v);
  assert.ok(Math.abs(blockStats(b).mass - 0.05 * b.w * b.h) < 1e-9);
});

test('RangemasterUnit M does the same per square', () => {
  // The original covers five squares of a 2x3 box; ours fills its box.
  const s = blockStats(block('rangeExtender', 2, 3)), five = (v: number) => (v / 6) * 5;
  for (const [v, want] of [[s.rangeBoost, 0.2], [s.costBoost, 0.2], [s.drain, 1.25], [s.mass, 0.05]]) assert.ok(Math.abs(five(v) - want) < 1e-9);
});
test('ship basics', () => {
  assert.equal(TUNING.baseArmourPerCell, 0.5); assert.equal(TUNING.hullMassPerCell, 0.02); assert.equal(TUNING.baseRecharge, 0.1);
  assert.equal(TUNING.rechargePause, 1); assert.equal(TUNING.shieldPause, 4); assert.ok(Math.abs(TUNING.acidOnShield - (1 - 0.9)) < 1e-9);
});
