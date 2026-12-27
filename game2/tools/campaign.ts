// Plays the whole campaign the way a decent player would, and shows how each mission went. Everyone's ships are flown by the computer.
//   npm run balance:campaign               players with mixed fleets of finished ready-made and sample ships
//   npm run balance:campaign -- weapons    players who use one weapon only (add its name for just that one); takes a few minutes
//   npm run balance:campaign -- 2          other players and fights
import { readFileSync } from 'node:fs';
import { buildPrice, MATERIALS } from '../src/core/economy/materials.ts';
import { stockText } from '../src/core/economy/yard.ts';
import { enemyFleet, MISSIONS, missionById } from '../src/core/campaign/progress.ts';
import { seededRandom } from '../src/core/geometry.ts';
import { CLASSES, classOf, type Fields, type ShipClass } from '../src/core/ship/classes.ts';
import { parseDesign, type ShipDesign } from '../src/core/ship/design.ts';
import { shipStats } from '../src/core/ship/stats.ts';
import { build, WEAPON_LIST } from './builds.ts';
import { crew, fight, isWorker, mean, percent, serve, type Fight } from './crew.ts';
import { FILLS, finished } from './fills.ts';
import { live, type Life, type Story } from './player.ts';

type Job = { life: Life } | { fight: Fight };
const PLAYERS = 16, AGAIN = [1, 2, 3, 4], WEAPONS = ['missile', 'missileVolley', 'lightRocket', 'heavyRocket', 'pulseCannon', 'neutronLarge', 'laserCannon', 'protonSmall', 'protonLong', 'quantum', 'antimatterTorpedo', 'shotgun'] as const;
const samples = () => CLASSES.map((c) => ({ ...parseDesign(JSON.parse(readFileSync(new URL(`./samples/${c.id}.json`, import.meta.url), 'utf8'))), name: `Sample ${c.id}` }));
const lives = async (list: Life[]) => (await crew<Job, Story>(import.meta.filename, list.map((life) => ({ life })), 1));
const fights = (list: Fight[]) => crew<Job, number>(import.meta.filename, list.map((f) => ({ fight: f })));

/** All plans in an order of the player's own. */
function taste(seed: number, all: ShipDesign[]): ShipDesign[] {
  const r = seededRandom(seed * 131 + 17);
  return withStarter(all.map((d) => [r(), d] as const).sort((a, b) => a[0] - b[0]).map(([, d]) => d));
}
/** The first materials buy nothing but plain ships, so everyone knows one of those. */
const plain = (d: ShipDesign) => MATERIALS.every((m) => m === 'metal' || !buildPrice(d)[m]), withStarter = (list: ShipDesign[]) => (list.some((d) => classOf(d)!.id === 'scout' && plain(d)) ? list : [...list, finished('wasp')[2]]);
/** The best few of many generated ships that carry nothing but one weapon. */
async function only(weapon: string, c: ShipClass, rivals: ShipDesign[], round: number): Promise<ShipDesign[]> {
  const shares = [[26, 28, 38, 8], [28, 16, 42, 14], [17, 20, 36, 27]], out: ShipDesign[] = [];
  for (let k = 0; out.length < 24 && k < 3000; k++) {
    const v = shares[k % 3], per = v[0] * 3 + v[1] + v[2] + v[3] * 3, [w, engine, , defence] = v.map((x) => 2 * Math.max(1, Math.round((x * c.points) / per / 2))), gun = WEAPON_LIST.find((x) => x.id === weapon)!, size = 2 * gun.w * gun.h;
    const fields: Fields = { weapon: Math.max(size, w - (w % size)), engine, energy: 0, defence };
    fields.energy = 2 * Math.floor((c.points - fields.weapon * 3 - engine - defence * 3) / 2);
    if (fields.energy < 2 || size / 2 > c.largest.weapon) continue;
    const made = build({ seed: round * 1e6 + k, fields, sizes: c.largest, weapon, pure: true }), s = shipStats(made.design);
    if (made.weapon === weapon && !made.side && s.recharge > 0.3 && s.fireSeconds > 1.5 && s.topSpeed > 3) out.push({ ...made.design, name: `${weapon} ${c.id}` });
  }
  if (!out.length) return [];
  const list = out.flatMap((d, i) => rivals.flatMap((o, k) => [1, 2].map((z): Fight => ({ teams: [[{ design: d, metal: 'plain' }], [{ design: o, metal: 'rust' }]], seed: i * 100 + k * 10 + z })))), won = await fights(list), each = rivals.length * 2;
  return out.map((d, i) => [mean(won.slice(i * each, (i + 1) * each)), d] as const).sort((a, b) => b[0] - a[0]).slice(0, 3).map(([, d]) => d);
}

async function report(stories: Story[]) {
  // Tries until won say little about the odds, so the fleets that first won fight again.
  const wins = stories.flatMap((s) => s.tries.filter((t) => t.won && !t.repeat)), again = wins.flatMap((t) => AGAIN.map((seed): Fight => { const m = missionById(t.mission)!; return { teams: [t.designs.map((design) => ({ design, metal: 'plain' })), enemyFleet({ wins: t.wins, bank: t.bank, found: [] }, m)], seed: seed * 1009, skill: ['hard', m.skill] }; })), odds = await fights(again);
  console.log('mission     tries  odds  after  fleet points  metal worth  a typical fleet');
  for (const m of MISSIONS) {
    const first = stories.map((s) => s.tries.filter((t) => t.mission === m.id && !t.repeat)).filter((t) => t.some((x) => x.won)), done = first.map((t) => t[t.length - 1]);
    if (!done.length) { console.log(`${m.id.padEnd(10)} never won`); continue; }
    const mine = wins.flatMap((t, i) => (t.mission === m.id ? odds.slice(i * AGAIN.length, (i + 1) * AGAIN.length) : [])), typical = done[Math.floor(done.length / 2)], worth = mean(done.map((t) => t.worth.metal));
    console.log(`${m.id.padEnd(10)} ${mean(first.map((t) => t.length)).toFixed(1).padStart(6)} ${percent(mine).padStart(5)} ${mean(done.map((t) => t.fight)).toFixed(0).padStart(6)} ${`${mean(done.map((t) => t.points)).toFixed(1)}/${mean(done.map((t) => t.allowed)).toFixed(0)}`.padStart(13)} ${worth.toFixed(0).padStart(12)}  ${typical.fleet.join(', ')}`);
  }
}
const summary = (stories: Story[]) => {
  const n = stories.map((s) => s.tries.length).sort((a, b) => a - b), end = stories.map((s) => s.tries[s.tries.length - 1]);
  return `${stories.filter((s) => s.finished).length} of ${stories.length} finished, fights ${mean(n).toFixed(0)} (${n[0]} to ${n[n.length - 1]}), of them lost ${percent(stories.flatMap((s) => s.tries.map((t) => Number(!t.won))))}, repeats ${percent(stories.flatMap((s) => s.tries.map((t) => Number(t.repeat))))}, worth at the end ${MATERIALS.map((m) => `${mean(end.map((t) => t.worth[m])).toFixed(0)} ${m}`).join(', ')}`;
};

if (isWorker) serve<Job, Story | number>((j) => ('life' in j ? live(j.life) : fight(j.fight)));
else {
  const args = process.argv.slice(2), round = Number(args.find((a) => /^\d+$/.test(a)) ?? 1), plans = [...Object.keys(FILLS).flatMap(finished), ...samples()];
  if (!args.includes('weapons')) {
    const stories = await lives(Array.from({ length: PLAYERS }, (_, i) => ({ seed: round * 1000 + i, ships: taste(round * 1000 + i, plans) })));
    await report(stories);
    console.log(`Mixed fleets: ${summary(stories)}`);
  } else {
    // Classes a weapon is too large for, and everything until its materials are found, use the ordinary plans after it.
    const list: Life[] = [], names = WEAPONS.filter((w) => !args.some((a) => (WEAPONS as readonly string[]).includes(a)) || args.includes(w)), each = 6;
    for (const weapon of names) {
      const own = (await Promise.all(CLASSES.map((c) => only(weapon, c, plans.filter((d) => classOf(d)!.id === c.id).slice(0, 5), round)))).flat();
      for (const d of own.filter((o, i) => own.findIndex((x) => x.name === o.name) === i)) console.log(`  ${d.name}: ${stockText(buildPrice(d))}`);
      for (let i = 0; i < each; i++) list.push({ seed: round * 1000 + 500 + i, most: 150, ships: withStarter([...own, ...taste(round * 1000 + i, plans).filter((d) => !own.some((o) => classOf(o) === classOf(d)))]) });
    }
    const stories = await lives(list);
    names.forEach((w, i) => console.log(`Only ${w}: ${summary(stories.slice(i * each, (i + 1) * each))}`));
  }
}
