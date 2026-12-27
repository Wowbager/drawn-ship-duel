/** Every change a player can make to the blocks of a ship. Pure: a design goes in, a new one or a reason comes out. */
import { cellsOf, LIMITS, SHAPES, type Block, type Box, type ShipDesign, type SymbolId } from '../../../core/ship/design.ts';
import { PART_IDS, partInfo, partOf, type PartId } from '../../../core/ship/parts.ts';
import { outside } from '../../../core/ship/problems.ts';
import { mirrorBlock, twinBlock, type Fold } from './mirror.ts';

/** `at` is the changed block, null when it is gone. A refusal says why, and where the blocks would have gone. */
export type Done = { design: ShipDesign; at: number | null };
export type Refused = { why: string; wanted?: Block[] };
export type Result = Done | Refused;
export const isDone = (r: Result): r is Done => 'design' in r;

export type Size = readonly [w: number, h: number];
const infoFor = (s: SymbolId) => partInfo(PART_IDS.find((id) => partInfo(id).symbol === s)!);
/** Blocks that work at any size. Weapons and boosters only come in fixed ones, and shaped blocks have one shape. */
export const anySize = (s: SymbolId) => { const g = infoFor(s).group; return !SHAPES[s] && g !== 'weapons' && g !== 'boosters'; };
/** All sizes a symbol comes in, smallest first, across the parts it stands for. */
export function sizesOf(s: SymbolId): Size[] {
  const all = new Map<string, Size>();
  for (const id of PART_IDS) { const p = partInfo(id); if (p.symbol === s && !p.enemyOnly) for (const z of p.sizes) all.set(z.join(), z); }
  return [...all.values()].sort((a, b) => a[0] * a[1] - b[0] * b[1] || a[0] - b[0]);
}
/** The size on offer that is closest to what the player pulled out. `w` and `h` may be fractions. */
export function nearestSize(s: SymbolId, w: number, h: number): Size {
  if (anySize(s)) { const fit = (v: number) => Math.max(1, Math.min(LIMITS.block, Math.round(v))); return [fit(w), fit(h)]; }
  return sizesOf(s).reduce((best, z) => (Math.hypot(z[0] - w, z[1] - h) < Math.hypot(best[0] - w, best[1] - h) - 1e-9 ? z : best));
}
export const canTurn = (b: Pick<Block, 'symbol' | 'w' | 'h' | 'side'>) => !!partInfo(partOf(b)).weapon?.sideways;
/** Drops a notch that means nothing on this part. */
const tidy = (b: Block): Block => { if (!b.side || canTurn(b)) return b; const { side: _, ...rest } = b; return rest; };

const OVERLAP = 'There is another block in the way.';
const inReach = (b: Box) => b.w >= 1 && b.h >= 1 && b.w <= LIMITS.block && b.h <= LIMITS.block && b.x >= -LIMITS.size && b.y >= -LIMITS.size && b.x + b.w <= LIMITS.size && b.y + b.h <= LIMITS.size;

/** Puts blocks in place of old ones, adds new ones, and checks that nothing overlaps. */
function put(d: ShipDesign, changed: Map<number, Block>, added: Block[], at: number): Result {
  const wanted = [...changed.values(), ...added], blocks = [...d.blocks.map((b, i) => changed.get(i) ?? b), ...added];
  if (blocks.length > LIMITS.blocks) return { why: `A ship can have ${LIMITS.blocks} blocks at most.` };
  if (!wanted.every(inReach)) return { why: 'That is too far away.', wanted };
  return overlaps(blocks) ? { why: OVERLAP, wanted } : { design: { ...d, blocks }, at };
}
function overlaps(blocks: Block[]): boolean {
  const used = new Set<number>();
  for (const b of blocks) for (const [x, y] of cellsOf(b)) { const key = x * 1000 + y; if (used.has(key)) return true; used.add(key); }
  return false;
}

/** Changes one block and, with a fold, its twin on the other side. */
function change(d: ShipDesign, i: number, fold: Fold, next: Block): Result {
  const b = tidy(next), twin = twinBlock(d, i, fold);
  if (fold === null || twin === null) return put(d, new Map([[i, b]]), [], i);
  if (twin !== i) return put(d, new Map([[i, b], [twin, mirrorBlock(b, fold)]]), [], i);
  // It sits across the middle line, so it stays there. A notch to one side takes it out of the pair.
  if (b.side) return put(d, new Map([[i, b]]), [], i);
  const x = (fold - b.w) / 2;
  if (!Number.isInteger(x)) return { why: 'This size can’t sit in the middle. Turn off mirroring to use it.', wanted: [b] };
  return put(d, new Map([[i, { ...b, x }]]), [], i);
}

export const moveBlock = (d: ShipDesign, i: number, dx: number, dy: number, fold: Fold = null): Result => change(d, i, fold, { ...d.blocks[i], x: d.blocks[i].x + dx, y: d.blocks[i].y + dy });

/** `keep` says which edges stay where they are: the ones opposite the grip that is pulled. */
export function resizeBlock(d: ShipDesign, i: number, w: number, h: number, fold: Fold = null, keep: { right?: boolean; bottom?: boolean } = {}): Result {
  const b = d.blocks[i], [nw, nh] = nearestSize(b.symbol, w, h);
  if (nw === b.w && nh === b.h) return { design: d, at: i };
  return change(d, i, fold, { ...b, w: nw, h: nh, x: keep.right ? b.x + b.w - nw : b.x, y: keep.bottom ? b.y + b.h - nh : b.y });
}
/** The size is one of those on offer, but the block may have to shift to find room for it. */
export function setSize(d: ShipDesign, i: number, w: number, h: number, fold: Fold = null): Result {
  let first: Result | null = null;
  for (const keep of [{}, { right: true }, { bottom: true }, { right: true, bottom: true }]) { const r = resizeBlock(d, i, w, h, fold, keep); if (isDone(r)) return r; first ??= r; }
  return first!;
}

/** One step wider or taller (or back): the next size on offer that way. */
export function stepSize(d: ShipDesign, i: number, dw: number, dh: number, fold: Fold = null): Result {
  const b = d.blocks[i];
  if (anySize(b.symbol)) {
    // Across the middle a block can only grow on both sides at once.
    const by = fold !== null && dw && twinBlock(d, i, fold) === i ? 2 : 1, w = b.w + dw * by, h = b.h + dh;
    return w < 1 || h < 1 || w > LIMITS.block || h > LIMITS.block ? { why: 'It can’t get any ' + (dw + dh > 0 ? 'bigger.' : 'smaller.') } : setSize(d, i, w, h, fold);
  }
  const next = sizesOf(b.symbol).filter(([w, h]) => (dw ? (w - b.w) * dw > 0 : (h - b.h) * dh > 0)).sort((p, q) => Math.hypot(p[0] - b.w, p[1] - b.h) - Math.hypot(q[0] - b.w, q[1] - b.h))[0];
  return next ? setSize(d, i, next[0], next[1], fold) : { why: 'This part has no such size.' };
}

export function setSide(d: ShipDesign, i: number, side: Block['side'], fold: Fold = null): Result {
  const { side: _, ...b } = d.blocks[i];
  if (side && !canTurn({ ...b, side })) return { why: 'This part can’t fire to the side.' };
  return change(d, i, fold, side ? { ...b, side } : b);
}

/** Turns a block into another part, close to its old size. */
export function turnInto(d: ShipDesign, i: number, part: PartId, fold: Fold = null): Result {
  const { side, weak: _, ...old } = d.blocks[i], p = partInfo(part), shotgun = !!p.weapon?.fan;
  const outward: Block['side'] = shotgun ? side ?? sideAt(d, old.x + old.w / 2) : side;
  const make = (w: number, h: number): Block => tidy({ ...old, symbol: p.symbol, w, h, ...(outward && { side: outward }) });
  const sizes: Size[] = anySize(p.symbol) ? [[old.w, old.h], ...p.sizes] : [...p.sizes];
  // A forward cannon and a shotgun share a box, so a notch may have to go for the block to become what was asked.
  const options = sizes.flatMap(([w, h]) => { const b = make(w, h); return partOf(b) === part ? [b] : partOf({ ...b, side: undefined }) === part ? [(({ side: _s, ...r }) => r)(b) as Block] : []; });
  options.sort((a, b) => Math.abs(a.w - old.w) + Math.abs(a.h - old.h) - Math.abs(b.w - old.w) - Math.abs(b.h - old.h));
  let first: Result | null = null;
  for (const o of options) for (const x of new Set([old.x, old.x + old.w - o.w])) for (const y of new Set([old.y, old.y + old.h - o.h])) {
    const r = change(d, i, fold, { ...o, x, y });
    if (isDone(r)) return r;
    first ??= r;
  }
  return first ? { ...first, why: `There is no room for this here. ${p.name} needs ${options[0].w}×${options[0].h} squares.` } : { why: 'That is not possible here.' };
}

export function removeBlock(d: ShipDesign, i: number, fold: Fold = null): Result {
  const gone = new Set([i, twinBlock(d, i, fold) ?? i]), blocks = d.blocks.filter((_, k) => !gone.has(k));
  return blocks.length ? { design: { ...d, blocks }, at: null } : { why: 'A ship needs at least one block.' };
}

const middleOf = (d: ShipDesign) => { const xs = d.hull.flat().map((p) => p[0]); return (Math.min(...xs) + Math.max(...xs)) / 2; };
const sideAt = (d: ShipDesign, x: number): Block['side'] => (x < middleOf(d) ? 'left' : 'right');

/** Puts a new block, and with a fold its twin, exactly there. */
export function addAt(d: ShipDesign, b: Block, fold: Fold = null): Result {
  const added = [tidy(b)];
  if (fold !== null) { const m = mirrorBlock(added[0], fold); if (m.x !== b.x || m.side !== added[0].side) added.push(m); }
  return put(d, new Map(), added, d.blocks.length);
}

/** The free place inside the hull that is closest to `near`, or null. */
function freeSpot(d: ShipDesign, b: Omit<Block, 'x' | 'y'>, near: { x: number; y: number }, fold: Fold): Done | null {
  const all = d.hull.flat(), xs = all.map((p) => p[0]), ys = all.map((p) => p[1]), spots: [number, Block][] = [];
  for (let x = Math.floor(Math.min(...xs)); x + b.w <= Math.max(...xs) + 1; x++) for (let y = Math.floor(Math.min(...ys)); y + b.h <= Math.max(...ys) + 1; y++)
    spots.push([Math.hypot(x + b.w / 2 - near.x, y + b.h / 2 - near.y), { ...b, x, y }]);
  spots.sort((p, q) => p[0] - q[0]);
  const used = new Set(d.blocks.flatMap((o) => cellsOf(o).map((c) => c.join())));
  for (const [, s] of spots) {
    if (cellsOf(s).some((c) => used.has(c.join())) || outside(d, s).length) continue;
    const r = addAt(d, s, fold);
    if (isDone(r) && r.design.blocks.slice(d.blocks.length).every((o) => !outside(d, o).length)) return r;
  }
  return null;
}
/** Beside the ship, for when the hull is full. */
function besideShip(d: ShipDesign, b: Omit<Block, 'x' | 'y'>, near: { x: number; y: number }, fold: Fold): Result {
  const right = Math.ceil(Math.max(...d.hull.flat().map((p) => p[0]), ...d.blocks.map((o) => o.x + o.w))) + 1, y0 = Math.round(near.y - b.h / 2);
  for (let k = 0; k < 60; k++) { const r = addAt(d, { ...b, x: right, y: y0 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) }, fold); if (isDone(r)) return r; }
  return { why: 'There is no free place for another block.' };
}

/** Adds a part at the usual size, or a smaller one if only that fits. `outside` is true when the hull was full. */
export function addPart(d: ShipDesign, part: PartId, near: { x: number; y: number }, fold: Fold = null): Result & { outside?: boolean } {
  const p = partInfo(part), side = p.weapon?.fan ? sideAt(d, near.x) : undefined;
  const make = ([w, h]: Size) => ({ symbol: p.symbol, w, h, ...(side && { side }) });
  const usual = p.sizes[0][0] * p.sizes[0][1], sizes = p.sizes.filter(([w, h]) => w * h <= usual).sort((a, b) => b[0] * b[1] - a[0] * a[1]);
  for (const z of sizes) { const r = freeSpot(d, make(z), near, fold); if (r) return r; }
  return { ...besideShip(d, make(p.sizes[0]), near, fold), outside: true };
}
export function duplicateBlock(d: ShipDesign, i: number, fold: Fold = null): Result & { outside?: boolean } {
  const { x, y, ...b } = d.blocks[i], near = { x: x + b.w / 2, y: y + b.h / 2 };
  return freeSpot(d, b, near, fold) ?? { ...besideShip(d, b, near, fold), outside: true };
}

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
