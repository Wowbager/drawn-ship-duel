// Computer against computer, many times over.
//   npm run balance                              duels between ready-made ships, then every star of the campaign
//   npm run balance -- raider fortress           one match-up
//   npm run balance -- charger raider,raider 500 against a group, more fights
//   npm run balance -- campaign 100              only the campaign
// Names are ready-made ships, enemies, or paths to ship files. Every fight has its own seed, so results repeat.
import { fork } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { Pilot } from '../src/core/battle/pilot.ts';
import { STEP, type Entrant } from '../src/core/battle/types.ts';
import { createBattle } from '../src/core/battle/world.ts';
import { asleepParts, cost, enemyFleet, fleetPoints, learned, STARS, type StarId } from '../src/core/campaign/rules.ts';
import { ENEMIES, READY_SHIPS } from '../src/core/content/index.ts';
import { parseDesign, type ShipDesign } from '../src/core/ship/design.ts';
import { shipStats } from '../src/core/ship/stats.ts';

/** `won` only for the campaign: the stars already won decide what the left side has learned. */
type Match = { left: string[]; right: string[]; star?: StarId; won?: StarId[] };
type Chunk = { match: Match; from: number; to: number };
type Tally = { wins: number; losses: number; draws: number; times: number[]; kept: number };

const known: Record<string, ShipDesign> = { ...Object.fromEntries(READY_SHIPS.map((s) => [s.id, s.design])), ...ENEMIES };
const design = (name: string) => known[name] ?? parseDesign(JSON.parse(readFileSync(name, 'utf8')));
const starOf = (id: StarId) => STARS.find((s) => s.id === id)!;

function play({ match: m, from, to }: Chunk): Tally {
  const asleep = m.won && asleepParts(learned(m.won));
  const left = m.left.map((n): Entrant => ({ design: design(n), metal: 'blue', asleep }));
  const right = m.star ? enemyFleet(starOf(m.star)) : m.right.map((n): Entrant => ({ design: design(n), metal: 'rust' }));
  const out: Tally = { wins: 0, losses: 0, draws: 0, times: [], kept: 0 };
  for (let seed = from; seed < to; seed++) {
    const w = createBattle({ teams: [left, right], goal: { kind: 'lastStanding' }, seed }), pilots = w.ships.map((_, i) => new Pilot(w, i));
    while (w.winner === null) { w.ships.forEach((s, i) => { s.controls = pilots[i].think(STEP); }); w.step(STEP); }
    if (w.winner === 0) out.wins++; else if (w.winner === 1) out.losses++; else out.draws++;
    const side = w.ships.filter((s) => s.team === (w.winner === 1 ? 1 : 0));
    out.kept += side.reduce((n, s) => n + s.armour, 0) / side.reduce((n, s) => n + s.stats.armour, 0);
    out.times.push(w.time);
  }
  return out;
}

/** Hands out small chunks, so that long match-ups don't keep one process busy while the others wait. */
async function run(matches: Match[], fights: number): Promise<Tally[]> {
  const size = Math.max(2, Math.ceil(fights / 12)), queue: (Chunk & { id: number })[] = [];
  matches.forEach((match, id) => { for (let k = 1; k <= fights; k += size) queue.push({ id, match, from: k, to: Math.min(fights + 1, k + size) }); });
  const totals = matches.map((): Tally => ({ wins: 0, losses: 0, draws: 0, times: [], kept: 0 }));
  await Promise.all(Array.from({ length: Math.min(queue.length, Math.max(1, availableParallelism() >> 1)) }, () => new Promise<void>((done, failed) => {
    const child = fork(import.meta.filename, ['--worker']);
    let id = 0;
    const next = () => { const c = queue.shift(); if (c) { id = c.id; child.send(c); } else child.disconnect(); };
    child.on('message', (t: Tally) => {
      const sum = totals[id];
      sum.wins += t.wins; sum.losses += t.losses; sum.draws += t.draws; sum.kept += t.kept; sum.times.push(...t.times);
      next();
    });
    child.on('exit', (code) => (code ? failed(new Error('A fight crashed.')) : done()));
    next();
  })));
  return totals;
}

function print(m: Match, t: Tally) {
  const n = t.times.length, pc = (v: number) => `${Math.round((100 * v) / n)}%`.padStart(4), median = t.times.sort((a, b) => a - b)[n >> 1];
  const price = m.left.reduce((sum, name) => sum + cost(design(name)), 0);
  const what = m.star ? `${starOf(m.star).name.padEnd(13)} ${m.left.join('+')} (${price} of ${fleetPoints(m.won!)} points)` : `${m.left.join('+')} against ${m.right.join('+')}`;
  console.log(`${what.padEnd(62)} wins ${pc(t.wins)}  loses ${pc(t.losses)}  draws ${pc(t.draws)}  ${median.toFixed(0).padStart(3)}s  winner keeps ${pc(t.kept)}`);
}

const group = (name: string, n: number) => Array<string>(n).fill(name);
const DUELS: Match[] = [
  ['raider', 'fortress'], ['charger', 'raider'], ['charger', 'raider,raider,fortress'], ['charger', 'raider,raider,raider'], ['charger', 'charger'],
  ...READY_SHIPS.slice(3).flatMap((s) => [['raider', s.id], ['fortress', s.id]]),
].map(([a, b]) => ({ left: a.split(','), right: b.split(',') }));
const CAMPAIGN: Match[] = [
  { star: 'dot', won: [], left: ['raider'] },
  ...READY_SHIPS.slice(3).filter((s) => cost(s.design) <= fleetPoints([])).map((s): Omit<Match, 'right'> => ({ star: 'dot', won: [], left: group(s.id, Math.min(8, Math.floor(fleetPoints([]) / cost(s.design)))) })),
  ...(['arc', 'edge'] as const).flatMap((star) => ['raider,raider', 'raider,bulldog,sparrow', 'bulldog,bulldog,sparrow', 'fortress,fortress'].map((f) => ({ star, won: ['dot'] as StarId[], left: f.split(',') }))),
  ...['raider,raider,bulldog', 'raider,raider,fortress'].map((f) => ({ star: 'crossing' as const, won: ['dot', 'arc'] as StarId[], left: f.split(',') })),
  ...[['raider', 'raider', 'raider', 'bulldog'], group('bulldog', 5), ['raider', 'raider', 'fortress', 'fortress'], group('lantern', 3)].map((left) => ({ star: 'crossing' as const, won: ['dot', 'arc', 'edge'] as StarId[], left })),
  ...[group('raider', 6), [...group('raider', 3), ...group('bulldog', 3)], [...group('lantern', 2), ...group('bulldog', 3)], group('lantern', 5), ['charger']].map((left) => ({ star: 'ruler' as const, won: ['dot', 'arc', 'edge', 'crossing'] as StarId[], left })),
].map((m) => ({ ...m, right: [] }) as Match);

if (process.argv[2] === '--worker') process.on('message', (c: Chunk) => { process.send!(play(c)); });
else {
  const args = process.argv.slice(2), fights = /^\d+$/.test(args.at(-1) ?? '') ? Number(args.pop()) : undefined;
  if (args.length === 2) {
    const m: Match = { left: args[0].split(','), right: args[1].split(',') };
    for (const n of new Set([...m.left, ...m.right])) {
      const s = shipStats(design(n));
      console.log(`${n}: ${cost(design(n))} points, armour ${s.armour.toFixed(0)}, shield ${s.shield.toFixed(0)}, speed ${s.topSpeed.toFixed(1)}, turns ${((s.topTurn * 180) / Math.PI).toFixed(0)} degrees a second, fires ${s.fireSeconds.toFixed(1)}s, refills ${s.refillSeconds.toFixed(1)}s`);
    }
    print(m, (await run([m], fights ?? 300))[0]);
  } else {
    const matches = args[0] === 'campaign' ? CAMPAIGN : [...DUELS, ...CAMPAIGN];
    (await run(matches, fights ?? 60)).forEach((t, i) => print(matches[i], t));
  }
}
