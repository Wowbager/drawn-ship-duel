/**
 * A ship exactly as it is on paper: outlines, and boxes with a symbol in them. Nothing worked out is stored here.
 * Which part a box is follows from its symbol and size (parts.ts); what the ship can do follows in stats.ts.
 * This is the format of saved ships, shared links and the scanner, so changing it needs a new VERSION and a step in `upgrade`.
 */
import { polyArea } from '../geometry.ts';

export const VERSION = 2;

export const SYMBOLS = ['reactor', 'tank', 'armouredTank', 'armour', 'reactiveArmour', 'energyShield', 'shieldGenerator',
  'engine', 'reloader', 'amplifier', 'rangeExtender', 'cannon', 'laser', 'rocket', 'missile', 'area', 'shotgun', 'torpedo', 'aimingUnit', 'empty'] as const;
export type SymbolId = (typeof SYMBOLS)[number];
/** A drawn box without a symbol: room kept for a part that comes later. It weighs nothing, does nothing, costs nothing and counts for no class. */
export const isEmpty = (b: { symbol: SymbolId }) => b.symbol === 'empty';

/** Whole paper squares; x and y are the top-left corner. The nose points up the page, towards smaller y. */
export type Box = { x: number; y: number; w: number; h: number };
export type Block = Box & {
  symbol: SymbolId;
  /** A weapon with a notch fires to that side by itself, if the ship has the aiming power for it (aiming.ts). Left out, it points forward. */
  side?: 'left' | 'right';
  /** Only with `side`: halfway between forward and that side, instead of straight to it. */
  slant?: true;
  /** Weaker version, used by small enemies only. */
  weak?: true;
};
export type Point = [x: number, y: number];
export type ShipDesign = {
  version: typeof VERSION;
  name: string;
  /** One or more closed outlines in paper squares. Separate ones, such as side pods, still fly as one rigid ship. */
  hull: Point[][];
  blocks: Block[];
};

export const LIMITS = { name: 30, blocks: 500, outlines: 12, points: 600, block: 12, size: 80, /** Squares under all outlines together: one full page. */ area: 6400 } as const;

/** The paper squares a block covers. */
export function cellsOf(b: Box): Point[] {
  const out: Point[] = [];
  for (let j = 0; j < b.h; j++) for (let i = 0; i < b.w; i++) out.push([b.x + i, b.y + j]);
  return out;
}

export class DesignError extends Error {}
const fail = (why: string): never => { throw new DesignError(why); };
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const whole = (v: unknown, lo: number, hi: number): number => (Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi ? (v as number) : fail('A block is in an impossible place or has an impossible size.'));

/** The only way data from outside (storage, links, files, the scanner) becomes a ShipDesign. Throws DesignError with words for the player. */
export function parseDesign(input: unknown): ShipDesign {
  const d = withoutRetired(upgrade(input));
  if (!Array.isArray(d.blocks) || !d.blocks.length) return fail('This ship has no blocks.');
  if (d.blocks.length > LIMITS.blocks) return fail('This ship has too many blocks.');
  const used = new Set<string>();
  const blocks = d.blocks.map((v): Block => {
    if (!isObject(v) || !SYMBOLS.includes(v.symbol as SymbolId)) return fail('This ship uses a symbol the game does not know.');
    const b: Block = { symbol: v.symbol as SymbolId, x: whole(v.x, -LIMITS.size, LIMITS.size), y: whole(v.y, -LIMITS.size, LIMITS.size), w: whole(v.w, 1, LIMITS.block), h: whole(v.h, 1, LIMITS.block) };
    // The weak version points nowhere, and links have no room for both.
    if (v.weak === true) b.weak = true;
    else if (v.side === 'left' || v.side === 'right') { b.side = v.side; if (v.slant === true) b.slant = true; }
    for (const c of cellsOf(b)) { if (used.has(c.join())) return fail('Two blocks overlap.'); used.add(c.join()); }
    return b;
  });
  if (!Array.isArray(d.hull) || !d.hull.length || d.hull.length > LIMITS.outlines) return fail('This ship has no usable outline.');
  let points = 0;
  const hull = d.hull.map((o) => {
    if (!Array.isArray(o) || o.length < 3 || (points += o.length) > LIMITS.points) return fail('This ship has no usable outline.');
    return o.map((p): Point => {
      if (!Array.isArray(p) || p.length !== 2 || !p.every((n) => Number.isFinite(n) && Math.abs(n) <= LIMITS.size)) return fail('This ship has no usable outline.');
      return [p[0], p[1]];
    });
  });
  const all = hull.flat(), span = (k: 0 | 1) => Math.max(...all.map((p) => p[k])) - Math.min(...all.map((p) => p[k]));
  if (span(0) > LIMITS.size || span(1) > LIMITS.size || span(0) < 0.5 || span(1) < 0.5) return fail('This ship is too large or too small.');
  if (hull.reduce((n, o) => n + polyArea(o.map(([x, y]) => ({ x, y }))), 0) > LIMITS.area) return fail('This ship has too many large outlines.');
  return freeze({ version: VERSION, name: cleanName(d.name), hull, blocks });
}

/** Cutting a long name must not leave half an emoji at its end. */
export const cleanName = (v: unknown): string => (typeof v === 'string' ? v : '').replace(/\s+/g, ' ').trim().slice(0, LIMITS.name).replace(/[\uD800-\uDBFF]$/, '').trim() || 'My ship';

/** Brings older formats up to date, one version at a time. */
function upgrade(input: unknown): Record<string, unknown> {
  if (!isObject(input)) return fail('This is not a ship.');
  if (input.version === undefined) return fromFirst(fromDemo(input));
  if (typeof input.version === 'number' && input.version > VERSION) return fail('This ship was made with a newer version of the game.');
  if (input.version === 1) return fromFirst(input);
  if (input.version !== VERSION) return fail('This is not a ship.');
  return input;
}

/** The antimatter reactor is gone. It was a plus in a box of 3 by 3, so its five squares become reactors and its neighbours in the corners stay where they are.
 * Every other ship of the same version reads as before, so this needs no new version. */
function withoutRetired(d: Record<string, unknown>): Record<string, unknown> {
  if (!Array.isArray(d.blocks) || d.blocks.length > LIMITS.blocks) return d;
  return { ...d, blocks: (d.blocks as unknown[]).flatMap((b) => {
    if (!isObject(b) || b.symbol !== 'antimatter') return [b];
    const { x, y } = b as { x: number; y: number }, part = (dx: number, dy: number, h: number) => ({ symbol: 'reactor', x: x + dx, y: y + dy, w: 1, h });
    return b.w === 3 && b.h === 3 ? [part(1, 0, 3), part(0, 1, 1), part(2, 1, 1)] : [{ ...b, symbol: 'reactor' }];
  }) };
}

/** In version 1 a wide cannon with a notch was a shotgun, a long missile was a heavy rocket, and a range extender was a step that left one corner of its box free. */
function fromFirst(d: Record<string, unknown>): Record<string, unknown> {
  if (!Array.isArray(d.blocks) || d.blocks.length > LIMITS.blocks) return { ...d, version: 2 };
  const all = d.blocks as unknown[], is = (b: unknown): b is Record<string, unknown> & { x: number; y: number; w: number; h: number } => isObject(b) && ['x', 'y', 'w', 'h'].every((k) => Number.isInteger(b[k]));
  const taken = (x: number, y: number, by: unknown) => all.some((o) => o !== by && is(o) && x >= o.x && x < o.x + o.w && y >= o.y && y < o.y + o.h);
  return { ...d, version: 2, blocks: all.flatMap((b) => {
    if (!is(b)) return [b];
    if (b.symbol === 'cannon' && b.w > 1 && b.side) return [{ ...b, symbol: 'shotgun' }];
    if (b.symbol === 'missile' && b.h > 2 * b.w) return [{ ...b, symbol: 'rocket' }];
    // Where a neighbour stands in the free corner, the extender keeps its lower four squares and leaves the fifth as an empty field.
    if (b.symbol === 'rangeExtender' && b.w === 2 && b.h === 3 && taken(b.x, b.y, b)) return [{ ...b, y: b.y + 1, h: 2 }, { symbol: 'empty', x: b.x + 1, y: b.y, w: 1, h: 1 }];
    return [b];
  }) };
}

/** The first demo stored block types where version 1 stores symbols. */
const DEMO: Record<string, SymbolId> = {
  speedEngine: 'engine', turnEngine: 'engine', titanEngine: 'engine', missiles: 'missile', acid: 'area', pulsar: 'area', plasmaWeb: 'area',
  pulse: 'cannon', neutron: 'cannon', shotgun: 'cannon', beam: 'laser', lightning: 'laser',
};
function fromDemo(d: Record<string, unknown>): Record<string, unknown> {
  if (!Array.isArray(d.blocks) || !isObject(d.blocks[0]) || !Array.isArray(d.hull)) return fail('This is not a ship.');
  // One ship was typed half a square off the grid; moving all of it changes nothing about how it flies.
  const off = (v: unknown) => (typeof v === 'number' ? v - Math.floor(v) : 0), dx = off(d.blocks[0].x), dy = off(d.blocks[0].y);
  const move = (v: unknown, by: number) => (typeof v === 'number' ? v - by : v);
  return {
    version: 1, name: d.name, hull: d.hull.map((o) => (Array.isArray(o) ? o.map((p) => (Array.isArray(p) ? [move(p[0], dx), move(p[1], dy)] : p)) : o)),
    blocks: d.blocks.map((b) => {
      if (!isObject(b) || typeof b.type !== 'string') return fail('This is not a ship.');
      const angle = typeof b.angle === 'number' ? b.angle : 0;
      return { symbol: DEMO[b.type] ?? b.type, x: move(b.x, dx), y: move(b.y, dy), w: b.w, h: b.h, ...(Math.abs(angle) > 30 && { side: angle < 0 ? 'left' : 'right' }), ...(b.type === 'pulsar' && b.mark !== 2 && { weak: true }) };
    }),
  };
}

function freeze<T>(v: T): T {
  if (typeof v === 'object' && v !== null && !Object.isFrozen(v)) { Object.freeze(v); Object.values(v).forEach(freeze); }
  return v;
}
/** Works a thing out once per ship. Only for parsed ships: those are frozen, so the answer can't go stale. */
export function remembered<T>(work: (d: ShipDesign) => T): (d: ShipDesign) => T {
  const known = new WeakMap<ShipDesign, T>();
  return (d) => {
    if (!Object.isFrozen(d)) return work(d);
    if (!known.has(d)) known.set(d, work(d));
    return known.get(d)!;
  };
}

/** The same outlines and blocks, whatever the order of a block's fields. The name doesn't count. */
export const sameDrawing = (a: ShipDesign, b: ShipDesign) => a === b || drawingKey(a) === drawingKey(b);
const drawingKey = (d: ShipDesign) => JSON.stringify([d.hull, d.blocks.map((b) => [b.symbol, b.x, b.y, b.w, b.h, `${b.side ?? ''}${b.slant ? '+' : ''}`, b.weak === true])]);
