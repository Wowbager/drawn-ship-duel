/**
 * What a player could draw or build with what they have: the field counts of a cheat sheet, filled with parts that are unlocked and paid for.
 * A list of boxes, not a design: where they go is up to the player.
 */
import { CHEAT_SHEETS, type CheatSheet } from '../ship/cheatsheets.ts';
import { CLASSES, classPoints, classRank, fieldType, shipClass, type ClassId } from '../ship/classes.ts';
import type { Block, ShipDesign, SymbolId } from '../ship/design.ts';
import { fieldsOf, PART_IDS, partInfo, partOf, sizeProblem } from '../ship/parts.ts';
import { shipStats } from '../ship/stats.ts';
import { blockPrice, covers, HULL_METAL, MATERIALS, needsOf, plus, stock, type Stock } from './materials.ts';
import { lockOf, type Means, type Unlocks } from './yard.ts';

export type Piece = { symbol: SymbolId; w: number; h: number; n: number };
export type Idea = { sheet: CheatSheet; pieces: Piece[]; /** Parts and about as much hull as they need. */ price: Stock; points: number };

/** A drawn hull is a little larger than the boxes in it. */
const HULL = 1.35;
/** Less firing than this is too short to learn anything from, and a slow refill is dull. */
const FIRE = 1.6, REFILL = 12;

/** The boxes in one row, only to ask the rules what they can do together. */
function inARow(pieces: readonly Piece[]): ShipDesign {
  let x = 0;
  const blocks: Block[] = pieces.flatMap((p) => Array.from({ length: p.n }, () => { const b: Block = { symbol: p.symbol, x, y: 0, w: p.w, h: p.h }; x += p.w; return b; }));
  const tall = Math.max(1, ...blocks.map((b) => b.h));
  return { version: 2, name: 'Idea', blocks, hull: [[[0, 0], [x, 0], [x, tall], [0, tall]]] };
}
const cost = (pieces: readonly Piece[]): Stock => {
  const parts = pieces.reduce((sum, p) => plus(sum, blockPrice(p), p.n), stock({})), squares = pieces.reduce((n, p) => n + p.w * p.h * p.n, 0);
  return { ...parts, metal: Math.ceil(parts.metal + squares * HULL * HULL_METAL) };
};
/** So many squares of one part in few boxes: as many large ones as fit, then smaller ones for the rest. `most` is the largest box in squares. */
function boxes(symbol: SymbolId, squares: number, most: number): Piece[] {
  const out: Piece[] = [];
  for (const [w, h] of [[3, 3], [2, 2], [1, 2], [1, 1]] as const) {
    const n = w * h <= most ? Math.floor(squares / (w * h)) : 0;
    if (n) out.push({ symbol, w, h, n });
    squares -= n * w * h;
  }
  return out;
}
/** Weapons in their good sizes, the most precious first. A gun of a single square is too little for any ship. */
const GUNS: readonly Piece[] = PART_IDS.filter((id) => partInfo(id).weapon && !partInfo(id).enemyOnly).flatMap((id) => partInfo(id).sizes.filter(([w, h]) => w * h > 1).map(([w, h]): Piece => ({ symbol: partInfo(id).symbol, w, h, n: 1 })))
  .map((p) => ({ p, price: blockPrice(p) }))
  .sort((a, b) => { for (const m of [...MATERIALS].reverse()) if (a.price[m] !== b.price[m]) return b.price[m] - a.price[m]; return 0; }).map((x) => x.p);

/** Boxes that fit the sheet, can be paid, and make a ship that works. Null when there are none. */
function fill(sheet: CheatSheet, gun: Piece, c: ClassId, m: Means): Idea | null {
  const { largest, points } = shipClass(c), n = Math.floor(sheet.fields.weapon / fieldsOf(gun)), f = sheet.fields;
  if (!n || lockOf({ ...gun, x: 0, y: 0 }, m) || fieldsOf(gun) > largest.weapon) return null;
  // One large box beats several small ones, but large ones need crystal, so smaller ones come next.
  // Nobody wants to draw thirty single squares.
  for (const most of [9, 4, 2]) {
    const piece = (symbol: SymbolId, t: 'energy' | 'engine' | 'defence', squares: number) => boxes(symbol, squares, Math.min(most, largest[t]));
    let best: { pieces: Piece[]; worth: number } | null = null;
    for (const share of [0.3, 0.4, 0.5, 0.6, 0.7]) {
      const reactors = Math.max(1, Math.round(f.energy * share)), pieces = [{ ...gun, n }, ...piece('reactor', 'energy', reactors), ...piece('tank', 'energy', f.energy - reactors), ...piece('engine', 'engine', f.engine), ...piece('armour', 'defence', f.defence)];
      if (!covers(m.bank, cost(pieces)) || pieces.some((p) => lockOf({ ...p, x: 0, y: 0 }, m))) continue;
      const s = shipStats(inARow(pieces));
      if (s.fireSeconds < FIRE || s.refillSeconds > REFILL) continue;
      const worth = s.fireSeconds / (s.fireSeconds + s.refillSeconds) + Math.min(s.fireSeconds, 6) / 12;
      if (!best || worth > best.worth) best = { pieces, worth };
    }
    if (best) { const used = classPoints(inARow(best.pieces)); if (used <= points) return { sheet, pieces: best.pieces, price: cost(best.pieces), points: used }; }
  }
  return null;
}
/** One idea for each sheet that can be paid for, each with another weapon as long as there are any. */
export function ideas(m: Means, c: ClassId): Idea[] {
  const out: Idea[] = [], seen = new Set<string>();
  for (const sheet of CHEAT_SHEETS[c]) {
    let same: Idea | null = null, idea: Idea | null = null;
    for (const g of GUNS) { const i = fill(sheet, g, c, m); if (i && !seen.has(partOf(g))) { idea = i; break; } same ??= i; }
    idea ??= same;
    if (idea) { out.push(idea); seen.add(partOf(idea.pieces[0])); }
  }
  return out;
}
/** The largest class the player can pay a whole ship of. */
export const bestIdeas = (m: Means): { classId: ClassId; list: Idea[] } | null => {
  for (const classId of [...m.classes].reverse()) { const list = ideas(m, classId); if (list.length) return { classId, list }; }
  return null;
};

/** Where nothing has to be paid or found, as in quick battles. */
const FREE: Means = { bank: Object.fromEntries(MATERIALS.map((m) => [m, 1e6])) as Stock, found: MATERIALS, classes: CLASSES.map((c) => c.id) };
/** A list of boxes for every sheet of a class. What the player can pay for comes from `ideas`; the others use only found parts too, but `short` says that metal is missing. */
export function listsFor(c: ClassId, means: Means | null): (Idea & { short: boolean })[] {
  const m = means ?? FREE, own = ideas(m, c), later = own.length < CHEAT_SHEETS[c].length ? ideas({ ...m, bank: { ...m.bank, metal: 1e6 } }, c) : [];
  return CHEAT_SHEETS[c].flatMap((s): (Idea & { short: boolean })[] => { const is = (i: Idea) => i.sheet.id === s.id, now = own.find(is), then = later.find(is); return now ? [{ ...now, short: false }] : then ? [{ ...then, short: true }] : []; });
}

export type Drawable = { symbol: SymbolId; /** The smallest box that works. */ w: number; h: number; /** Squares of the largest box. */ most: number; /** Every size it can have, wide and high, the smallest first. */ sizes: readonly (readonly [w: number, h: number])[]; /** What has to happen first, or null when it can be drawn now. */ no: string | null };
/** No single box is larger than this in any class. */
const EDGE = 9;
const SIZES = Array.from({ length: EDGE * EDGE }, (_, i) => [1 + (i % EDGE), 1 + Math.floor(i / EDGE)] as const).sort((a, b) => a[0] * a[1] - b[0] * b[1] || a[0] - b[0]);
/** How a symbol can be drawn with what was found and won so far; `u` is null where everything is free. The size matters: a large box may need more than a small one. */
export function drawable(symbol: SymbolId, u: Unlocks | null): Drawable {
  const all = SIZES.map(([w, h]) => ({ symbol, x: 0, y: 0, w, h })).filter((b) => !sizeProblem(b)), last = CLASSES[CLASSES.length - 1];
  const fits = all.filter((b) => (u ? !lockOf(b, u) : fieldsOf(b) <= last.largest[fieldType(b)]));
  if (fits.length) return { symbol, w: fits[0].w, h: fits[0].h, most: Math.max(...fits.map(fieldsOf)), sizes: fits.map((b) => [b.w, b.h] as const), no: null };
  // Of all sizes, the one that is nearest: made of the most common and the fewest materials, and for the smallest class.
  const far = (b: Block) => Math.max(...needsOf(b).map((m) => MATERIALS.indexOf(m))) * 100 + needsOf(b).length * 10 + classRank(CLASSES.find((c) => fieldsOf(b) <= c.largest[fieldType(b)])?.id ?? last.id);
  const near = all.reduce((a, b) => (far(b) < far(a) ? b : a));
  return { symbol, w: near.w, h: near.h, most: fieldsOf(near), sizes: [[near.w, near.h]], no: lockOf(near, u) };
}

/** What a drawing still lacks of a list, as symbols and boxes. One large box does for several small ones. */
export function lacking(blocks: readonly Block[], pieces: readonly Piece[]): { symbol: SymbolId; n: number }[] {
  return [...new Set(pieces.map((p) => p.symbol))].flatMap((symbol) => {
    const want = pieces.filter((p) => p.symbol === symbol), have = blocks.filter((b) => b.symbol === symbol), squares = want.reduce((n, p) => n + p.w * p.h * p.n, 0) - have.reduce((n, b) => n + fieldsOf(b), 0);
    return squares > 0 ? [{ symbol, n: Math.max(1, want.reduce((n, p) => n + p.n, 0) - have.length) }] : [];
  });
}
/** The most important thing a ship can't do without and that isn't drawn yet. */
export function basicMissing(blocks: readonly Block[]): 'weapon' | 'engine' | 'reactor' | 'tank' | null {
  const has = (group: string) => blocks.some((b) => partInfo(partOf(b)).group === group);
  return !has('weapons') ? 'weapon' : !has('engines') ? 'engine' : !has('power') ? 'reactor' : !has('storage') ? 'tank' : null;
}
