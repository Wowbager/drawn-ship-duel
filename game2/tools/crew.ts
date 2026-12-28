/** Spreads work over the processor's cores. A tool calls `crew` with its own file; the copies of it that start with --worker call `serve`. */
import { fork } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { Pilot } from '../src/core/battle/pilot.ts';
import { STEP, type BattleSetup, type Entrant, type Skill } from '../src/core/battle/types.ts';
import { createBattle } from '../src/core/battle/world.ts';
import { parseDesign, type ShipDesign } from '../src/core/ship/design.ts';

export const isWorker = process.argv[2] === '--worker';
export function serve<J, R>(work: (job: J) => R) { process.on('message', (m: { from: number; jobs: J[] }) => { process.send!({ from: m.from, done: m.jobs.map(work) }); }); }
/** Leaves some cores free, because others use the computer too. */
export async function crew<J, R>(file: string, jobs: J[], size = 8): Promise<R[]> {
  const out: R[] = [];
  let at = 0;
  await Promise.all(Array.from({ length: Math.min(Math.ceil(jobs.length / size), Math.max(1, Math.floor(availableParallelism() * 0.7))) }, () => new Promise<void>((done, failed) => {
    const child = fork(file, ['--worker']), next = () => { if (at >= jobs.length) { child.disconnect(); return; } child.send({ from: at, jobs: jobs.slice(at, at += size) }); };
    child.on('message', (m: { from: number; done: R[] }) => { m.done.forEach((v, i) => { out[m.from + i] = v; }); next(); });
    child.on('exit', (code) => (code ? failed(new Error('A worker crashed.')) : done()));
    next();
  })));
  return out;
}

export type Fight = { teams: [Entrant[], Entrant[]]; seed: number; skill?: [Skill, Skill] };
// Ships that came from another process are parsed once, because the engine remembers what it worked out for a parsed ship.
const parsed = new Map<string, ShipDesign>();
const known = (e: Entrant): Entrant => { if (Object.isFrozen(e.design)) return e; const k = JSON.stringify(e.design); if (!parsed.has(k)) parsed.set(k, parseDesign(e.design)); return { ...e, design: parsed.get(k)! }; };
/** 1 when the first side wins, 0 when it loses, half for a draw. */
export const fight = (f: Fight): number => fightOut(f).won;
/** Also which ships of the second side were shot down. */
export function fightOut({ teams, seed, skill }: Fight): { won: number; down: ShipDesign[] } {
  const setup: BattleSetup = { teams: [teams[0].map(known), teams[1].map(known)], goal: { kind: 'lastStanding' }, seed, ...(skill && { skill }) }, w = createBattle(setup), pilots = w.ships.map((_, i) => new Pilot(w, i));
  while (w.winner === null) { w.ships.forEach((s, i) => { s.controls = pilots[i].think(STEP); }); w.step(STEP); }
  return { won: w.winner === 0 ? 1 : w.winner === 1 ? 0 : 0.5, down: w.ships.filter((s) => s.team === 1 && !s.alive).map((s) => s.entrant.design) };
}
export const mean = (v: readonly number[]) => (v.length ? v.reduce((n, x) => n + x, 0) / v.length : NaN);
export const percent = (v: readonly number[] | number) => { const n = typeof v === 'number' ? v : mean(v); return Number.isNaN(n) ? '-' : `${Math.round(100 * n)}%`; };
