import test from 'node:test';
import assert from 'node:assert/strict';
import type { Skill } from '../../src/core/battle/types.ts';
import { READY_SHIPS } from '../../src/core/content/index.ts';
import { finished } from '../../tools/fills.ts';
import { openCloud } from '../../src/core/battle/weapons/clouds.ts';
import { WEAPONS } from '../../src/core/ship/weapons.ts';
import { Pilot } from '../../src/core/battle/pilot.ts';
import { STEP } from '../../src/core/battle/types.ts';
import { B, battle, craft, fight, ship, target } from './helpers.ts';

/** Share of duels between equal ships, over all ready-made ones, that the first side wins, on both sides of the field in turn. */
function share(a: Skill, b: Skill, seeds = 10) {
  let won = 0, all = 0;
  for (const { id } of READY_SHIPS) for (let seed = 1; seed <= seeds; seed++) {
    const d = finished(id)[0], turned = seed % 2 === 1, w = fight(battle([d], [d], seed, turned ? [b, a] : [a, b])).winner; all++;
    won += w === -1 ? 0.5 : w === (turned ? 1 : 0) ? 1 : 0;
  }
  return won / all;
}
test('a hard pilot beats an easy one in an equal ship', () => { const v = share('hard', 'easy'); assert.ok(v > 0.6, `${v}`); });
test('a normal pilot beats an easy one, and a hard one is at least as good', () => { const v = share('normal', 'easy'), w = share('hard', 'normal'); assert.ok(v > 0.55, `${v}`); assert.ok(w > 0.5, `${w}`); });
test('hard is what everyone is when nobody says otherwise', () => {
  const d = finished('wasp')[0], end = (skill?: [Skill, Skill]) => { const w = fight(battle([d], [d], 5, skill)); return [w.time, w.winner, w.ships.map((s) => s.armour)]; };
  assert.deepEqual(end(), end(['hard', 'hard'])); assert.notDeepEqual(end(), end(['easy', 'hard']));
});

/** Flies towards a target behind an open web. Gives the seconds spent in the web and the nearest it came to the target. */
function past(d: Parameters<typeof battle>[0][0], skill: Skill, seed: number) {
  const w = battle([d], [target], seed, [skill, 'hard']), [a, b] = w.ships;
  Object.assign(a, { x: 20, y: 30, heading: Math.PI / 2 }); Object.assign(b, { x: 52, y: 30 });
  openCloud(w, { ...WEAPONS.plasmaWeb.cloud, seconds: 60 }, 1, 'electricity', 36, 30);
  const pilot = new Pilot(w, 0); let inside = 0, near = Infinity;
  for (let i = 0; i < 8 * 60 && w.winner === null; i++) {
    a.controls = pilot.think(STEP); w.step(STEP);
    if (a.hullDistance(36, 30) <= w.clouds[0].radius) inside += STEP;
    near = Math.min(near, Math.hypot(a.x - b.x, a.y - b.y));
  }
  return { inside, near };
}
const engines = [B('engine', 0, 8, 2, 2), B('engine', 2, 8, 2, 2)], fast = (...blocks: Parameters<typeof craft>) => ship([4, 10], B('tank', 0, 4, 4, 4), ...engines, ...blocks);
for (const [what, d, skill] of [['guns', fast(B('cannon', 0, 0, 1, 4)), 'hard'], ['guns and an easy pilot', fast(B('cannon', 0, 0, 1, 4)), 'easy'], ['bubbles', fast(B('area', 1, 0, 2, 2)), 'hard'], ['rockets', fast(B('rocket', 0, 0, 1, 3)), 'hard']] as const) {
  test(`a ship with ${what} goes around a web to get at an enemy`, () => {
    // Grazing the edge once in a while is fine. Pilots that ignore webs spend 1 to 2.5 seconds in this one.
    let sum = 0;
    for (let seed = 1; seed <= 6; seed++) { const { inside, near } = past(d, skill, seed); sum += inside; assert.ok(near < 24, `stayed ${near} away, seed ${seed}`); }
    assert.ok(sum / 6 < 0.3, `${sum / 6} s in the web on average`);
  });
}
