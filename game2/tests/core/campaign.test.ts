import test from 'node:test';
import assert from 'node:assert/strict';
import { ENEMIES } from '../../src/core/content/index.ts';
import { classesOf, command, enemiesOf, enemyFleet, fleetPoints, isFinished, isOpen, isSectorOpen, limitText, MISSIONS, missionById, missionsWon, mixedBonus, mostPoints, newProgress, nextMission, REPEAT, rewardFor, SECTORS, whyNotFly, win, type Progress } from '../../src/core/campaign/progress.ts';
import { START } from '../../src/core/campaign/missions.ts';
import { buildPrice, MATERIALS, stock } from '../../src/core/economy/materials.ts';
import { classOf, shipClass } from '../../src/core/ship/classes.ts';
import { TUNING } from '../../src/core/tuning.ts';
import { finished } from '../../tools/fills.ts';

const wasp = finished('wasp')[0], beetle = finished('beetle')[0], mantis = finished('mantis')[0], hornbill = finished('hornbill')[0];
const mission = (id: string) => missionById(id)!;
/** Wins missions in order until this one is next. */
const upTo = (id: string): Progress => { let p = newProgress(); for (const m of MISSIONS) { if (m.id === id) break; p = win(p, m, []).progress; } return p; };

test('every mission can be reached, and there are eight in each sector', () => {
  let p = newProgress();
  for (const m of MISSIONS) { assert.ok(isOpen(p, m), `${m.id} is locked when its turn comes`); assert.equal(nextMission(p).id, m.id); p = win(p, m, [wasp]).progress; }
  assert.ok(isFinished(p)); assert.equal(new Set(MISSIONS.map((m) => m.id)).size, MISSIONS.length);
  for (const s of Object.keys(SECTORS) as (keyof typeof SECTORS)[]) assert.equal(missionsWon(p, s), 8);
  for (const m of MISSIONS) for (const id of m.after) assert.ok(mission(id), `${m.id} comes after ${id}`);
  // One of two branches is enough to go on.
  const branch = ['dot', 'pencil', 'spark', 'speck', 'line'].reduce((q, id) => win(q, mission(id), []).progress, newProgress());
  assert.ok(isOpen(branch, mission('gate1')) && !isSectorOpen(branch, 'belt') && isSectorOpen(win(branch, mission('gate1'), []).progress, 'belt'));
});
test('the last mission of a sector opens the next class', () => {
  assert.deepEqual(classesOf(newProgress()), ['scout']); assert.deepEqual(classesOf(upTo('arc')), ['scout', 'frigate']); assert.deepEqual(classesOf(upTo('trammel')), ['scout', 'frigate', 'cruiser']);
  const gate = (id: string) => enemiesOf(newProgress(), mission(id)).map((e) => classOf(ENEMIES[e].design)!.id);
  assert.ok(gate('gate1').includes('frigate') && gate('gate2').includes('cruiser'));
  assert.match(whyNotFly(upTo('gate1'), mission('gate1'), [mantis]) ?? '', /Only scouts/);
  assert.match(whyNotFly(upTo('gate2'), mission('gate2'), [hornbill]) ?? '', /Only scouts and frigates/);
});

test('mission words are plain, and the place on the map is on the map', () => {
  for (const m of MISSIONS) {
    for (const text of [m.name, m.about, limitText(m) ?? '']) { assert.doesNotMatch(text, /[!—–]| - /, m.id); assert.doesNotMatch(text, /\bcan't\b|\bdon't\b/); }
    assert.ok(m.about.endsWith('.') && m.about.length < 170, `${m.id}: ${m.about.length}`); assert.ok(m.x >= 5 && m.x <= 95 && m.y >= 5 && m.y <= 95);
  }
});
/** Words that promise a weapon or a class, and what has to be there then. */
test('what a mission says about its enemies is true', () => {
  const says: [RegExp, (id: string) => boolean][] = [
    [/\blightning\b/i, (id) => has(id, (s, w, h) => s === 'laser' && w * h === 1)], [/\bpulsar/i, (id) => has(id, (s, w, h) => s === 'area' && w === h)], [/\bwebs?\b/i, (id) => has(id, (s, w, h) => s === 'area' && h > w)], [/\bacid\b/i, (id) => has(id, (s, w, h) => s === 'area' && w > h)],
    [/\brockets\b/i, (id) => has(id, (s) => s === 'rocket')], [/\bmissile/i, (id) => has(id, (s) => s === 'missile')], [/\bgunship/i, (id) => has(id, (s) => s === 'cannon')], [/\blaser/i, (id) => has(id, (s, w, h) => s === 'laser' && w * h > 1)], [/guns on both sides/i, (id) => ENEMIES[id as keyof typeof ENEMIES].design.blocks.some((b) => b.side)],
  ];
  const has = (id: string, ok: (symbol: string, w: number, h: number) => boolean) => ENEMIES[id as keyof typeof ENEMIES].design.blocks.some((b) => ok(b.symbol, b.w, b.h));
  // This one talks about the player's rockets.
  for (const m of MISSIONS) for (const [word, ok] of says) if (word.test(m.about.replace('your rockets', ''))) assert.ok(m.enemies.some(ok), `${m.id} says ${word}`);
});

test('enemy fleets fit the battlefield, and patrols are worth about the same', () => {
  for (const m of MISSIONS) {
    let p = upTo(m.id); const first = enemyFleet(p, m), worth = (ids: string[]) => ids.reduce((n, id) => n + fleetPoints(ENEMIES[id as keyof typeof ENEMIES].design), 0);
    assert.ok(first.length && first.length <= TUNING.fleet, m.id); assert.deepEqual(enemiesOf(p, m), m.enemies);
    for (let k = 0; k < 12; k++) {
      p = win(p, m, []).progress; const patrol = enemiesOf(p, m);
      assert.ok(patrol.length && patrol.length <= TUNING.fleet && worth(patrol) <= worth(m.enemies) && worth(patrol) >= worth(m.enemies) * 0.5, `${m.id} patrol ${patrol}`);
      assert.deepEqual(enemiesOf(p, m), patrol, 'the same until it is won again');
    }
    assert.ok(first.every((e) => e.metal === 'dusk' || e.metal === 'rust'));
  }
});

test('fleet points grow, and there is always room for a ship of the newest class', () => {
  let p = newProgress(), before = 0;
  for (const m of MISSIONS) {
    assert.ok(command(p) >= before); before = command(p);
    if (!m.limit?.classes || m.limit.classes.includes(classesOf(p).at(-1)!)) assert.ok(mostPoints(p, m) >= shipClass(classesOf(p).at(-1)!).fleet, m.id);
    p = win(p, m, []).progress;
  }
  assert.equal(command(newProgress()), START.command);
});
test('a fleet may not break the rules of a mission', () => {
  const p = newProgress(), dot = mission('dot'), q = upTo('alone');
  assert.equal(whyNotFly(p, dot, [wasp, beetle]), null);
  assert.match(whyNotFly(p, dot, []) ?? '', /at least one/); assert.match(whyNotFly(p, mission('gate1'), [wasp]) ?? '', /locked/); assert.match(whyNotFly(p, dot, [wasp, wasp, wasp]) ?? '', /3 places.*2/);
  assert.match(whyNotFly(q, mission('alone'), [wasp, wasp]) ?? '', /one ship/i);
});

test('a win pays once in full and then a share, more for a mixed fleet', () => {
  const m = mission('spark'), p = upTo('spark'), first = win(p, m, [wasp]), second = rewardFor(first.progress, m, [wasp]);
  assert.deepEqual(first.reward.stock, stock(m.reward)); assert.ok(first.reward.first && first.reward.command === m.command);
  assert.deepEqual(first.reward.found, ['crystal']); assert.ok(first.progress.found.includes('crystal'));
  for (const id of MATERIALS) assert.equal(first.progress.bank[id], p.bank[id] + (m.reward[id] ?? 0));
  assert.ok(!second.first && !second.command && !second.found.length); assert.equal(second.stock.metal, Math.round(m.reward.metal! * REPEAT));
  assert.equal(command(first.progress), command(win(first.progress, m, []).progress), 'fleet points come once');
  assert.equal(mixedBonus([wasp, wasp]), 1); assert.ok(Math.abs(mixedBonus([wasp, beetle]) - 1.1) < 1e-9); assert.ok(Math.abs(mixedBonus([wasp, beetle, mantis, hornbill, finished('heron')[0]]) - 1.3) < 1e-9);
  assert.equal(rewardFor(p, m, [wasp, beetle]).stock.metal, Math.round(m.reward.metal! * 1.1));
});
test('materials turn up from common to rare, each long before the end', () => {
  const first = MATERIALS.map((id) => MISSIONS.findIndex((m) => m.reward[id]));
  assert.ok(first.every((n) => n >= 0 && n < MISSIONS.length - 3)); assert.equal(first[0], 0); assert.ok(Math.max(first[1], first[2]) < first[3] && first[3] < first[4]);
  // Every won mission can be repeated for something, so nobody runs dry.
  for (const m of MISSIONS) assert.ok(Math.round((m.reward.metal ?? 0) * REPEAT) >= 1, m.id);
});
test('a frigate can be paid for soon after learning it, and so can a cruiser', () => {
  const worth = (id: string) => upTo(id).bank.metal;
  assert.ok(worth('arc') >= buildPrice(mantis).metal); assert.ok(worth('trammel') >= buildPrice(hornbill).metal);
});
