// Computer against computer, many times over:
//   npm run balance                       300 fights, ship 1 against ship 2
//   npm run balance 200 3 1,1,2           ship 3 against two of ship 1 and one ship 2
//   npm run balance 200 3 1,1,2 150 104   the same on another page size
import ship1 from '../src/ships/ship1.json' with { type: 'json' };
import ship2 from '../src/ships/ship2.json' with { type: 'json' };
import ship3 from '../src/ships/ship3.json' with { type: 'json' };
import { shipStats, type ShipDesign } from '../src/sim/design.ts';
import { World, type Teams } from '../src/sim/world.ts';
import { Pilot } from '../src/sim/ai.ts';

const designs = [ship1, ship2, ship3] as ShipDesign[];
const [count = '300', left = '1', right = '2', width, height] = process.argv.slice(2);
const teams = [left, right].map((t) => t.split(',').map((n) => designs[Number(n) - 1])) as Teams;
const page = width ? { w: Number(width), h: Number(height) } : undefined;
const fights = Number(count), limit = 180, dt = 1 / 60, deg = 180 / Math.PI;

if (fights === 1) for (const d of designs) {
  const t = shipStats(d);
  console.log(`${d.name}: ${t.cells.toFixed(0)} squares, mass ${t.mass.toFixed(1)}, armour ${t.armour.toFixed(0)}, shield ${t.shield.toFixed(0)} (+${t.shieldGrowth.toFixed(0)}/s), ` +
    `energy ${t.energy.toFixed(0)} (+${t.recharge.toFixed(1)}/s), fires ${t.fireSeconds.toFixed(1)}s, refills ${t.refillSeconds.toFixed(1)}s, ` +
    `speed ${t.topSpeed.toFixed(1)}, accel ${t.accel.toFixed(1)}, turn ${(t.topTurn * deg).toFixed(0)}°/s, turn accel ${(t.turnAccel * deg).toFixed(0)}°/s²`);
}
const wins = [0, 0, 0], times: number[] = [], kept: number[] = [], survivors: number[] = [];
for (let seed = 1; seed <= fights; seed++) {
  const w = new World(teams, seed, page), pilots = w.ships.map((s) => new Pilot(w, s.index));
  while (w.winner === null && w.time < limit) {
    w.ships.forEach((s, i) => { s.controls = pilots[i].think(dt); });
    w.step(dt);
  }
  const r = w.winner ?? -1;
  wins[r < 0 ? 2 : r]++; times.push(w.time);
  if (r === 0) kept.push(w.ships[0].armour / w.ships[0].stats.armour);
  if (r === 1) survivors.push(w.ships.filter((s) => s.alive).length);
}
times.sort((x, y) => x - y);
const mean = (a: number[]) => a.reduce((n, x) => n + x, 0) / (a.length || 1), pc = (n: number) => `${((100 * n) / fights).toFixed(0)}%`;
console.log(`${left} against ${right}: left wins ${pc(wins[0])}, right wins ${pc(wins[1])}, undecided ${pc(wins[2])}; median ${times[fights >> 1].toFixed(0)}s` +
  (wins[0] ? `; first left ship keeps ${(100 * mean(kept)).toFixed(0)}% armour` : '') + (wins[1] ? `; ${mean(survivors).toFixed(1)} right ships survive` : ''));
