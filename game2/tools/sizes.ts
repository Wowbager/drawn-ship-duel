// Is there a size of a weapon that beats everything? Ships with nothing but one weapon in one size, against ships with any weapons in the original's sizes.
//   npm run balance:sizes                    frigates and cruisers, about a minute each
//   npm run balance:sizes -- cruiser cannon  one class, one symbol, more fights
//   npm run balance:sizes -- cruiser cannon 2x4 1x2  only these sizes, even more fights
import { CLASSES, FIELD_POINTS, FIELD_TYPES, pointsOf, type Fields, type ShipClass } from '../src/core/ship/classes.ts';
import { buildPrice } from '../src/core/economy/materials.ts';
import { seededRandom } from '../src/core/geometry.ts';
import type { ShipDesign, SymbolId } from '../src/core/ship/design.ts';
import { partInfo, partOf, sizeProblem } from '../src/core/ship/parts.ts';
import { shipStats } from '../src/core/ship/stats.ts';
import { build, WEAPON_LIST } from './builds.ts';
import { crew, fight, isWorker, mean, percent, serve, type Fight } from './crew.ts';

const SYMBOLS: SymbolId[] = ['cannon', 'shotgun', 'laser', 'rocket', 'missile', 'area', 'torpedo'], ALLROUND = [21, 20, 40, 19];
const usual = new Set(WEAPON_LIST.map((w) => `${w.symbol} ${w.w}x${w.h}`));
/** An all-round ship that uses up its class, or null when it can't pay for its shots. */
function ship(c: ShipClass, seed: number, weapon?: string, pairs = 1): ShipDesign | null {
  const per = ALLROUND.reduce((n, x, i) => n + x * FIELD_POINTS[FIELD_TYPES[i]], 0), fields = Object.fromEntries(FIELD_TYPES.map((t, i) => [t, 2 * Math.floor((ALLROUND[i] * c.points) / per / 2)])) as Fields;
  const gun = WEAPON_LIST.find((w) => w.id === weapon);
  if (gun) fields.weapon = pairs * 2 * gun.w * gun.h;
  while (pointsOf(fields) > c.points && fields.defence > 2) fields.defence -= 2;
  fields.energy += 2 * Math.floor((c.points - pointsOf(fields)) / 2);
  if (fields.energy < 4) return null;
  const { design } = build({ seed, fields, sizes: c.largest, weapon, pure: weapon ? true : undefined }), s = shipStats(design);
  return s.mounts.length && s.recharge > 0.3 && s.topSpeed > 2 ? design : null;
}
const ships = (c: ShipClass, seed: number, count: number, weapon?: string, pairs?: number) => { const out: ShipDesign[] = []; for (let k = 0; out.length < count && k < count * 20; k++) { const d = ship(c, seed + k, weapon, pairs); if (d) out.push(d); } return out; };

async function test(c: ShipClass, only: string[], sizes: string[], fights: number) {
  const rivals = ships(c, 5e6, 60), r = seededRandom(9), jobs: Fight[] = [], who: string[] = [], swapped: boolean[] = [], costs = new Map<string, number>();
  for (const symbol of SYMBOLS) if (!only.length || only.includes(symbol)) for (let w = 1; w <= 8; w++) for (let h = 1; h <= 8; h++) {
    const b = { symbol, w, h };
    if ((sizes.length && !sizes.includes(`${w}x${h}`)) || w * h > c.largest.weapon || sizeProblem(b) || !partInfo(partOf(b)).weapon) continue;
    // A large weapon only comes in large steps. So every size is tried with three amounts of weapon fields, and its best one counts.
    const about = [16, 22, 28].map((share) => Math.max(1, Math.round((share * c.points) / 190 / (2 * w * h))));
    for (const pairs of new Set(about)) {
      const id = `${symbol} ${w}x${h}`, key = `${id} ${pairs}`;
      WEAPON_LIST.push({ id, symbol, w, h });
      // The name of an ordinary weapon is never of this kind, so this finds the new one.
      const all = ships(c, 7e6, 20, id, pairs);
      WEAPON_LIST.pop();
      if (all.length) costs.set(key, mean(all.map((d) => Object.values(buildPrice(d)).reduce((n, v) => n + v, 0))));
      for (let z = 0; z < fights && all.length; z++) {
        const mine = { design: all[z % all.length], metal: 'plain' as const }, other = { design: rivals[Math.floor(r() * rivals.length)], metal: 'rust' as const }, turned = z % 2 === 1;
        jobs.push({ teams: turned ? [[other], [mine]] : [[mine], [other]], seed: z }); who.push(key); swapped.push(turned);
      }
    }
  }
  const won: Record<string, number[]> = {};
  (await crew<Fight, number>(import.meta.filename, jobs)).forEach((v, i) => { (won[who[i]] ??= []).push(swapped[i] ? 1 - v : v); });
  console.log(`${c.name}: wins of a ship with nothing but this weapon, * for the original's sizes, how many of them (), and what the ship costs in all`);
  const best = new Map<string, string>();
  for (const key of Object.keys(won)) { const id = key.replace(/ \d+$/, ''), had = best.get(id); if (!had || mean(won[key]) > mean(won[had])) best.set(id, key); }
  for (const [id, key] of [...best].sort((a, b) => mean(won[b[1]]) - mean(won[a[1]]))) console.log(`  ${percent(won[key]).padStart(4)} ${id}${usual.has(id) ? '*' : ''} (${2 * Number(key.split(' ').at(-1))})  ${Math.round(costs.get(key)!)}`);
}
if (isWorker) serve(fight);
else { const args = process.argv.slice(2), one = CLASSES.find((c) => args.includes(c.id)), only = SYMBOLS.filter((s) => args.includes(s)), sizes = args.filter((a) => /^\dx\d$/.test(a)); for (const c of one ? [one] : CLASSES.slice(1)) await test(c, only, sizes, sizes.length ? 120 : only.length ? 80 : 30); }
