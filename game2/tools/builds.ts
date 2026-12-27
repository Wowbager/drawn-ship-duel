/** Makes varied ships for balance tests: any mix of fields, any weapons, many shapes. The same recipe always gives the same ship. */
import { seededRandom } from '../src/core/geometry.ts';
import { parseDesign, type Block, type Point, type ShipDesign, type SymbolId } from '../src/core/ship/design.ts';
import type { Fields } from '../src/core/ship/classes.ts';

/** Largest block of each field type, in fields. */
export type Sizes = Fields;
export type Weapon = { id: string; symbol: SymbolId; w: number; h: number; sideways?: boolean };
/** Everything a player can have, in the original's sizes. */
export const WEAPON_LIST: Weapon[] = [
  { id: 'pulseSmall', symbol: 'cannon', w: 1, h: 1, sideways: true }, { id: 'lightning', symbol: 'laser', w: 1, h: 1 },
  { id: 'pulseCannon', symbol: 'cannon', w: 1, h: 2, sideways: true }, { id: 'lightRocket', symbol: 'rocket', w: 1, h: 2 }, { id: 'missile', symbol: 'missile', w: 1, h: 2, sideways: true }, { id: 'missileVolley', symbol: 'missile', w: 2, h: 1 },
  { id: 'neutronShort', symbol: 'cannon', w: 1, h: 3, sideways: true }, { id: 'laserCannon', symbol: 'laser', w: 1, h: 3, sideways: true }, { id: 'heavyRocket', symbol: 'rocket', w: 1, h: 3 }, { id: 'smallWeb', symbol: 'area', w: 1, h: 3 },
  { id: 'neutronLong', symbol: 'cannon', w: 1, h: 4, sideways: true }, { id: 'laserBeam', symbol: 'laser', w: 2, h: 2 }, { id: 'pulsar', symbol: 'area', w: 2, h: 2 }, { id: 'plasmaWeb', symbol: 'area', w: 1, h: 4 },
  { id: 'neutronLarge', symbol: 'cannon', w: 2, h: 3 }, { id: 'shotgun', symbol: 'shotgun', w: 2, h: 3, sideways: true }, { id: 'acidRocket', symbol: 'area', w: 3, h: 2 },
  { id: 'protonSmall', symbol: 'torpedo', w: 1, h: 2, sideways: true }, { id: 'protonTwin', symbol: 'torpedo', w: 1, h: 3 }, { id: 'protonLong', symbol: 'torpedo', w: 1, h: 4 }, { id: 'quantum', symbol: 'torpedo', w: 2, h: 3 }, { id: 'antimatterTorpedo', symbol: 'torpedo', w: 2, h: 4 },
];
export type Recipe = { seed: number; fields: Fields; sizes: Sizes; /** Main weapon by name; any that fits when left out. */ weapon?: string;
  /** Only the main weapon, and just one of it, on the middle line. `fields.weapon` has to be its size. */ single?: true;
  /** Only the main weapon, in pairs. */ pure?: true;
  /** Exactly these boosters, taken from the energy fields. Left out, a ship may get some by chance. */ boosters?: Partial<Record<BoosterId, number>> };
/** Name and size of a booster; antimatter is a reactor, but tested the same way. */
const BOOSTERS = { reloader1: ['reloader', 1, 1], reloader2: ['reloader', 2, 2], amplifier1: ['amplifier', 1, 1], amplifier2: ['amplifier', 2, 2], range: ['rangeExtender', 2, 2], antimatter: ['antimatter', 3, 3] } as const satisfies Record<string, readonly [SymbolId, number, number]>;
export type BoosterId = keyof typeof BOOSTERS;
export type Build = { design: ShipDesign; weapon: string; second: string; side: boolean };

type Piece = { symbol: SymbolId; w: number; h: number; side?: true; at: number };

/** One half of the ship is made and mirrored, so everything comes in pairs. */
export function build({ seed, fields, sizes, weapon, single, pure, boosters: chosen }: Recipe): Build {
  const r = seededRandom(seed), pick = <T>(a: readonly T[]): T => a[Math.floor(r() * a.length)], half: Piece[] = [], centre: Piece[] = [];
  const fits = WEAPON_LIST.filter((w) => w.w * w.h <= sizes.weapon && w.w * w.h * (single ? 1 : 2) <= Math.max(single ? 1 : 2, fields.weapon));
  const main = fits.find((w) => w.id === weapon) ?? pick(fits), other = r() < 0.4 && !pure ? pick(fits) : main;
  let side = !single && !!main.sideways && r() < 0.2 && !pure;
  // A single weapon of width 1 needs a middle column; everything else has a middle line.
  const column = !!single && main.w % 2 === 1;
  // 0 is the nose and 1 the tail, with some disorder, so that no two ships are laid out alike.
  const place = (at: number) => at + (r() - 0.5) * 0.35, add = (p: Omit<Piece, 'at'>, at: number) => half.push({ ...p, at: place(at) });
  if (single) centre.push({ symbol: main.symbol, w: main.w, h: main.h, at: 0 });
  let left = single ? 0 : fields.weapon / 2, turn = 0;
  // Weapons that fire to the side need aiming units, which take weapon fields themselves.
  const units = Math.ceil(left / 5);
  if (side && left - units < main.w * main.h) side = false;
  if (side) { for (let i = 0; i < units; i++) add({ symbol: 'aimingUnit', w: 1, h: 1 }, 0.3); left -= units; }
  // With a middle column an odd field can stand in it.
  const odd = (n: number, symbol: SymbolId, at: number) => { if (column && n % 2) centre.push({ symbol, w: 1, h: 1, at }); return Math.floor(n / 2); };
  while (left >= 1) {
    const want = turn++ % 2 && other !== main ? other : main, w = want.w * want.h <= left ? want : fits.filter((f) => f.w * f.h <= left).sort((a, b) => b.w * b.h - a.w * a.h)[0];
    if (!w) break;
    add({ symbol: w.symbol, w: w.w, h: w.h, ...(side && w === main && { side: true as const }) }, 0.15); left -= w.w * w.h;
  }
  // Squares as large as allowed, or sometimes smaller ones.
  const squares = (n: number, most: number, of: (k: number) => SymbolId, at: number) => {
    while (n >= 1) { let k = Math.min(Math.floor(Math.sqrt(most)), Math.floor(Math.sqrt(n))); if (k > 1 && r() < 0.15) k--; add({ symbol: of(k), w: k, h: k }, at); n -= k * k; }
  };
  const shields = r() < 0.35 ? 0.3 + r() * 0.7 : 0, tanks = r() < 0.2 ? 0.5 : 0;
  squares(odd(fields.defence, 'armour', 0.35), sizes.defence, () => (r() < shields ? 'energyShield' : r() < tanks ? 'armouredTank' : r() < 0.08 ? 'reactiveArmour' : 'armour'), 0.35);
  const reactors = 0.35 + r() * 0.35, boosters = r() < 0.4 && !chosen ? 0.15 : 0, generators = shields && r() < 0.6 ? 0.15 : 0;
  let first = true, energy = fields.energy;
  for (const [id, n] of Object.entries(chosen ?? {})) {
    const [symbol, w, h] = BOOSTERS[id as BoosterId], cells = symbol === 'antimatter' ? 5 : w * h;
    for (let k = 0; k < Math.floor(n / 2); k++) add({ symbol, w, h }, 0.45);
    // One left over goes in the middle, if it fits there.
    if (n % 2) { if (w !== (column ? 1 : 2)) throw new Error(`${id} can't stand alone in the middle.`); centre.push({ symbol, w, h, at: 0.45 }); }
    energy -= n * cells;
  }
  if (energy < 0) throw new Error('More boosters than energy fields.');
  squares(odd(energy, 'reactor', 0.55), sizes.energy, (k) => { if (first) { first = false; return 'reactor'; } const v = r(); return k < 3 && v < boosters ? pick(['reloader', 'amplifier'] as const) : v < boosters + generators ? 'shieldGenerator' : r() < reactors ? 'reactor' : 'tank'; }, 0.55);
  let push = odd(fields.engine, 'engine', 0.95);
  const turners = 0.25 + r() * 0.5;
  while (push >= 1) {
    const [w, h] = push >= 9 && sizes.engine >= 9 ? [3, 3] : sizes.engine >= 2 && push >= 2 && r() < turners ? [2, 1] : push >= 4 && sizes.engine >= 4 ? [2, 2] : push >= 2 && sizes.engine >= 2 ? [1, 2] : [1, 1];
    add({ symbol: 'engine', w, h }, 0.9); push -= w * h;
  }

  // Rows fill up from the nose. `wide` is half the width in squares: small gives needles, large gives wings.
  const total = half.reduce((n, p) => n + p.w * p.h, 0), widest = Math.max(1, ...half.map((p) => p.w)), wide = Math.max(widest, Math.min(12, Math.round(Math.sqrt(total) * (0.55 + r() * 0.95))));
  const taken = new Set<string>(), blocks: Block[] = [], skyline = Array<number>(wide).fill(0);
  const put = (p: Piece, x: number, y: number) => {
    for (let i = 0; i < p.w; i++) for (let j = 0; j < p.h; j++) taken.add(`${x + i},${y + j}`);
    blocks.push({ symbol: p.symbol, x: x + (column ? 1 : 0), y, w: p.w, h: p.h, ...(p.side && { side: 'right' as const }) }, { symbol: p.symbol, x: -x - p.w, y, w: p.w, h: p.h, ...(p.side && { side: 'left' as const }) });
  };
  // The middle comes first: a column of its own, or a strip two wide that both halves share.
  let down = 0;
  for (const p of centre.sort((a, b) => a.at - b.at)) { blocks.push({ symbol: p.symbol, x: column ? 0 : -1, y: down, w: p.w, h: p.h }); down += p.h; if (!column) { for (let j = 1; j <= p.h; j++) taken.add(`0,${down - j}`); skyline[0] = down; } }
  half.sort((a, b) => a.at - b.at);
  for (const p of half.filter((q) => !q.side)) {
    const spots = Array.from({ length: wide - p.w + 1 }, (_, x) => ({ x, y: Math.max(...skyline.slice(x, x + p.w)) })), low = Math.min(...spots.map((s) => s.y)), s = pick(spots.filter((q) => q.y <= low + (r() < 0.2 ? 1 : 0)));
    put(p, s.x, s.y); for (let i = 0; i < p.w; i++) skyline[s.x + i] = s.y + p.h;
  }
  const extent = () => { const e: number[] = []; for (const c of taken) { const [x, y] = c.split(',').map(Number); e[y] = Math.max(e[y] ?? 0, x + 1); } return e; };
  // Side guns stand on the outer edge.
  let y = 1;
  for (const p of half.filter((q) => q.side)) { const e = extent(); put(p, Math.max(0, ...Array.from({ length: p.h }, (_, i) => e[y + i] ?? 0)), y); y += p.h; }
  const e = extent(), rows = Array.from({ length: Math.max(e.length, column ? down : 0) }, (_, i) => e[i] ?? (column ? 0 : 1)), right: Point[] = rows.flatMap((x, i): Point[] => [[x + (column ? 1 : 0), i], [x + (column ? 1 : 0), i + 1]]);
  const hull: Point[] = [...right, ...right.map(([x, v]): Point => [column ? 1 - x : -x, v]).reverse()].filter((p, i, a) => { const b = a[(i + a.length - 1) % a.length], c = a[(i + 1) % a.length]; return !((p[0] === b[0] && p[0] === c[0]) || (p[1] === b[1] && p[1] === c[1])); });
  return { design: parseDesign({ version: 2, name: `Test ${seed}`, hull: [hull], blocks }), weapon: main.id, second: other.id, side };
}
