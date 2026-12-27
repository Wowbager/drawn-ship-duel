import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { asleepParts, cost, enemyFleet, fleetPoints, isOpen, learned, START_POINTS, STARS } from '../../src/core/campaign/rules.ts';
import { firepower, strength } from '../../src/core/campaign/price.ts';
import { ENEMIES, READY_SHIPS } from '../../src/core/content/index.ts';
import type { ShipDesign } from '../../src/core/ship/design.ts';
import { FAMILIES, partInfo, partOf } from '../../src/core/ship/parts.ts';
import { problems } from '../../src/core/ship/problems.ts';
import { shipStats } from '../../src/core/ship/stats.ts';
import { TUNING } from '../../src/core/tuning.ts';
import { B, battle, fight, ship } from './helpers.ts';

const all = STARS.map((s) => s.id), ready = Object.fromEntries(READY_SHIPS.map((s) => [s.id, s.design])) as Record<string, ShipDesign>;

test('the map opens step by step and can always be finished', () => {
  const open = (won: string[]) => STARS.filter((s) => isOpen(s, won) && !won.includes(s.id)).map((s) => s.id);
  assert.deepEqual(open([]), ['dot']); assert.deepEqual(open(['dot']), ['arc', 'edge']); assert.deepEqual(open(['dot', 'edge']), ['arc', 'crossing']); assert.deepEqual(open(all), []);
  assert.deepEqual([...learned(all)].sort(), Object.keys(FAMILIES).sort());
  assert.equal(fleetPoints(['nonsense', 'dot', 'dot']), START_POINTS + STARS[0].points);
});

test('the biggest ship is for the last star', () => {
  assert.ok(cost(ready.charger) <= fleetPoints(all) && cost(ready.charger) > fleetPoints(['dot', 'arc', 'edge']));
});

test('stronger parts in the same hull cost more, and nothing gets cheaper by adding', () => {
  for (const [name, d] of Object.entries(ready)) for (const b of d.blocks) {
    const without = { ...d, blocks: d.blocks.filter((o) => o !== b) };
    assert.ok(strength(without) <= strength(d) + 1e-9 && cost(without) <= cost(d), `${name} without its ${b.symbol}`);
  }
  const swap = (symbol: 'armour' | 'tank') => cost({ ...ready.raider, blocks: ready.raider.blocks.map((b) => (b.symbol === 'tank' ? { ...b, symbol } : b)) });
  assert.ok(swap('armour') > swap('tank') * 1.2);
  // One small part is never a big jump.
  const small = { ...ready.raider, blocks: ready.raider.blocks.map((b, i) => (i === 12 ? { ...b, symbol: 'armour' as const } : b)) };
  assert.ok(cost(small) - cost(ready.raider) <= 1);
});

test('reach, homing and energy count in the price, and lopsided ships are no bargain', () => {
  const fire = (weapon: ReturnType<typeof B>, tanks = 2) => firepower(ship([4, 12], weapon, ...Array.from({ length: tanks }, (_, i) => B('tank', 0, 4 + i * 4, 4, 4))));
  assert.ok(fire(B('missile', 0, 0, 1, 2)) > fire(B('cannon', 0, 0, 1, 2)), 'a homing missile and a pulse cannon deal the same damage');
  const many = (tanks: number) => firepower(ship([8, 12], ...Array.from({ length: 8 }, (_, i) => B('rocket', i, 0, 1, 3)), ...Array.from({ length: tanks }, (_, i) => B('tank', i * 2, 4, 2, 2))));
  assert.ok(many(4) > many(0) * 2, 'rockets that cannot be fired are not worth much');
  const wall = ship([12, 12], B('armour', 0, 0, 4, 4), B('armour', 4, 0, 4, 4), B('armour', 8, 0, 4, 4)), guns = ship([6, 10], ...Array.from({ length: 6 }, (_, i) => B('rocket', i, 0, 1, 3)), B('tank', 0, 4, 4, 4));
  assert.ok(cost(wall) >= 10 && cost(guns) >= 12);
});

/** Ships bred by the computer to get the most out of their points. Under the first price list fleets like these won nearly every fight. */
const BRED = JSON.parse(readFileSync(new URL('./bred-ships.json', import.meta.url), 'utf8')) as Record<string, ShipDesign>;
test('no kind of rocket ship beats everything of the same price', () => {
  const POINTS = 48, fleet = (d: ShipDesign) => Array<ShipDesign>(Math.min(TUNING.fleet, Math.floor(POINTS / cost(d)))).fill(d);
  for (const name of ['light', 'heavy', 'missile']) {
    let wins = 0, fights = 0;
    for (const [other, d] of Object.entries(BRED)) if (other !== name) for (let seed = 1; seed <= 3; seed++) { fights++; if (fight(battle(fleet(BRED[name]), fleet(d), seed)).winner === 0) wins++; }
    assert.ok(wins / fights < 0.8, `${name}: ${wins} of ${fights}`);
  }
});
test('parts that aren’t learned yet count in the price, so it never changes with progress', () => {
  assert.ok(strength(ready.fortress) > 0); assert.equal(cost.length, 1);
});

test('an unlearned symbol is dead weight, and learning it brings back the whole ship', () => {
  const none = asleepParts(learned([])), drawn = shipStats(ready.fortress), now = shipStats(ready.fortress, none);
  assert.equal(now.mounts.length, 0); assert.equal(now.mass, drawn.mass);
  assert.deepEqual(shipStats(ready.fortress, asleepParts(new Set(['waves']))), drawn);
  assert.equal(shipStats(ready.charger, none).shield, 0);
  assert.equal(asleepParts(learned(all)).size, 0);
});

test('enemies bring their own metal, and fit on the page', () => {
  for (const s of STARS) { const fleet = enemyFleet(s); assert.ok(fleet.length <= TUNING.fleet); assert.ok(fleet.every((e) => (e.metal === 'violet' || e.metal === 'rust') && !e.asleep)); }
});

for (const [name, d] of Object.entries({ ...ready, ...ENEMIES })) test(`${name} is a proper ship`, () => {
  assert.deepEqual(problems(d).map((p) => p.text), []);
  const s = shipStats(d); assert.ok(s.recharge > 0 && s.topSpeed > 2 && s.fireCost > 0 && s.fireSeconds > 1.2);
  // The same on both sides of the middle, blocks and outline alike.
  const xs = d.hull.flat().map((p) => p[0]), sum = Math.min(...xs) + Math.max(...xs), flip = { left: 'right', right: 'left' } as const;
  const key = (b: ShipDesign['blocks'][number], mirror: boolean) => [b.symbol, mirror ? sum - b.x - b.w : b.x, b.y, b.w, b.h, b.side && (mirror ? flip[b.side] : b.side)].join();
  const mine = new Set(d.blocks.map((b) => key(b, false)));
  for (const b of d.blocks) assert.ok(mine.has(key(b, true)), `${key(b, false)} has no twin`);
});

test('the ready-made ships give a new player a choice', () => {
  const none = asleepParts(learned([]));
  const early = READY_SHIPS.filter((s) => cost(s.design) <= START_POINTS && s.design.blocks.every((b) => !none.has(partOf(b))));
  assert.ok(READY_SHIPS.length >= 6 && early.length >= 3);
  for (const s of READY_SHIPS) { assert.ok(s.role && s.tip.endsWith('.') && s.design.name.toLowerCase() === s.id); assert.ok(!/[!\u2014]/.test(s.role + s.tip)); }
  // New drawings use weapons only in their original sizes.
  for (const id of ['sparrow', 'bulldog', 'lantern']) for (const b of ready[id].blocks) { const p = partInfo(partOf(b)); if (p.weapon) assert.ok(p.sizes.some(([w, h]) => w === b.w && h === b.h), `${id}: ${p.name}`); }
});

test('campaign words name no letters', () => { for (const s of STARS) assert.doesNotMatch(`${s.about} ${s.faction}`, /\b[B-HJ-Z]\b|!/); });

/** Fleets of ready-made ships that a player can afford by then. Each star from the second on has two different ones that work. */
const FLEETS: Record<string, { won: string[]; fleets: string[][]; least: number }> = {
  dot: { won: [], fleets: [['raider']], least: 0.7 },
  arc: { won: ['dot'], fleets: [['raider', 'bulldog', 'sparrow'], ['fortress', 'fortress']], least: 0.45 },
  edge: { won: ['dot'], fleets: [['raider', 'raider'], ['bulldog', 'bulldog']], least: 0.45 },
  crossing: { won: ['dot', 'arc', 'edge'], fleets: [['raider', 'raider', 'raider', 'bulldog'], ['bulldog', 'bulldog', 'bulldog', 'bulldog']], least: 0.4 },
  ruler: { won: ['dot', 'arc', 'edge', 'crossing'], fleets: [Array<string>(6).fill('raider'), ['raider', 'raider', 'raider', 'bulldog', 'bulldog', 'bulldog']], least: 0.4 },
};
for (const star of STARS) test(`${star.name} can be won with ready-made ships`, () => {
  const { won, fleets, least } = FLEETS[star.id];
  for (const f of fleets) {
    assert.ok(f.reduce((n, id) => n + cost(ready[id]), 0) <= fleetPoints(won), `${f} is too dear`);
    let wins = 0;
    for (let seed = 1; seed <= 12; seed++) if (fight(battle(f.map((id) => ready[id]), enemyFleet(star).map((e) => e.design), seed, asleepParts(learned(won)))).winner === 0) wins++;
    assert.ok(wins >= 12 * least, `${f}: ${wins} of 12`);
  }
});
