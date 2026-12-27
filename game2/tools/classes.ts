// Are ships of one class about equally strong, whatever their mix of fields? Computer fights between generated ships that use up their class limit.
//   npm run balance:classes              all classes
//   npm run balance:classes -- frigate   one class
//   npm run balance:classes -- frigate 2 other ships and fights
import { fork } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { Pilot } from '../src/core/battle/pilot.ts';
import { STEP } from '../src/core/battle/types.ts';
import { createBattle } from '../src/core/battle/world.ts';
import { seededRandom } from '../src/core/geometry.ts';
import { CLASSES, FIELD_TYPES, FIELD_POINTS, pointsOf, type Fields, type ShipClass } from '../src/core/ship/classes.ts';
import type { ShipDesign } from '../src/core/ship/design.ts';
import { shipStats } from '../src/core/ship/stats.ts';
import { build, type Recipe } from './builds.ts';

type Side = { recipe: Recipe; count: number };
type Fight = { sides: [Side, Side]; seed: number };
type Ship = { recipe: Recipe; weapon: string };

const made = new Map<string, ShipDesign>();
const design = (r: Recipe) => { const k = JSON.stringify(r); if (!made.has(k)) made.set(k, build(r).design); return made.get(k)!; };
/** 1 when the first side wins, 0 when it loses, half for a draw. */
function play({ sides, seed }: Fight): number {
  const team = (s: Side, metal: 'plain' | 'rust') => Array.from({ length: s.count }, () => ({ design: design(s.recipe), metal }));
  const w = createBattle({ teams: [team(sides[0], 'plain'), team(sides[1], 'rust')], goal: { kind: 'lastStanding' }, seed }), pilots = w.ships.map((_, i) => new Pilot(w, i));
  while (w.winner === null) { w.ships.forEach((s, i) => { s.controls = pilots[i].think(STEP); }); w.step(STEP); }
  return w.winner === 0 ? 1 : w.winner === 1 ? 0 : 0.5;
}
async function run(fights: Fight[]): Promise<number[]> {
  const out: number[] = [], size = 20;
  let at = 0;
  await Promise.all(Array.from({ length: Math.max(1, Math.floor(availableParallelism() * 0.7)) }, () => new Promise<void>((done, failed) => {
    const child = fork(import.meta.filename, ['--worker']);
    const next = () => { if (at >= fights.length) { child.disconnect(); return; } child.send({ from: at, fights: fights.slice(at, at += size) }); };
    child.on('message', (m: { from: number; won: number[] }) => { m.won.forEach((v, i) => { out[m.from + i] = v; }); next(); });
    child.on('exit', (code) => (code ? failed(new Error('A fight crashed.')) : done()));
    next();
  })));
  return out;
}

/** Shares of weapon, engine, energy and defence fields that people would recognise. */
const KINDS: Record<string, number[]> = { raider: [26, 28, 38, 8], gunship: [28, 16, 42, 14], tank: [17, 16, 36, 31], allround: [21, 20, 40, 19], runner: [16, 34, 42, 8] };
/** Ships with these shares that use up the limit, with any weapons and shapes. Only ones worth flying: they refill, and fire for at least a second. */
function ships(c: ShipClass, mix: () => number[], count: number, seed: number): Ship[] {
  const out: Ship[] = [];
  for (let k = 0; out.length < count && k < 40000; k++) {
    const v = mix(), per = v.reduce((n, x, i) => n + x * FIELD_POINTS[FIELD_TYPES[i]], 0);
    // In pairs, because the ships are the same on both sides. What is left goes into energy.
    const fields = Object.fromEntries(FIELD_TYPES.map((t, i) => [t, Math.max(t === 'defence' ? 0 : 2, 2 * Math.round((v[i] * c.points) / per / 2))])) as Fields;
    for (let guard = 0; pointsOf(fields) > c.points && guard < 9; guard++) { const t = pointsOf(fields) - c.points > 2 && fields.defence > 2 ? 'defence' : 'energy'; if (fields[t] > 2) fields[t] -= 2; }
    if (pointsOf(fields) > c.points) continue;
    fields.energy += 2 * Math.floor((c.points - pointsOf(fields)) / 2);
    const recipe = { seed: seed + k, fields, sizes: c.largest }, b = build(recipe), s = shipStats(b.design);
    if (s.recharge > 0.3 && s.fireSeconds > 1 && s.topSpeed > 2 && s.mounts.length) out.push({ recipe, weapon: b.side ? `${b.weapon} at the side` : b.weapon });
  }
  return out;
}
const percent = (all: number[]) => `${Math.round((100 * all.reduce((n, v) => n + v, 0)) / all.length)}%`;

async function test(c: ShipClass, round: number) {
  const names = Object.keys(KINDS), groups = names.map((n, i) => ships(c, () => KINDS[n], 80, round * 1e8 + (i + 1) * 1e6)), r = seededRandom(round), fights: Fight[] = [], who: [string, string, string, string, boolean][] = [];
  names.forEach((a, i) => names.slice(i + 1).forEach((b, k) => { for (let z = 0; z < 400; z++) {
    const x = groups[i][z % groups[i].length], other = groups[i + 1 + k], y = other[Math.floor(r() * other.length)], turned = z % 2 === 1, sides: [Side, Side] = [{ recipe: x.recipe, count: 1 }, { recipe: y.recipe, count: 1 }];
    fights.push({ sides: turned ? [sides[1], sides[0]] : sides, seed: round * 10000 + z }); who.push([a, b, x.weapon, y.weapon, turned]);
  } }));
  const kinds: Record<string, number[]> = {}, weapons: Record<string, number[]> = {};
  (await run(fights)).forEach((won, i) => { const [a, b, wa, wb, turned] = who[i], v = turned ? 1 - won : won; for (const [all, key, w] of [[kinds, a, v], [kinds, b, 1 - v], [weapons, wa, v], [weapons, wb, 1 - v]] as const) (all[key] ??= []).push(w); });
  console.log(`${c.name}, ${c.points} points`);
  for (const [i, n] of names.entries()) { const f = groups[i][0].recipe.fields; console.log(`  ${n.padEnd(9)} wins ${percent(kinds[n]).padStart(4)}   weapon ${f.weapon}, engine ${f.engine}, energy ${f.energy}, defence ${f.defence}`); }
  console.log(`  by weapon: ${Object.entries(weapons).filter(([, v]) => v.length >= 80).sort((a, b) => b[1].reduce((n, x) => n + x, 0) / b[1].length - a[1].reduce((n, x) => n + x, 0) / a[1].length).map(([n, v]) => `${n} ${percent(v)}`).join(', ')}`);
}
/** Fleets that cost the same, small ships against one large one. */
async function classes(a: ShipClass, b: ShipClass, round: number) {
  const r = seededRandom(round + 50), mix = () => KINDS.allround.map((v) => v * (0.7 + 0.6 * r())), small = ships(a, mix, 100, round * 1e8 + 7e6), large = ships(b, mix, 100, round * 1e8 + 8e6), even = b.fleet / a.fleet;
  for (const n of new Set([Math.floor(even), Math.ceil(even)])) {
    const won = await run(Array.from({ length: 400 }, (_, z): Fight => ({ sides: [{ recipe: small[z % small.length].recipe, count: n }, { recipe: large[Math.floor(r() * large.length)].recipe, count: 1 }], seed: round * 10000 + z })));
    console.log(`${n} × ${a.name} (${n * a.fleet} fleet points) against one ${b.name} (${b.fleet}): wins ${percent(won)}`);
  }
}

if (process.argv[2] === '--worker') process.on('message', (m: { from: number; fights: Fight[] }) => { process.send!({ from: m.from, won: m.fights.map(play) }); });
else {
  const args = process.argv.slice(2), round = Number(args.find((a) => /^\d+$/.test(a)) ?? 1), chosen = CLASSES.filter((c) => !args.some((a) => /^[a-z]/.test(a)) || args.includes(c.id));
  if (!chosen.length) console.log(`Classes: ${CLASSES.map((c) => c.id).join(', ')}`);
  for (const c of chosen) await test(c, round);
  if (chosen.length === CLASSES.length) for (let i = 0; i + 1 < CLASSES.length; i++) await classes(CLASSES[i], CLASSES[i + 1], round);
}
