/** The drawing while the player checks it: what was read, and every correction. No browser in here. */
import { cellsOf, LIMITS, parseDesign, SHAPES, SYMBOLS, type Block, type Box, type Point, type ShipDesign, type SymbolId } from '../../../core/ship/design.ts';
import { partInfo, partOf } from '../../../core/ship/parts.ts';
import type { Found, Scan } from './types.ts';

/** `fixed`: the player has said what it is. `moved`: the player has said where it is, how large, or which way it fires. */
export type Mark = Found & { key: number; fixed?: true; moved?: true };
/** `removed`: places the player said hold no block. */
export type Work = Omit<Scan, 'blocks' | 'unread' | 'shift'> & { marks: Mark[]; next: number; removed: Box[] };
/** Something the player would have to do again. */
export const corrected = (w: Work) => w.removed.length > 0 || w.marks.some((m) => m.fixed || m.moved);
export type Picture = { x: number; y: number; w: number; h: number };

export function startWork(s: Scan): Work {
  const { blocks, unread, shift: _, ...page } = s;
  const all: Found[] = [...blocks, ...unread.map((b) => ({ ...b, symbol: null, sure: 0, guesses: [] }))];
  return { ...page, marks: all.map((b, key) => ({ ...b, key })), next: all.length, removed: [] };
}
/** Work kept from an earlier visit, or null when it is not usable. */
export function reopenWork(v: unknown): Work | null {
  const w = v as Work | null, whole = (n: unknown) => Number.isInteger(n) && (n as number) >= 0;
  if (typeof w !== 'object' || w === null || typeof w.id !== 'string' || !whole(w.columns) || !whole(w.rows) || !Array.isArray(w.marks) || !Array.isArray(w.blurry)) return null;
  const box = (b: Box | null) => [b?.x, b?.y, b?.w, b?.h].every(whole);
  const good = Array.isArray(w.removed) && w.removed.every(box) && w.marks.every((m) => box(m) && whole(m.key) && (m.symbol === null || SYMBOLS.includes(m.symbol)) && Array.isArray(m.guesses));
  return good ? w : null;
}

/** Nobody knows yet what this is, so the ship can't be finished. */
export const isUnread = (m: Mark) => m.symbol === null;
export const isUnsure = (w: Work, m: Mark) => !m.fixed && (m.symbol === null || m.sure < w.sureLimit);
/** What to ask about, from the top of the page down, unread ones first. */
export const questions = (w: Work): Mark[] => w.marks.filter((m) => isUnsure(w, m)).sort((a, b) => Number(isUnread(b)) - Number(isUnread(a)) || a.y - b.y || a.x - b.x);

const asBlock = (b: Box & { symbol: SymbolId | null; side?: 'left' | 'right' }) => ({ ...b, symbol: b.symbol ?? undefined });
export const squares = (b: Box & { symbol: SymbolId | null }): Point[] => cellsOf(asBlock(b));
export const markAt = (w: Work, x: number, y: number) => w.marks.find((m) => squares(m).some(([i, j]) => i === Math.floor(x) && j === Math.floor(y)));

function fits(w: Work, b: Box & { symbol: SymbolId | null }, except: number): boolean {
  if (b.x < 0 || b.y < 0 || b.w < 1 || b.h < 1 || b.w > LIMITS.block || b.h > LIMITS.block || b.x + b.w > w.columns || b.y + b.h > w.rows) return false;
  const used = new Set(squares(b).map(String));
  return w.marks.every((m) => m.key === except || !squares(m).some((c) => used.has(String(c))));
}
const change = (w: Work, key: number, by: Partial<Mark>): Work => ({ ...w, marks: w.marks.map((m) => (m.key === key ? { ...m, ...by } : m)) });

/** Can this box be given a notch? */
export const canPointSideways = (b: Box & { symbol: SymbolId | null }) => b.symbol !== null && !!partInfo(partOf({ symbol: b.symbol, w: b.w, h: b.h, side: 'left' })).weapon?.sideways;

/** The player says what a block is. Null when a symbol with its own shape has no room here. */
export function answer(w: Work, key: number, symbol: SymbolId): Work | null {
  const m = w.marks.find((o) => o.key === key), shape = SHAPES[symbol];
  if (!m) return null;
  let at: Box = m;
  if (shape && (m.w !== shape[0].length || m.h !== shape.length)) {
    // The box may be only part of the block, so try every place that touches it and keep the one that covers most of it.
    const h = shape.length, wide = shape[0].length, before = squares({ ...m, symbol: null });
    let best: Box | null = null, most = 0;
    for (let y = m.y - h + 1; y < m.y + m.h; y++) for (let x = m.x - wide + 1; x < m.x + m.w; x++) {
      const box = { x, y, w: wide, h, symbol };
      if (!fits(w, box, key)) continue;
      const covers = squares(box).filter(([i, j]) => before.some(([p, q]) => p === i && q === j)).length;
      if (covers > most) { most = covers; best = { x, y, w: wide, h }; }
    }
    if (!best) return null;
    at = best;
  } else if (!fits(w, { ...m, symbol }, key)) return null;
  const next = { x: at.x, y: at.y, w: at.w, h: at.h, symbol, fixed: true as const };
  return change(w, key, { ...next, ...(!canPointSideways(next) && { side: undefined }) });
}
export const point = (w: Work, key: number, side: 'left' | 'right' | undefined) => change(w, key, { side, moved: true });
export const remove = (w: Work, key: number): Work => ({ ...w, marks: w.marks.filter((m) => m.key !== key), removed: [...w.removed, ...w.marks.filter((m) => m.key === key).map(({ x, y, w: wide, h }) => ({ x, y, w: wide, h }))] });
/** Moves one corner. Gives back the same work when that isn't possible. */
export function resize(w: Work, key: number, corner: 'start' | 'end', x: number, y: number): Work {
  const m = w.marks.find((o) => o.key === key);
  if (!m) return w;
  const right = m.x + m.w, low = m.y + m.h, lo = (v: number, end: number) => Math.max(0, end - LIMITS.block, Math.min(end - 1, Math.round(v))), hi = (v: number, from: number, most: number) => Math.min(most, from + LIMITS.block, Math.max(from + 1, Math.round(v)));
  const box = corner === 'start' ? { x: lo(x, right), y: lo(y, low), w: right - lo(x, right), h: low - lo(y, low) } : { x: m.x, y: m.y, w: hi(x, m.x, w.columns) - m.x, h: hi(y, m.y, w.rows) - m.y };
  if (box.x === m.x && box.y === m.y && box.w === m.w && box.h === m.h) return w;
  return fits(w, { ...m, ...box }, key) ? change(w, key, { ...box, moved: true, ...(!canPointSideways({ ...m, ...box }) && { side: undefined }) }) : w;
}
/** A block the player pointed at. Shrinks to the tapped square if the server's box is taken by now. */
export function add(w: Work, found: Found, tap: { x: number; y: number }): { work: Work; key: number } | null {
  const one = { x: Math.floor(tap.x), y: Math.floor(tap.y), w: 1, h: 1 }, box = fits(w, { ...found, symbol: null }, -1) ? found : fits(w, { ...one, symbol: null }, -1) ? { ...found, ...one } : null;
  if (!box) return null;
  const { symbol: _, ...rest } = box;
  return { key: w.next, work: { ...w, next: w.next + 1, marks: [...w.marks, { ...rest, symbol: null, sure: 0, key: w.next, moved: true }] } };
}

/** Blocks as the server and the design want them. Only for finished work. */
export const blocksOf = (w: Work): Block[] => w.marks.flatMap((m): Block[] => (m.symbol === null ? [] : [{ symbol: m.symbol, x: m.x, y: m.y, w: m.w, h: m.h, ...(m.side && canPointSideways(m) && { side: m.side }) }]));

/** Lines around the blocks themselves, for when the server can't look at the page any more. The ship is saved, and its outline can be edited. */
export function boxHull(blocks: Block[]): Point[][] {
  const has = new Set(blocks.flatMap((b) => cellsOf(b)).map(String)), next = new Map<string, Point[]>();
  const edge = (a: Point, b: Point) => next.set(String(a), [...(next.get(String(a)) ?? []), b]);
  for (const c of has) {
    const [x, y] = c.split(',').map(Number), on = (i: number, j: number) => has.has(`${i},${j}`);
    if (!on(x, y - 1)) edge([x, y], [x + 1, y]);
    if (!on(x + 1, y)) edge([x + 1, y], [x + 1, y + 1]);
    if (!on(x, y + 1)) edge([x + 1, y + 1], [x, y + 1]);
    if (!on(x - 1, y)) edge([x, y + 1], [x, y]);
  }
  const loops: Point[][] = [];
  while (next.size) {
    const [first] = next.keys(), loop: Point[] = [];
    let at = first.split(',').map(Number) as Point, from: Point | null = null;
    do {
      const ways: Point[] = next.get(String(at))!, turn = (b: Point) => (from ? (at[0] - from[0]) * (b[1] - at[1]) - (at[1] - from[1]) * (b[0] - at[0]) : 0);
      // Where two blocks only touch at a corner, turn towards the inside, so that they stay separate outlines.
      const to: Point = ways.length > 1 ? ways.reduce((a, b) => (turn(b) > turn(a) ? b : a)) : ways[0], left: Point[] = ways.filter((b) => b !== to);
      if (left.length) next.set(String(at), left); else next.delete(String(at));
      loop.push(at); from = at; at = to;
    } while (String(at) !== first && next.has(String(at)));
    loops.push(loop);
  }
  const area = (p: Point[]) => p.reduce((n, [x, y], i) => { const [a, b] = p[(i + 1) % p.length]; return n + x * b - a * y; }, 0) / 2;
  const straight = (p: Point[]) => p.filter(([x, y], i) => { const [a, b] = p[(i + p.length - 1) % p.length], [c, d] = p[(i + 1) % p.length]; return !((a === x && x === c) || (b === y && y === d)); });
  // Clockwise loops go around blocks, the others around holes inside.
  return loops.filter((l) => area(l) > 0).map(straight);
}

/** Squares of paper left around the ship in the picture that is kept. */
const EDGE = 1.5;
/**
 * The finished ship, with its first block at 0, 0, and where its picture lies: `cut` in squares of the page, `at` in squares of the design.
 * Without `hull` the outline goes along the blocks. Throws a DesignError with words for the player, also when the drawn outline can't be used.
 */
export function finish(w: Work, hull: Point[][] | null, name: string): { design: ShipDesign; cut: Picture; at: Picture } {
  const blocks = blocksOf(w), x0 = Math.min(...blocks.map((b) => b.x)), y0 = Math.min(...blocks.map((b) => b.y));
  const lines = hull ?? boxHull(blocks), design = parseDesign({ version: 1, name, hull: lines.map((o) => o.map(([x, y]) => [x - x0, y - y0])), blocks: blocks.map((b) => ({ ...b, x: b.x - x0, y: b.y - y0 })) });
  const all = [...design.hull.flat(), ...design.blocks.flatMap((b): Point[] => [[b.x, b.y], [b.x + b.w, b.y + b.h]])], xs = all.map((p) => p[0] + x0), ys = all.map((p) => p[1] + y0);
  const x = Math.max(0, Math.min(...xs) - EDGE), y = Math.max(0, Math.min(...ys) - EDGE);
  const cut = { x, y, w: Math.min(w.columns, Math.max(...xs) + EDGE) - x, h: Math.min(w.rows, Math.max(...ys) + EDGE) - y };
  return { design, cut, at: { ...cut, x: x - x0, y: y - y0 } };
}

/** "My ship", or the first number that is still free. */
export function freeName(taken: string[]): string {
  for (let i = 1; ; i++) { const name = i === 1 ? 'My ship' : `My ship ${i}`; if (!taken.includes(name)) return name; }
}

/** What the phone sends to the waiting computer. */
export type Parcel = { ship: ShipDesign; picture?: { jpeg: string; at: Picture } };
export function openParcel(v: unknown): Parcel {
  const p = v as Parcel | null, ship = parseDesign(p?.ship), pic = p?.picture, at = pic?.at;
  const good = typeof pic?.jpeg === 'string' && /^[A-Za-z0-9+/]+={0,2}$/.test(pic.jpeg) && !!at && [at.x, at.y, at.w, at.h].every((n) => Number.isFinite(n) && Math.abs(n) <= 500) && at.w > 0 && at.h > 0;
  return { ship, ...(good && { picture: { jpeg: pic.jpeg, at: { x: at.x, y: at.y, w: at.w, h: at.h } } }) };
}

export const SYMBOL_NAMES: Record<SymbolId, string> = {
  reactor: 'Reactor', antimatter: 'Antimatter', tank: 'Tank', armouredTank: 'Armoured tank', armour: 'Armour', reactiveArmour: 'Reactive armour', energyShield: 'Energy shield', shieldGenerator: 'Shield generator',
  engine: 'Engine', reloader: 'Reloader', amplifier: 'More damage', rangeExtender: 'More range', cannon: 'Cannon', laser: 'Laser', rocket: 'Rocket', missile: 'Homing missile', area: 'Area weapon',
};

/** After a close-up the whole page is read again. Puts everything the player has corrected back in its place. */
export function carryOver(old: Work, fresh: Work, shift = { x: 0, y: 0 }): Work {
  const moved = <B extends Box>(b: B): B => ({ ...b, x: b.x + shift.x, y: b.y + shift.y }), size = (b: Box) => b.w * b.h;
  const shared = (a: Box, b: Box) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
  // The same box may be read a little larger or smaller. A quite different one is something the close-up has shown.
  const same = (a: Box, b: Box) => shared(a, b) * 2 >= size(a) + size(b) - shared(a, b), removed = old.removed.map(moved);
  let w: Work = { ...fresh, removed, marks: fresh.marks.filter((m) => !removed.some((r) => same(r, m))) };
  for (const m of old.marks.filter((o) => o.fixed || o.moved).map(moved)) {
    const mine = new Set(squares(m).map(String)), under = w.marks.filter((o) => !o.fixed && !o.moved && squares(o).some((c) => mine.has(String(c)))), read = under.find((o) => same(o, m));
    // The player only said where it is, so the sharper picture may say what it is.
    const what = !m.fixed && read?.symbol ? { symbol: read.symbol, sure: read.sure, guesses: read.guesses } : {}, mark = { ...m, ...what, key: w.next }, place = squares(mark).map(String);
    const clear = { ...w, next: w.next + 1, marks: w.marks.filter((o) => !under.includes(o) && !squares(o).some((c) => !o.fixed && !o.moved && place.includes(String(c)))) };
    w = { ...clear, marks: [...clear.marks, fits(clear, mark, -1) ? mark : { ...m, key: w.next }] };
  }
  return w;
}
