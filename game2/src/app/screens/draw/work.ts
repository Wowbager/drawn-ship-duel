/** The drawing while the player checks it: what was read, and every correction. No browser in here. */
import { cellsOf, LIMITS, parseDesign, SYMBOLS, type Block, type Box, type Point, type ShipDesign, type SymbolId } from '../../../core/ship/design.ts';
import { canTurn, DIRECTIONS, directionOf, pointed, type Direction } from '../../../core/ship/aiming.ts';
import { sizeProblem } from '../../../core/ship/parts.ts';
import type { Doubt, Found, Scan } from './types.ts';

/** `fixed`: the player has said what it is. `moved`: the player has said where it is, how large, or which way it fires. */
export type Mark = Found & { key: number; fixed?: true; moved?: true; /** The scanner saw no ink in it. Asked about like any other, never decided for the player. */ blank?: true };
/** `removed`: places the player said hold no block. */
export type Work = Omit<Scan, 'blocks' | 'doubts' | 'unread' | 'blank' | 'shift'> & { marks: Mark[]; next: number; removed: Box[]; /** Places where the player still has to say whether it is one box or two. */ doubts?: Doubt[] };
/** Something the player would have to do again. */
export const corrected = (w: Work) => w.removed.length > 0 || w.marks.some((m) => m.fixed || m.moved);
export type Picture = { x: number; y: number; w: number; h: number };

export function startWork(s: Scan): Work {
  const { blocks, doubts = [], unread, blank = [], shift: _, ...page } = s, unknown = (b: Box & { drawn?: Box }) => ({ ...b, symbol: null, sure: 0, guesses: [] });
  const all: (Found & { blank?: true })[] = [...blocks, ...unread.map(unknown), ...blank.map((b) => ({ ...unknown(b), blank: true as const }))];
  return { ...page, marks: all.map((b, key) => ({ ...b, key })), next: all.length, removed: [], ...(doubts.length && { doubts }) };
}
/** Work kept from an earlier visit, or null when it is not usable. */
export function reopenWork(v: unknown): Work | null {
  const w = v as Work | null, whole = (n: unknown) => Number.isInteger(n) && (n as number) >= 0;
  if (typeof w !== 'object' || w === null || typeof w.id !== 'string' || !whole(w.columns) || !whole(w.rows) || !Array.isArray(w.marks) || !Array.isArray(w.blurry)) return null;
  const box = (b: Box | null) => [b?.x, b?.y, b?.w, b?.h].every(whole);
  // Drawings kept from before could hold empty fields.
  const clear = (all: Work) => all.marks.filter((m) => m.symbol === 'empty').reduce((now, m) => remove(now, m.key), all);
  const good = Array.isArray(w.removed) && w.removed.every(box) && w.marks.every((m) => box(m) && whole(m.key) && (m.symbol === null || SYMBOLS.includes(m.symbol)) && Array.isArray(m.guesses)) && (w.doubts === undefined || (Array.isArray(w.doubts) && w.doubts.every((d) => [d?.now, d?.or].every((l) => Array.isArray(l) && l.length > 0 && l.every(box)))));
  const half = (v: unknown) => Number.isInteger(Number(v) * 2), drawn = () => w.marks.every((m) => m.drawn === undefined || (!!m.drawn && [m.drawn.x, m.drawn.y, m.drawn.w, m.drawn.h].every(half)));
  return good && drawn() && [undefined, 1, 2].includes(w.scale) ? clear(w) : null;
}

/** Is a square of the ship one printed square, or 2 by 2? Asked first, because everything is read again when the answer is another one. */
export const askSize = (w: Work, maybe = true): Work => ({ ...w, maybe });
/** Every line of a grid with this many printed squares to a square of the ship, as places on the page. One grid line runs along the first box. */
export function gridLines(w: Work, scale: 1 | 2, from: number, to: number, along: 'x' | 'y'): number[] {
  const step = scale / (w.scale ?? 1), start = Math.min(...w.marks.map((m) => m[along])), first = start + Math.ceil((from - start) / step) * step;
  return Array.from({ length: Math.max(0, Math.floor((to - first) / step) + 1) }, (_, i) => first + i * step);
}

/** Nobody knows yet what this is, so the ship can't be finished. */
export const isUnread = (m: Mark) => m.symbol === null;
export const isUnsure = (w: Work, m: Mark) => !m.fixed && (m.symbol === null || m.sure < w.sureLimit);
/** Unanswered, and nothing seems to be drawn in it: most likely space left on purpose. */
export const isBlank = (m: Mark) => isUnread(m) && !!m.blank;
const rank = (m: Mark) => (!isUnread(m) ? 2 : m.blank ? 1 : 0);
/** What to ask about: unread ones first, then blank ones, then doubtful ones, each from the top of the page down. */
export const questions = (w: Work): Mark[] => w.marks.filter((m) => isUnsure(w, m)).sort((a, b) => rank(a) - rank(b) || a.y - b.y || a.x - b.x);
/** The player agrees that every blank box is empty. */
export const emptyBlanks = (w: Work): Work => w.marks.filter(isBlank).reduce((now, m) => remove(now, m.key), w);

export const squares = (b: Box): Point[] => cellsOf(b);
export const markAt = (w: Work, x: number, y: number) => w.marks.find((m) => squares(m).some(([i, j]) => i === Math.floor(x) && j === Math.floor(y)));

function fits(w: Work, b: Box, except: number): boolean {
  if (b.x < 0 || b.y < 0 || b.w < 1 || b.h < 1 || b.w > LIMITS.block || b.h > LIMITS.block || b.x + b.w > w.columns || b.y + b.h > w.rows) return false;
  const used = new Set(squares(b).map(String));
  return w.marks.every((m) => m.key === except || !squares(m).some((c) => used.has(String(c))));
}
const change = (w: Work, key: number, by: Partial<Mark>): Work => ({ ...w, marks: w.marks.map((m) => (m.key === key ? { ...m, ...by } : m)) });
const isAt = (a: Box, b: Box) => a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h, only = ({ x, y, w, h }: Box): Box => ({ x, y, w, h });

/** What the box most likely is, also while nobody has said so yet. */
const likely = (m: Mark | Found) => m.symbol ?? m.guesses[0] ?? null;
/** Can what is in this box fire to the side? Also asked about boxes that aren't clear yet. */
export const canPoint = (b: Mark | Found) => { const symbol = likely(b); return symbol !== null && canTurn({ symbol, w: b.w, h: b.h }); };
const WAYS = ['forward', 'half-right', 'right', 'left', 'half-left'] as const satisfies readonly Direction[];
export const point = (w: Work, key: number, to: Direction): Work => ({ ...w, marks: w.marks.map((m) => (m.key === key ? { ...pointed(m, to), moved: true } : m)) });
/** The next direction, going round clockwise. */
export const turnOn = (w: Work, key: number): Work => { const m = w.marks.find((o) => o.key === key); return m && canPoint(m) ? point(w, key, WAYS[(WAYS.indexOf(directionOf(m)) + 1) % WAYS.length]) : w; };
/** Where the arrow of a weapon stands: at the edge or corner it fires over, and how far it is turned. */
export function arrowOf(m: Mark): { x: number; y: number; turn: number } | null {
  if (!canPoint(m)) return null;
  const { turn } = DIRECTIONS.find((d) => d.id === directionOf(m))!, across = m.side === 'left' ? 0 : m.side === 'right' ? 1 : 0.5;
  return { x: m.x + m.w * across, y: m.side && !m.slant ? m.y + m.h / 2 : m.y, turn };
}
/** The weapon whose arrow lies under a point. Arrows stand half outside their boxes, and there a press doesn't mean a box that was missed. */
export const arrowAt = (w: Work, x: number, y: number) => w.marks.find((m) => { const at = arrowOf(m); return at && Math.hypot(at.x - x, at.y - y) < 0.45; });
/** Why the game has no such part, such as "needs 2 by 2", or null. */
export const wrongSize = (m: Mark) => (m.symbol ? sizeProblem({ symbol: m.symbol, w: m.w, h: m.h }) : null);

/** A straight line that divides a box, in squares of the page. */
export type Cut = { x: number; y: number; w: number; h: number };
export const cutsOf = (m: Box): Cut[] => [...Array.from({ length: m.w - 1 }, (_, i) => ({ x: m.x + i + 1, y: m.y, w: 0, h: m.h })), ...Array.from({ length: m.h - 1 }, (_, i) => ({ x: m.x, y: m.y + i + 1, w: m.w, h: 0 }))];
export const halves = (m: Box, c: Cut): [Box, Box] => (c.w === 0 ? [{ x: m.x, y: m.y, w: c.x - m.x, h: m.h }, { x: c.x, y: m.y, w: m.x + m.w - c.x, h: m.h }] : [{ x: m.x, y: m.y, w: m.w, h: c.y - m.y }, { x: m.x, y: c.y, w: m.w, h: m.y + m.h - c.y }]);
/** The neighbours that make one larger box together with this one. */
export function joins(w: Work, key: number): { with: Mark; box: Box }[] {
  const m = w.marks.find((o) => o.key === key);
  if (!m) return [];
  return w.marks.flatMap((o) => {
    if (o === m) return [];
    const x = Math.min(m.x, o.x), y = Math.min(m.y, o.y), box = { x, y, w: Math.max(m.x + m.w, o.x + o.w) - x, h: Math.max(m.y + m.h, o.y + o.h) - y };
    return box.w * box.h === m.w * m.h + o.w * o.h && box.w <= LIMITS.block && box.h <= LIMITS.block ? [{ with: o, box }] : [];
  });
}
/** Puts other boxes in place of these. The player has said where they are, and what is in them is asked about when it isn't clear. */
export function swap(w: Work, old: readonly number[], fresh: readonly Found[]): { work: Work; keys: number[] } {
  const keys = fresh.map((_, i) => w.next + i), marks = fresh.map((f, i): Mark => ({ ...f, key: keys[i], moved: true }));
  return { keys, work: { ...w, next: w.next + fresh.length, marks: [...w.marks.filter((m) => !old.includes(m.key)), ...marks] } };
}
/** A place that may be one box or two, as long as what was read there still stands. */
export type Riddle = { now: Mark[]; or: Found[] };
export const riddles = (w: Work): Riddle[] => (w.doubts ?? []).flatMap((d) => {
  const now = d.now.map((b) => w.marks.find((m) => isAt(m, b) && !m.fixed && !m.moved));
  return now.every((m): m is Mark => !!m) ? [{ now, or: d.or }] : [];
});
/** The player says which of the two it is. What is in the boxes is still asked when it isn't clear. */
export function solve(w: Work, r: Riddle, which: 'now' | 'or'): Work {
  const left = (w.doubts ?? []).filter((d) => !d.now.every((b, i) => r.now[i] && isAt(b, r.now[i]))), at = { ...w, doubts: left };
  return which === 'or' ? swap(at, r.now.map((m) => m.key), r.or).work : r.now.reduce<Work>((now, m) => change(now, m.key, { moved: true }), at);
}

/** The player says that neither reading is right, and is about to draw the box. The question doesn't come back. */
export const dismiss = (w: Work, r: Riddle): Work => ({ ...w, doubts: (w.doubts ?? []).filter((d) => !d.now.every((b, i) => r.now[i] && isAt(b, r.now[i]))) });

/** The box between two points where a finger went down and up, in whole squares. Fingers miss the line by a little on either side. */
export function boxBetween(w: Work, a: { x: number; y: number }, b: { x: number; y: number }): Box {
  const side = (p: number, q: number, end: number): [number, number] => {
    const lo = Math.min(p, q), hi = Math.max(p, q), inside = (v: number) => Math.max(0, Math.min(end - 1, v));
    let from = inside(Math.floor(lo + 0.3)), to = Math.min(end, Math.ceil(hi - 0.3));
    if (to <= from) { from = inside(Math.floor((lo + hi) / 2)); to = from + 1; }
    // Too long: the end where the finger went down stays.
    return to - from <= LIMITS.block ? [from, to - from] : p <= q ? [from, LIMITS.block] : [to - LIMITS.block, LIMITS.block];
  };
  const [x, wide] = side(a.x, b.x, w.columns), [y, high] = side(a.y, b.y, w.rows);
  return { x, y, w: wide, h: high };
}

/** The player says what a block is. An empty one is no block at all, just hull. */
export function answer(w: Work, key: number, symbol: SymbolId): Work {
  const m = w.marks.find((o) => o.key === key);
  if (!m || symbol === 'empty') return remove(w, key);
  const next = { ...only(m), symbol, fixed: true as const };
  return change(w, key, { ...next, ...(!canTurn(next) && { side: undefined, slant: undefined }) });
}
export const remove = (w: Work, key: number): Work => ({ ...w, marks: w.marks.filter((m) => m.key !== key), removed: [...w.removed, ...w.marks.filter((m) => m.key === key).map(only)] });
/** Boxes that were drawn between the squares of the ship and put on whole ones, from the top of the page down. */
export const straightened = (w: Work): Mark[] => w.marks.filter((m) => m.drawn).sort((a, b) => a.y - b.y || a.x - b.x);
/** Where such a box could lie as well: half a square the other way from where it was drawn. */
export function otherWays(w: Work, key: number): { to: 'left' | 'right' | 'up' | 'down'; work: Work }[] {
  const m = w.marks.find((o) => o.key === key), d = m?.drawn;
  if (!m || !d) return [];
  return ([['x', 'left', 'right'], ['y', 'up', 'down']] as const).flatMap(([axis, less, more]) => {
    const at = 2 * d[axis] - m[axis], size = axis === 'x' ? 'w' : 'h';
    if (at === m[axis] || !Number.isInteger(at) || d[size] !== m[size]) return [];
    return fits(w, { ...only(m), [axis]: at }, key) ? [{ to: at < m[axis] ? less : more, work: change(w, key, { [axis]: at, moved: true }) }] : [];
  });
}
/** What is left of a box when another one takes a part of it: the largest box that still fits beside it, or null when nothing is left. */
export function leftOf(old: Box, taken: Box): Box | null {
  const right = old.x + old.w, low = old.y + old.h, r = taken.x + taken.w, l = taken.y + taken.h;
  if (taken.x >= right || r <= old.x || taken.y >= low || l <= old.y) return only(old);
  const strips = [{ ...only(old), w: taken.x - old.x }, { ...only(old), x: r, w: right - r }, { ...only(old), h: taken.y - old.y }, { ...only(old), y: l, h: low - l }].filter((s) => s.w > 0 && s.h > 0);
  return strips.length ? strips.reduce((a, b) => (b.w * b.h > a.w * a.h ? b : a)) : null;
}
/** The player is always right about the box in their hand: others make room for it, and those that lie under it completely are gone. */
function giveWay(w: Work, box: Box, except: number): Work {
  return { ...w, marks: w.marks.flatMap((m) => {
    if (m.key === except) return [m];
    const left = leftOf(m, box);
    return !left ? [] : isAt(left, m) ? [m] : [reshaped(m, left)];
  }) };
}
/** A box with another size. An answer that makes no part at this size is no answer any more. */
function reshaped(m: Mark, box: Box): Mark {
  const { drawn: _, ...next } = { ...m, ...only(box), moved: true as const };
  if (m.fixed && !wrongSize(m) && wrongSize(next)) { const { fixed: _was, ...open } = next; return { ...open, sure: 0 }; }
  return next;
}
/** Which sides of a box are pulled: -1 is left or upper, 1 is right or lower, 0 stays. */
export type Sides = { x: -1 | 0 | 1; y: -1 | 0 | 1 };
export const UPPER_LEFT: Sides = { x: -1, y: -1 }, LOWER_RIGHT: Sides = { x: 1, y: 1 };
/** Pulls sides of a box to a place. Whatever lies there gives way. The same work comes back when nothing changes. */
export function resize(w: Work, key: number, sides: Sides, x: number, y: number): Work {
  const m = w.marks.find((o) => o.key === key);
  if (!m) return w;
  const along = (side: -1 | 0 | 1, at: number, from: number, size: number, most: number): [number, number] => {
    const end = from + size, to = Math.round(at);
    if (side === -1) { const v = Math.max(0, end - LIMITS.block, Math.min(end - 1, to)); return [v, end - v]; }
    return side === 1 ? [from, Math.min(most, from + LIMITS.block, Math.max(from + 1, to)) - from] : [from, size];
  };
  const [bx, bw] = along(sides.x, x, m.x, m.w, w.columns), [by, bh] = along(sides.y, y, m.y, m.h, w.rows), box = { x: bx, y: by, w: bw, h: bh };
  return isAt(box, m) ? w : giveWay({ ...w, marks: w.marks.map((o) => (o === m ? reshaped(m, box) : o)) }, box, key);
}
/** Moves a box by whole squares. Dropped on a neighbour it makes one box with, the two become one: that is what someone means who puts one half on the other. */
export function move(w: Work, key: number, dx: number, dy: number): Work {
  const m = w.marks.find((o) => o.key === key);
  if (!m) return w;
  const box = { x: Math.max(0, Math.min(w.columns - m.w, m.x + Math.round(dx))), y: Math.max(0, Math.min(w.rows - m.h, m.y + Math.round(dy))), w: m.w, h: m.h };
  if (isAt(box, m)) return w;
  const shared = (o: Box) => Math.max(0, Math.min(o.x + o.w, box.x + box.w) - Math.max(o.x, box.x)) * Math.max(0, Math.min(o.y + o.h, box.y + box.h) - Math.max(o.y, box.y));
  const half = joins(w, key).find((j) => shared(j.with) * 2 > Math.min(j.with.w * j.with.h, m.w * m.h));
  return half ? merge(w, key, half.with.key) : giveWay({ ...w, marks: w.marks.map((o) => (o === m ? reshaped(m, box) : o)) }, box, key);
}
/** Makes one box of two that lie side by side. */
export function merge(w: Work, key: number, other: number): Work {
  const j = joins(w, key).find((o) => o.with.key === other);
  return j ? { ...w, marks: w.marks.flatMap((m) => (m.key === other ? [] : [m.key === key ? reshaped(m, j.box) : m])) } : w;
}
/** Puts a box where the player drew one. What is in it is not known yet. */
export function put(w: Work, box: Box): { work: Work; key: number } {
  const mark: Mark = { ...only(box), symbol: null, sure: 0, guesses: [], key: w.next, moved: true }, clear = giveWay(w, box, -1);
  return { key: w.next, work: { ...clear, next: w.next + 1, marks: [...clear.marks, mark] } };
}
/** After boxes were changed: which of them have to be read again. What the player has said stands. */
export const toRead = (before: Work, now: Work): Mark[] => now.marks.filter((m) => { const old = before.marks.find((o) => o.key === m.key); return !m.fixed && !(old && isAt(old, m)); });
/** What a box covered before it was made smaller, where that is a box of its own with nothing in it now: two boxes that were read as one look like that. */
export function freed(before: Work, now: Work): Box[] {
  return now.marks.flatMap((m) => {
    const old = before.marks.find((o) => o.key === m.key);
    if (!old || m.w * m.h >= old.w * old.h || m.x < old.x || m.y < old.y || m.x + m.w > old.x + old.w || m.y + m.h > old.y + old.h) return [];
    const rest = leftOf(old, m);
    return rest && rest.w * rest.h + m.w * m.h === old.w * old.h && fits(now, rest, -1) ? [rest] : [];
  });
}
/** Puts in what was read, or null when nothing could be read. Only where the box is still the same and the player hasn't answered in the meantime. */
export function readAgain(w: Work, key: number, box: Box, found: Found | null): Work {
  return { ...w, marks: w.marks.map((m) => {
    if (m.key !== key || m.fixed || !isAt(m, box)) return m;
    if (!found) return { ...m, sure: 0 };
    const { blank: _, side: _side, slant: _slant, ...rest } = m;
    // What it was taken for before stays on offer.
    const guesses = [...new Set([...found.guesses, ...(m.symbol ? [m.symbol] : [])])];
    return { ...rest, symbol: found.symbol, sure: found.sure, guesses, ...(found.side && { side: found.side }), ...(found.slant && { slant: found.slant }) };
  }) };
}
/** Adds the other one of two boxes that were read as one, but only when it is clear what it is. */
export function addClear(w: Work, box: Box, found: Found): Work {
  return found.symbol && found.sure >= w.sureLimit && fits(w, box, -1) ? { ...w, next: w.next + 1, marks: [...w.marks, { ...found, ...only(box), key: w.next, moved: true }] } : w;
}
/** A block the player pointed at. Shrinks to the tapped square if the server's box is taken by now. */
export function add(w: Work, found: Found, tap: { x: number; y: number }): { work: Work; key: number } | null {
  const one = { x: Math.floor(tap.x), y: Math.floor(tap.y), w: 1, h: 1 }, box = fits(w, found, -1) ? found : fits(w, one, -1) ? { ...found, ...one } : null;
  if (!box) return null;
  const { symbol: _, ...rest } = box;
  return { key: w.next, work: { ...w, next: w.next + 1, marks: [...w.marks, { ...rest, symbol: null, sure: 0, key: w.next, moved: true }] } };
}

/** Where a box has no equal on the other side although nearly all others have: a slip of the pen or a wrong reading, more often than not. */
export type Odd = { key: number; /** Its mirrored place, for a copy. */ to: Box };
const MOSTLY = 0.7;
export function lopsided(w: Work): Odd[] {
  const size = (m: Box) => m.w * m.h, votes = new Map<number, number>(), sum = w.marks.reduce((n, m) => n + size(m), 0), same = (a: Mark, b: Box) => a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h;
  for (const a of w.marks) for (const b of w.marks) if (a.y === b.y && a.w === b.w && a.h === b.h) votes.set(a.x + b.x + a.w, (votes.get(a.x + b.x + a.w) ?? 0) + size(a));
  const [fold, most] = [...votes].sort((a, b) => b[1] - a[1])[0] ?? [0, 0];
  if (w.marks.length < 4 || most < sum * MOSTLY) return [];
  return w.marks.flatMap((m): Odd[] => {
    const to = { x: fold - m.x - m.w, y: m.y, w: m.w, h: m.h }, twin = w.marks.find((o) => same(o, to));
    // Two of a pair would be shown twice, so only the left one speaks for both.
    return twin && (twin.symbol === m.symbol || twin.x < m.x) ? [] : [{ key: m.key, to }];
  });
}
/** Where the box would lie on the other side, when that side differs. The right one of two unequal twins is found through its left one. */
function across(w: Work, m: Mark): Box | null {
  const all = lopsided(w), own = all.find((o) => o.key === m.key);
  if (own) return own.to;
  const twin = all.find((o) => o.to.x === m.x && o.to.y === m.y && o.to.w === m.w && o.to.h === m.h), left = twin && w.marks.find((o) => o.key === twin.key);
  return left ? { x: left.x, y: left.y, w: left.w, h: left.h } : null;
}
/** Puts the same box on the other side, in place of whatever lies there. Null when that side is the same already, or has no room on the page. */
export function copyAcross(w: Work, key: number): Work | null {
  const m = w.marks.find((o) => o.key === key), to = m && across(w, m);
  if (!m || !to || m.symbol === null) return null;
  const { blank: _, drawn: _place, side, ...rest } = m, copy: Mark = { ...rest, ...to, key: w.next, fixed: true, moved: true, ...(side && { side: side === 'left' ? 'right' : 'left' }) };
  const place = new Set(squares(copy).map(String)), others = w.marks.filter((o) => o.key !== key && squares(o).some((c) => place.has(String(c)))), clear = { ...w, marks: w.marks.filter((o) => !others.includes(o)) };
  return fits(clear, copy, -1) ? { ...clear, next: w.next + 1, removed: [...w.removed, ...others.map(({ x, y, w: wide, h }) => ({ x, y, w: wide, h }))], marks: [...clear.marks, copy] } : null;
}

/** Blocks as the server and the design want them. Only for finished work. */
export const blocksOf = (w: Work): Block[] => w.marks.flatMap((m): Block[] => (m.symbol === null ? [] : [{ symbol: m.symbol, x: m.x, y: m.y, w: m.w, h: m.h, ...(m.side && canTurn({ symbol: m.symbol, w: m.w, h: m.h }) && { side: m.side, ...(m.slant && { slant: true as const }) }) }]));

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
  const lines = hull ?? boxHull(blocks), design = parseDesign({ version: 2, name, hull: lines.map((o) => o.map(([x, y]) => [x - x0, y - y0])), blocks: blocks.map((b) => ({ ...b, x: b.x - x0, y: b.y - y0 })) });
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
export type Parcel = { ship: ShipDesign; /** The other outline, so that the computer can offer it too. */ other?: { ship: ShipDesign; even: boolean }; picture?: { jpeg: string; at: Picture } };
export function openParcel(v: unknown): Parcel {
  const p = v as Parcel | null, ship = parseDesign(p?.ship), pic = p?.picture, at = pic?.at;
  const good = typeof pic?.jpeg === 'string' && /^[A-Za-z0-9+/]+={0,2}$/.test(pic.jpeg) && !!at && [at.x, at.y, at.w, at.h].every((n) => Number.isFinite(n) && Math.abs(n) <= 500) && at.w > 0 && at.h > 0;
  let other: Parcel['other'];
  // A ship is worth having without it.
  try { if (p?.other) other = { ship: parseDesign(p.other.ship), even: p.other.even === true }; } catch { /* left out */ }
  return { ship, ...(other && { other }), ...(good && { picture: { jpeg: pic.jpeg, at: { x: at.x, y: at.y, w: at.w, h: at.h } } }) };
}

/** After a close-up the whole page is read again. Puts everything the player has corrected back in its place. */
export function carryOver(old: Work, fresh: Work, shift = { x: 0, y: 0 }): Work {
  const by = <B extends Box>(b: B): B => ({ ...b, x: b.x + shift.x, y: b.y + shift.y }), moved = <B extends Box & { drawn?: Box }>(b: B): B => ({ ...by(b), ...(b.drawn && { drawn: by(b.drawn) }) }), size = (b: Box) => b.w * b.h;
  const shared = (a: Box, b: Box) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
  // The same box may be read a little larger or smaller. A quite different one is something the close-up has shown.
  const same = (a: Box, b: Box) => shared(a, b) * 2 >= size(a) + size(b) - shared(a, b), removed = old.removed.map(moved);
  let w: Work = { ...fresh, removed, ...(old.maybe && { maybe: true }), marks: fresh.marks.filter((m) => !removed.some((r) => same(r, m))) };
  for (const m of old.marks.filter((o) => o.fixed || o.moved).map(moved)) {
    const mine = new Set(squares(m).map(String)), under = w.marks.filter((o) => !o.fixed && !o.moved && squares(o).some((c) => mine.has(String(c)))), read = under.find((o) => same(o, m));
    // The player only said where it is, so the sharper picture may say what it is.
    const what = !m.fixed && read?.symbol ? { symbol: read.symbol, sure: read.sure, guesses: read.guesses } : {}, mark = { ...m, ...what, key: w.next }, place = squares(mark).map(String);
    const clear = { ...w, next: w.next + 1, marks: w.marks.filter((o) => !under.includes(o) && !squares(o).some((c) => !o.fixed && !o.moved && place.includes(String(c)))) };
    w = { ...clear, marks: [...clear.marks, fits(clear, mark, -1) ? mark : { ...m, key: w.next }] };
  }
  return w;
}
