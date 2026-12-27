// Computer against computer on every star, with fleets a player could bring:
//   npm run campaign        60 fights each
//   npm run campaign 200    more fights, less noise
// Each matchup runs in a process of its own, a few at a time.
import { execFile } from 'node:child_process';
import { availableParallelism } from 'node:os';
import ship1 from '../src/ships/ship1.json' with { type: 'json' };
import ship2 from '../src/ships/ship2.json' with { type: 'json' };
import ship3 from '../src/ships/ship3.json' with { type: 'json' };
import { shipStats, type ShipDesign } from '../src/sim/design.ts';
import { World } from '../src/sim/world.ts';
import { Pilot } from '../src/sim/ai.ts';
import { asKnown, cost, enemyFleet, fleetPoints, learned, STARS, type StarId } from '../src/campaign/rules.ts';

const [a, b, c] = [ship1, ship2, ship3] as ShipDesign[];
const fights = Number(process.argv[2] ?? 60), dt = 1 / 60;
const tries: [StarId, StarId[], ShipDesign[]][] = [
  ['dot', [], [a]],
  ['arc', ['dot'], [a, a]], ['arc', ['dot'], [a, b]],
  ['edge', ['dot'], [a, a]], ['edge', ['dot'], [a, b]],
  ['crossing', ['dot', 'arc'], [a, a, a]], ['crossing', ['dot', 'edge'], [a, a, b]], ['crossing', ['dot', 'arc', 'edge'], [a, a, a, a]], ['crossing', ['dot', 'arc', 'edge'], [a, a, b, b]],
  ['ruler', ['dot', 'arc', 'crossing'], [a, a, a, a, a]], ['ruler', ['dot', 'arc', 'edge', 'crossing'], [a, a, a, a, a, a]], ['ruler', ['dot', 'arc', 'edge', 'crossing'], [c]],
];
const only = process.argv[3];
if (only === undefined) for (const d of new Set(STARS.flatMap(enemyFleet))) {
  const s = shipStats(d);
  console.log(`${d.name}: ${cost(d)} points, armour ${s.armour.toFixed(0)}, shield ${s.shield.toFixed(0)}, speed ${s.topSpeed.toFixed(1)}, fires ${s.fireSeconds.toFixed(1)}s, refills ${s.refillSeconds.toFixed(1)}s`);
}
if (only === undefined) {
  const rows: string[] = [];
  let next = 0;
  await Promise.all(Array.from({ length: Math.max(1, Math.min(8, availableParallelism() - 2)) }, async () => {
    for (let i = next++; i < tries.length; i = next++) rows[i] = await new Promise((ok, no) => execFile(process.execPath, [import.meta.filename, String(fights), String(i)], (e, out) => (e ? no(e) : ok(out))));
  }));
  process.stdout.write(rows.join(''));
} else {
  const [id, won, fleet] = tries[Number(only)];
  const star = STARS.find((s) => s.id === id)!, mine = fleet.map((d) => asKnown(d, learned(won))), price = fleet.reduce((n, d) => n + cost(d), 0);
  const out = [0, 0, 0], times: number[] = [];
  for (let seed = 1; seed <= fights; seed++) {
    const w = new World([mine, enemyFleet(star)], seed), pilots = w.ships.map((s) => new Pilot(w, s.index));
    while (w.winner === null && w.time < 180) { w.ships.forEach((s, i) => { s.controls = pilots[i].think(dt); }); w.step(dt); }
    out[w.winner === 0 ? 0 : w.winner === 1 ? 1 : 2]++; times.push(w.time);
  }
  times.sort((x, y) => x - y);
  const pc = (n: number) => `${Math.round((100 * n) / fights)}%`;
  console.log(`${star.name.padEnd(13)} ${fleet.map((d) => d.id.slice(4)).join('+').padEnd(12)} ${price}/${fleetPoints(won)} points: wins ${pc(out[0])}, loses ${pc(out[1])}, undecided ${pc(out[2])}, median ${times[fights >> 1].toFixed(0)}s`);
}
