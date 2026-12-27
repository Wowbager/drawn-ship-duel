import test from 'node:test';
import assert from 'node:assert/strict';
import { touching } from '../../src/core/battle/collisions.ts';
import { station, TACTICS } from '../../src/core/battle/pilot/tactics.ts';
import type { Mind } from '../../src/core/battle/pilot/senses.ts';
import { STEP, type BattleEvent, type Skill } from '../../src/core/battle/types.ts';
import type { World } from '../../src/core/battle/world.ts';
import { CLASSIC_SHIPS, ENEMIES } from '../../src/core/content/index.ts';
import { Pilot } from '../../src/core/battle/pilot.ts';
import { finished } from '../../tools/fills.ts';
import { B, battle, craft, fight, ship, target } from './helpers.ts';

const crashes = (w: World, seconds: number) => { const all: Extract<BattleEvent, { kind: 'crash' }>[] = []; for (let i = 0; i < seconds * 60; i++) { w.step(STEP); for (const e of w.events) if (e.kind === 'crash') all.push(e); } return all; };
/** The first ship flies into the second one, `aside` off its middle. */
function ram(w: World, speed: number, aside = 0, hit = 1) {
  const [a, b] = [w.ships[0], w.ships[hit]];
  Object.assign(a, { x: 40, y: 30, vx: speed, vy: 0, heading: 0 }); Object.assign(b, { x: 46, y: 30 + aside, vx: 0, vy: 0, heading: 0 });
  return { a, b, all: crashes(w, 9 / speed) };
}

test('running into an enemy hurts both by speed and the lighter mass, once', () => {
  const small = ship([2, 3], B('armour', 0, 0, 2, 2)), { a, b, all } = ram(battle([target], [small]), 20), wanted = 0.1 * 20 * b.stats.mass;
  assert.ok(b.stats.mass < a.stats.mass); assert.equal(all.length, 1);
  for (const s of [a, b]) assert.ok(Math.abs(s.stats.armour - s.armour - wanted) < 0.01, `${s.stats.armour - s.armour}, not ${wanted}`);
});
test('shields take a crash first, and a gentle bump does nothing', () => {
  const { b } = ram(battle([target], [craft(B('energyShield', 0, 0, 4, 4))]), 12);
  assert.ok(b.shield < b.stats.shield); assert.equal(b.armour, b.stats.armour);
  const soft = ram(battle([target], [target]), 2.5); // too light a touch to count
  assert.deepEqual([soft.all.length, soft.a.armour, soft.b.armour], [1, soft.a.stats.armour, soft.b.stats.armour]);
});
test('a crash keeps the momentum, and one off the middle makes ships turn', () => {
  const even = ship([4, 4], B('armour', 0, 0, 4, 4)), straight = ram(battle([even], [even]), 12), off = ram(battle([even], [even]), 12, 0.7);
  for (const { a, b } of [straight, off]) { assert.ok(Math.abs(a.vx + b.vx - 12) < 1e-6); assert.ok(b.vx > a.vx || touching(a, b) === null); }
  assert.ok(Math.abs(straight.a.spin) < 1e-3); assert.ok(Math.abs(off.a.spin) > 0.1);
});
test('friends never hurt each other, however hard they meet', () => {
  const w = battle([target, target], [target]); w.ships[2].y = 90;
  const { a, b, all } = ram(w, 30, 0.8);
  assert.ok(b.vx > 5, 'they do push'); assert.equal(all.length, 0);
  for (const s of [a, b]) assert.deepEqual([s.armour, s.spin], [s.stats.armour, 0]);
});

const enemy = (id: keyof typeof ENEMIES) => ENEMIES[id].design, fleets = [Array(3).fill(finished('badger')[0]), [enemy('stencil'), enemy('stencil'), enemy('bracket'), enemy('setSquare')], Array(5).fill(enemy('pencil'))];
for (const skill of ['easy', 'normal', 'hard'] as const) test(`${skill} pilots keep clear of their friends`, () => {
  let met = 0, all = 0;
  for (const f of fleets) for (let seed = 1; seed <= 3; seed++) fight(battle(f, f, seed, [skill, skill]), 60, ({ ships }) => {
    ships.forEach((a, i) => ships.slice(i + 1).forEach((b) => { if (a.team !== b.team || !a.alive || !b.alive) return; all++; if (Math.hypot(a.x - b.x, a.y - b.y) < a.stats.radius + b.stats.radius) met++; }));
  });
  // Before they looked out for each other, easy ones were this close 2.4 percent of the time.
  assert.ok(met / all < 0.01, `${((100 * met) / all).toFixed(2)}% of the time in contact`);
});

const fast = CLASSIC_SHIPS.find((s) => s.id === 'sparrow')!.design, slow = finished('badger')[0];
/** Three slow ships in one pack behind a fast one that flies away. */
function pack(skill: Skill, away = 8) {
  const w = battle([slow, slow, slow], [fast], 1, [skill, 'hard']), foe = w.ships[3];
  w.ships.slice(0, 3).forEach((s, i) => Object.assign(s, { x: 30, y: 48 + i * 4 })); Object.assign(foe, { x: 70, y: 52, vx: away, vy: 0 });
  return { w, foe, posts: w.ships.slice(0, 3).map((me) => station({ me, state: w, tactic: TACTICS[skill] } as unknown as Mind, foe, 8)) };
}
test('slow ships spread out around a faster one, wider and further ahead the better they are', () => {
  const seen = (['easy', 'normal', 'hard'] as const).map((skill) => { const p = pack(skill).posts.map((v) => v!); return { wide: p[2].y - p[0].y, ahead: p[1].x }; });
  assert.ok(seen[0].wide > 0 && seen[0].wide < seen[1].wide && seen[1].wide < seen[2].wide, JSON.stringify(seen));
  assert.ok(seen[0].ahead < seen[1].ahead);
});
test('nobody makes a net for an enemy that comes to them, or one they can catch', () => {
  assert.deepEqual(pack('hard', -8).posts, [null, null, null]);
  const w = battle([fast, fast], [slow]); assert.equal(station({ me: w.ships[0], state: w, tactic: TACTICS.hard } as unknown as Mind, w.ships[2], 8), null);
});
test('good pilots corner a fast ship that only runs, easy ones seldom do', () => {
  const caught = (skill: Skill) => {
    let lost = 0;
    for (let seed = 1; seed <= 8; seed++) {
      const { w, foe } = pack(skill), pilots = [0, 1, 2].map((i) => new Pilot(w, i)), { w: wide, h } = w.page, edge = (v: number, size: number) => 3 * (Math.max(0, 1 - v / 18) - Math.max(0, 1 - (size - v) / 18));
      foe.y += seed * 3 - 13;
      while (w.winner === null && w.time < 40) {
        let x = edge(foe.x + foe.vx * 0.7, wide), y = edge(foe.y + foe.vy * 0.7, h);
        for (const o of w.ships.slice(0, 3)) { const dx = foe.x - o.x, dy = foe.y - o.y, d = Math.hypot(dx, dy) || 1, k = Math.max(0, 24 - d) / 8 / d; x += dx * k; y += dy * k; }
        foe.controls = { course: Math.atan2(x + foe.vx * 0.05, -y - foe.vy * 0.05), turn: 0, thrust: 1, fire: false, broadside: false };
        pilots.forEach((p, i) => { w.ships[i].controls = p.think(STEP); }); w.step(STEP);
      }
      lost += 1 - foe.armour / foe.stats.armour;
    }
    return lost / 8;
  };
  const [easy, hard] = [caught('easy'), caught('hard')];
  assert.ok(hard > 0.5 && hard > easy + 0.2, `hard ${hard.toFixed(2)}, easy ${easy.toFixed(2)}`);
});
