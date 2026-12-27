// Does a modifier make an awkward ship about as good as a compact one of the same class points? Computer fights between generated ships.
//   npm run balance:modifiers        every class and level
//   npm run balance:modifiers -- 2   other ships and fights; add a class for just that one
// `light` changes nothing in a fight, so for it look at the price: the metal it saves should be about what the ship loses.
import { buildPrice } from '../src/core/economy/materials.ts';
import { seededRandom } from '../src/core/geometry.ts';
import { CLASSES, classOf, fieldType, type Fields, type ShipClass } from '../src/core/ship/classes.ts';
import { parseDesign, type Block, type Point, type ShipDesign } from '../src/core/ship/design.ts';
import { LEVELS, levels, modsFor, SOURCES, type ModId, type Mods, type Source } from '../src/core/ship/modifiers.ts';
import { shipStats } from '../src/core/ship/stats.ts';
import { build } from './builds.ts';
import { FORMS, onArms } from './arms.ts';
import { crew, fight, isWorker, mean, percent, serve, type Fight } from './crew.ts';

const SHIPS = 60, FIGHTS = 240, SHARES = [[26, 28, 38, 8], [28, 16, 42, 14], [17, 18, 36, 27], [21, 20, 40, 19]];
const even = (v: number) => 2 * Math.max(1, Math.round(v / 2));
/** Ships that use up the class, made with blocks no larger than `sizes`. */
function* ships(c: ShipClass, sizes: Fields, seed: number): Generator<ShipDesign> {
  for (let k = 0; k < 1500; k++) {
    const [w, e, , d] = SHARES[k % SHARES.length].map((x, _, v) => even((x * c.points) / (3 * v[0] + v[1] + v[2] + 3 * v[3]))), fields: Fields = { weapon: w, engine: e, defence: d, energy: 0 };
    fields.energy = 2 * Math.floor((c.points - 3 * (w + d) - e) / 2);
    if (fields.energy < 2) continue;
    const { design } = build({ seed: seed + k, fields, sizes });
    if (classOf(design)?.id !== c.id) continue;
    const s = shipStats(design);
    if (s.recharge > 0.3 && s.fireSeconds > 1 && s.topSpeed > 2 && s.mounts.length) yield design;
  }
}
/** The same blocks laid out anew, `half` squares wide on each side: weapons from the nose, engines from the tail, `gap` squares apart, the rest in between. */
function laidOut(d: ShipDesign, half: number, gap: number): ShipDesign | null {
  const right = d.blocks.filter((b) => b.x >= 0), far = (b: Block) => ['weapon', 'engine'].includes(fieldType(b)), size = (b: Block) => b.w * b.h;
  const first = right.filter(far).sort((a, b) => size(b) - size(a)), rest = right.filter((b) => !far(b)).sort((a, b) => size(b) - size(a));
  if (Math.max(...right.map((b) => b.w)) > half) return null;
  tall: for (let h = Math.ceil(right.reduce((n, b) => n + size(b), 0) / half); h < 60; h++) {
    const put: Block[] = [], clear = (x: number, y: number, b: Block, o: Block, g: number) => x >= o.x + o.w + g || o.x >= x + b.w + g || y >= o.y + o.h + g || o.y >= y + b.h + g;
    for (const b of [...first, ...rest]) {
      const g = far(b) ? gap : 0, spots: [number, number][] = [];
      // From the outside in, so that the middle stays free for the rest.
      for (let y = 0; y + b.h <= h; y++) for (let x = half - b.w; x >= (far(b) ? Math.ceil(g / 2) : 0); x--) spots.push([x, y]);
      if (fieldType(b) === 'engine') spots.sort((p, q) => q[1] - p[1] || q[0] - p[0]);
      const at = spots.find(([x, y]) => put.every((o) => clear(x, y, b, o, far(b) && far(o) ? g : 0)));
      if (!at) continue tall;
      put.push({ ...b, x: at[0], y: at[1] });
    }
    const other = { left: 'right', right: 'left' } as const;
    return parseDesign({ ...d, hull: [[[-half, 0], [half, 0], [half, h], [-half, h]]], blocks: put.flatMap((b) => [b, { ...b, x: -b.x - b.w, ...(b.side && { side: other[b.side] }) }]) });
  }
  return null;
}
/** The most compact layout with weapons and engines `n` squares apart, if there is one. */
function spread(s: Ship, n: number): Ship[] {
  for (const half of [3, 4, 5, 6, 7, 8, 9, 10]) {
    const d = laidOut(s.design, half, n);
    if (d && levels(d).apart === n) return [{ design: d, from: s.design }];
  }
  return [];
}
/** The same ship in a larger hull. */
function roomier(d: ShipDesign, by: number): ShipDesign {
  const all = d.hull[0], mid = (k: 0 | 1) => (Math.min(...all.map((p) => p[k])) + Math.max(...all.map((p) => p[k]))) / 2, x = mid(0), y = mid(1);
  return parseDesign({ ...d, hull: [all.map((p): Point => [x + (p[0] - x) * by, y + (p[1] - y) * by])] });
}
type Ship = { design: ShipDesign; /** The compact ship it was made from. */ from?: ShipDesign };
const take = (all: Iterable<ShipDesign>, ok: (d: ShipDesign) => boolean, most = SHIPS): Ship[] => { const out: Ship[] = []; for (const design of all) { if (ok(design)) out.push({ design }); if (out.length >= most) break; } return out; };

async function test(c: ShipClass, round: number) {
  const compact = take(ships(c, c.largest, round * 1e6), (d) => levels(d).mixed === 0 && levels(d).space === 0), withTanks = take(ships(c, c.largest, round * 1e6 + 5e5), (d) => d.blocks.filter((b) => b.symbol === 'tank' || b.symbol === 'armouredTank').length >= 4, 24), r = seededRandom(round * 31 + c.points), rivals = Array.from({ length: FIGHTS }, () => compact[Math.floor(r() * compact.length)].design);
  const rows: { name: string; ships: Ship[]; mods: Mods }[] = [{ name: 'compact', ships: compact, mods: {} }];
  for (let n = 1; n <= LEVELS.most; n++) {
    // The rivals are the same in every row, so rows can be compared.
    // Smaller blocks for some or all kinds of field, until enough ships of this level were found.
    const largest = c.largest, small: Fields[] = [{ ...largest, defence: 1 }, { ...largest, energy: 4, defence: 4 }, { ...largest, energy: 1 }, { ...largest, energy: 4, defence: 1 }, { ...largest, energy: 1, defence: 1, engine: 1 }].map((s) => ({ ...s, energy: Math.min(s.energy, largest.energy), defence: Math.min(s.defence, largest.defence) }));
    const groups: Record<Source, Ship[]> = {
      mixed: largest.energy < 4 ? [] : small.flatMap((s, i) => take(ships(c, s, round * 1e6 + (i + 1) * 1e5), (d) => levels(d).mixed === n && levels(d).space === 0, SHIPS / 4)),
      apart: compact.flatMap((s) => spread(s, n)),
      // Only ships with enough tanks can put some at the end of every arm.
      arms: withTanks.flatMap((s, i) => { const forms = FORMS[n as 1 | 2 | 3], d = onArms(s.design, forms[i % forms.length], n); return d ? [{ design: d, from: s.design }] : []; }),
      space: compact.flatMap((s): Ship[] => { for (let by = 1; by < 1.8; by += 0.02) { const d = roomier(s.design, by); if (levels(d).space === n) return [{ design: roomier(s.design, by + 0.03), from: s.design }]; } return []; }),
    };
    for (const source of SOURCES) if (groups[source].length >= 8) for (const id of [null, ...modsFor(source)] as (ModId | null)[]) rows.push({ name: `${source} ${n} ${id ?? 'without'}`, ships: groups[source], mods: id ? { id } : {} });
  }
  const list: Fight[] = rows.filter((x) => !x.name.endsWith('light')).flatMap((x) => Array.from({ length: FIGHTS }, (_, z): Fight => ({ seed: round * 1e4 + z, teams: [[{ design: x.ships[z % x.ships.length].design, metal: 'plain', mods: x.mods }], [{ design: rivals[z], metal: 'rust' }]] })));
  const won = await crew<Fight, number>(import.meta.filename, list);
  let at = 0, before = 0;
  console.log(`${c.name}: wins against compact ships`);
  for (const x of rows) {
    const light = x.name.endsWith('light'), wins = light ? before : mean(won.slice(at, at += FIGHTS));
    if (x.name.endsWith('without')) before = wins;
    const pairs = x.ships.filter((s) => s.from), metal = pairs.length ? mean(pairs.map((s) => buildPrice(s.design, x.mods).metal / buildPrice(s.from!).metal)) : NaN;
    console.log(`  ${x.name.padEnd(18)} ${percent(wins).padStart(4)}   ${String(x.ships.length).padStart(2)} ships${pairs.length ? `   ${percent(metal)} of the metal` : ''}`);
  }
}
if (isWorker) serve(fight);
else { const round = Number(process.argv[2] ?? 1); for (const c of CLASSES.filter((x) => !process.argv[3] || x.id === process.argv[3])) await test(c, round); }
