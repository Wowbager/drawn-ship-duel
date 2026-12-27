/** Every change a player can make to the blocks of a ship. Pure: a design goes in, a new one or a reason comes out. */
import { isCovered } from '../../../core/ship/stats.ts';
import { canTurn, pointed, type Direction } from '../../../core/ship/aiming.ts';
import { cellsOf, isEmpty, LIMITS, type Block, type Box, type ShipDesign, type SymbolId } from '../../../core/ship/design.ts';
import { PART_IDS, partInfo, partOf, sizeProblem } from '../../../core/ship/parts.ts';
import { outside } from '../../../core/ship/problems.ts';
import { mirrorBlock, twinBlock, type Fold } from '../../../core/ship/mirror.ts';

/** `at` is the changed block, null when it is gone. A refusal says why, and where the blocks would have gone. */
export type Done = { design: ShipDesign; at: number | null };
export type Refused = { why: string; wanted?: Block[] };
export type Result = Done | Refused;
export const isDone = (r: Result): r is Done => 'design' in r;

export type Size = readonly [w: number, h: number];
const infoFor = (s: SymbolId) => partInfo(PART_IDS.find((id) => partInfo(id).symbol === s)!);
/** The smallest field this symbol works on: what it gets when the player hasn't drawn one. */
export const leastSize = (s: SymbolId): Size => infoFor(s).least ?? [1, 1];
/** Drops a direction that means nothing on this part. */
const tidy = (b: Block): Block => (!b.side || canTurn(b) ? b : pointed(b, 'forward'));
/** Why a part can't have this size, in a sentence, or null. */
export const misfit = (b: Pick<Block, 'symbol' | 'w' | 'h' | 'weak'>): string | null => { const why = sizeProblem(b); return why && `${partInfo(partOf(b)).name} ${why}.`; };

const OVERLAP = 'Another field is in the way.';
const inReach = (b: Box) => b.w >= 1 && b.h >= 1 && b.w <= LIMITS.block && b.h <= LIMITS.block && b.x >= -LIMITS.size && b.y >= -LIMITS.size && b.x + b.w <= LIMITS.size && b.y + b.h <= LIMITS.size;

/** Puts blocks in place of old ones, adds new ones, and checks that nothing overlaps. An empty field gives way: it was only room for something. */
function put(d: ShipDesign, changed: Map<number, Block>, added: Block[], at: Block): Result {
  const wanted = [...changed.values(), ...added], squares = new Set(wanted.flatMap((b) => cellsOf(b).map((c) => c.join())));
  const blocks = [...d.blocks.flatMap((b, i) => { const now = changed.get(i); return now ? [now] : isEmpty(b) && cellsOf(b).some((c) => squares.has(c.join())) ? [] : [b]; }), ...added];
  if (blocks.length > LIMITS.blocks) return { why: `A ship can have ${LIMITS.blocks} fields at most.` };
  if (!wanted.every(inReach)) return { why: 'That is too far away.', wanted };
  return overlaps(blocks) ? { why: OVERLAP, wanted } : { design: { ...d, blocks }, at: blocks.indexOf(at) };
}
export function overlaps(blocks: Block[]): boolean {
  const used = new Set<number>();
  for (const b of blocks) for (const [x, y] of cellsOf(b)) { const key = x * 1000 + y; if (used.has(key)) return true; used.add(key); }
  return false;
}

/** Changes one block and, with a fold, its twin on the other side. */
function change(d: ShipDesign, i: number, fold: Fold, next: Block): Result {
  const b = tidy(next), twin = twinBlock(d, i, fold);
  if (fold === null || twin === null) return put(d, new Map([[i, b]]), [], b);
  if (twin !== i) return put(d, new Map([[i, b], [twin, mirrorBlock(b, fold)]]), [], b);
  // It sits across the middle line, so it stays there. Turned to one side it is no longer a pair with itself.
  if (b.side) return put(d, new Map([[i, b]]), [], b);
  const x = (fold - b.w) / 2;
  if (!Number.isInteger(x)) return { why: 'This size can’t sit in the middle. Change one side only to use it.', wanted: [b] };
  const mid = { ...b, x };
  return put(d, new Map([[i, mid]]), [], mid);
}

export const moveBlock = (d: ShipDesign, i: number, dx: number, dy: number, fold: Fold = null): Result => change(d, i, fold, { ...d.blocks[i], x: d.blocks[i].x + dx, y: d.blocks[i].y + dy });

/** `keep` says which edges stay where they are: the ones opposite the grip that is pulled. A part never gets a size on which it does nothing. */
export function resizeBlock(d: ShipDesign, i: number, w: number, h: number, fold: Fold = null, keep: { right?: boolean; bottom?: boolean } = {}): Result {
  const b = d.blocks[i], fit = (v: number) => Math.max(1, Math.min(LIMITS.block, Math.round(v))), nw = fit(w), nh = fit(h), next = { ...b, w: nw, h: nh, x: keep.right ? b.x + b.w - nw : b.x, y: keep.bottom ? b.y + b.h - nh : b.y };
  if (nw === b.w && nh === b.h) return { design: d, at: i };
  const why = misfit(next);
  return why && !misfit(b) ? { why } : change(d, i, fold, next);
}
/** Pulls the edges on one side, or two at a corner: `sx` and `sy` are -1, 0 or 1, `dx` and `dy` how far in squares. */
export function pullEdge(d: ShipDesign, i: number, sx: number, sy: number, dx: number, dy: number, fold: Fold = null): Result {
  const b = d.blocks[i], both = fold !== null && twinBlock(d, i, fold) === i ? 2 : 1;
  return resizeBlock(d, i, b.w + sx * Math.round(dx) * both, b.h + sy * Math.round(dy), fold, { right: sx < 0, bottom: sy < 0 });
}
/** The block may have to shift to find room for its new size. */
export function setSize(d: ShipDesign, i: number, w: number, h: number, fold: Fold = null): Result {
  let first: Result | null = null;
  for (const keep of [{}, { right: true }, { bottom: true }, { right: true, bottom: true }]) { const r = resizeBlock(d, i, w, h, fold, keep); if (isDone(r)) return r; first ??= r; }
  return first!;
}
/** One square wider or taller, or back. */
export function stepSize(d: ShipDesign, i: number, dw: number, dh: number, fold: Fold = null): Result {
  // Across the middle a block can only grow on both sides at once.
  const b = d.blocks[i], by = fold !== null && dw && twinBlock(d, i, fold) === i ? 2 : 1, w = b.w + dw * by, h = b.h + dh;
  return w < 1 || h < 1 || w > LIMITS.block || h > LIMITS.block ? { why: 'It can’t get any ' + (dw + dh > 0 ? 'bigger.' : 'smaller.') } : setSize(d, i, w, h, fold);
}

export function setDirection(d: ShipDesign, i: number, to: Direction, fold: Fold = null): Result {
  const b = d.blocks[i];
  return to !== 'forward' && !canTurn(b) ? { why: 'This part has no direction.' } : change(d, i, fold, pointed(b, to));
}

export function removeBlock(d: ShipDesign, i: number, fold: Fold = null): Result {
  const gone = new Set([i, twinBlock(d, i, fold) ?? i]), blocks = d.blocks.filter((_, k) => !gone.has(k));
  return blocks.length ? { design: { ...d, blocks }, at: null } : { why: 'A ship needs at least one field.' };
}

export const middleOf = (d: ShipDesign) => { const xs = d.hull.flat().map((p) => p[0]); return (Math.min(...xs) + Math.max(...xs)) / 2; };

/** Puts a new block, and with a fold its twin, exactly there. */
export function addAt(d: ShipDesign, b: Block, fold: Fold = null): Result {
  const added = [tidy(b)];
  if (fold !== null) { const m = mirrorBlock(added[0], fold); if (m.x !== b.x || m.side !== added[0].side) added.push(m); }
  return put(d, new Map(), added, added[0]);
}
type Corner = { x: number; y: number };
/** The field between two squares the player drew from and to. With a fold, one that reaches over the middle line grows to the same width on both sides. */
export function drawnBox(from: Corner, to: Corner, fold: Fold = null): Box {
  const x = Math.min(from.x, to.x), y = Math.min(from.y, to.y), end = Math.max(from.x, to.x) + 1, h = Math.min(LIMITS.block, Math.abs(from.y - to.y) + 1), over = fold !== null && 2 * x < fold && 2 * end > fold;
  const left = over ? Math.min(x, fold - end) : x, right = over ? fold - left : end;
  return { x: left, y, w: Math.min(LIMITS.block, right - left), h };
}
/** Draws a field with a part on it, or an empty one. */
export function drawField(d: ShipDesign, box: Box, symbol: SymbolId, fold: Fold = null): Result {
  const b: Block = { symbol, ...box }, why = misfit(b);
  if (why) return { why, wanted: [b] };
  const r = addAt(d, b, fold);
  if (!isDone(r)) return r;
  const out = r.design.blocks.filter((o) => !d.blocks.includes(o) && outside(d, o).length > cellsOf(o).length / 2);
  return out.length ? { why: 'That is outside the hull. Make the hull larger under Shape.', wanted: out } : r;
}

/** How many turned weapons can't fire because the ship is in front of them. */
const blinded = (d: ShipDesign) => d.blocks.filter((b) => isCovered(d, b)).length;
/** The free place inside the hull that is closest to `near`, or null. One that isn't in front of a weapon comes first. */
function freeSpot(d: ShipDesign, b: Omit<Block, 'x' | 'y'>, near: { x: number; y: number }, fold: Fold): Done | null {
  const all = d.hull.flat(), xs = all.map((p) => p[0]), ys = all.map((p) => p[1]), spots: [number, Block][] = [];
  for (let x = Math.floor(Math.min(...xs)); x + b.w <= Math.max(...xs) + 1; x++) for (let y = Math.floor(Math.min(...ys)); y + b.h <= Math.max(...ys) + 1; y++)
    spots.push([Math.hypot(x + b.w / 2 - near.x, y + b.h / 2 - near.y), { ...b, x, y }]);
  spots.sort((p, q) => p[0] - q[0]);
  const used = new Set(d.blocks.filter((o) => !isEmpty(o) || b.symbol === 'empty').flatMap((o) => cellsOf(o).map((c) => c.join())));
  const had = blinded(d);
  let inFront: Done | null = null;
  for (const [, s] of spots) {
    if (cellsOf(s).some((c) => used.has(c.join())) || outside(d, s).length) continue;
    const r = addAt(d, s, fold);
    if (isDone(r) && r.design.blocks.every((o) => d.blocks.includes(o) || !outside(d, o).length)) { if (blinded(r.design) <= had) return r; inFront ??= r; }
  }
  return inFront;
}
/** Adds a part or an empty field in the free place inside the hull that is closest to `near`. */
export const addPart = (d: ShipDesign, symbol: SymbolId, near: { x: number; y: number }, fold: Fold = null, [w, h]: Size = leastSize(symbol)): Result =>
  freeSpot(d, { symbol, w, h }, near, fold) ?? { why: 'The hull has no room for that. Make it larger first.' };

/** The block under a point, or the closest one within `reach` squares. `first` wins ties, so that a chosen block is easy to grab again. */
export function blockAt(d: ShipDesign, x: number, y: number, reach = 0, first: number | null = null): number | null {
  let best: number | null = null, least = reach + 1e-9;
  d.blocks.forEach((b, i) => {
    let far = Math.min(...cellsOf(b).map(([cx, cy]) => Math.hypot(Math.max(cx - x, 0, x - cx - 1), Math.max(cy - y, 0, y - cy - 1))));
    if (i === first) far -= 1e-6;
    if (far < least) { least = far; best = i; }
  });
  return best;
}
