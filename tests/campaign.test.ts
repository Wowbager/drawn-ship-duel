import test from 'node:test';
import assert from 'node:assert/strict';
import ship1 from '../src/ships/ship1.json' with { type: 'json' };
import ship2 from '../src/ships/ship2.json' with { type: 'json' };
import ship3 from '../src/ships/ship3.json' with { type: 'json' };
import { cellsOf, shipStats, type ShipDesign } from '../src/sim/design.ts';
import { insidePoly } from '../src/sim/geometry.ts';
import { asKnown, cost, enemyFleet, FAMILIES, fleetPoints, isOpen, learned, STARS, wakes, type StarId } from '../src/campaign/rules.ts';
import { ENEMIES } from '../src/campaign/enemies.ts';

const [one, two, three] = [ship1, ship2, ship3] as ShipDesign[];
const all = STARS.map((s) => s.id);

test('enemy blocks sit inside the hull and never overlap', () => {
  for (const d of Object.values(ENEMIES)) {
    const seen = new Set<string>();
    for (const b of d.blocks) for (const [x, y] of cellsOf(b)) {
      assert.ok(!seen.has(`${x},${y}`), `${d.name}: two blocks at ${x},${y}`);
      seen.add(`${x},${y}`);
      assert.ok(insidePoly(d.hull[0].map(([x, y]) => ({ x, y })), x + 0.5, y + 0.5), `${d.name}: ${b.type} at ${x},${y} is outside`);
    }
  }
});

test('enemies can fly, fire and refill', () => {
  for (const d of Object.values(ENEMIES)) {
    const s = shipStats(d);
    assert.ok(s.recharge > 0 && s.topSpeed > 2 && s.fireCost > 0 && s.fireSeconds > 1.2, `${d.name} ${JSON.stringify([s.recharge, s.topSpeed, s.fireSeconds])}`);
  }
});

test('ship 3 costs about six of ship 1, and more than its size', () => {
  assert.equal(cost(one), 10);
  assert.ok(Math.abs(cost(three) / cost(one) - 6.2) < 0.3);
  assert.ok(cost(two) < cost(one));
});

test('an unlearned symbol is dead weight, and learning it brings back the whole ship', () => {
  const now = shipStats(asKnown(two, new Set())), then = shipStats(asKnown(two, new Set(['waves']))), drawn = shipStats(two);
  assert.equal(now.pulsars.length, 0);
  assert.equal(now.mass, drawn.mass);
  assert.deepEqual(then, drawn);
  assert.equal(wakes(two, 'waves'), 4);
  assert.equal(shipStats(asKnown(three, new Set())).shield, 0);
});

test('waking never sticks to the drawing itself', () => {
  asKnown(two, new Set());
  assert.ok(two.blocks.every((b) => !b.asleep));
  assert.ok(asKnown(asKnown(two, new Set()), new Set(['waves'])).blocks.every((b) => !b.asleep));
});

test('the map opens step by step and can always be finished', () => {
  const open = (won: StarId[]) => STARS.filter((s) => isOpen(s, won) && !won.includes(s.id)).map((s) => s.id);
  assert.deepEqual(open([]), ['dot']);
  assert.deepEqual(open(['dot']), ['arc', 'edge']);
  assert.deepEqual(open(['dot', 'edge']), ['arc', 'crossing']);
  assert.deepEqual(open(all), []);
  assert.deepEqual([...learned(all)].sort(), Object.keys(FAMILIES).sort());
});

test('ship 1 fits the first fleet, and ship 3 fits only once every earlier star is won', () => {
  assert.ok(cost(one) <= fleetPoints([]));
  assert.ok(cost(three) <= fleetPoints(all));
  assert.ok(cost(three) > fleetPoints(['dot', 'arc', 'edge']));
});

test('no star has more ships than fit on the page', () => { for (const s of STARS) assert.ok(enemyFleet(s).length <= 8); });
