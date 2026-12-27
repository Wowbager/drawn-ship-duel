/**
 * What is mounted on the body instead of being part of it: outliers on their own struts, and the tips of weapons that fire out of a bare side.
 * Hull never flows into them. Each is made of a few simple pieces, and a modifier changes what the pieces and struts are made of.
 */
import type { Block, Point } from '../../core/ship/design.ts';
import type { ModId } from '../../core/ship/modifiers.ts';
import { partInfo, partOf } from '../../core/ship/parts.ts';
import type { BareSide } from './bare.ts';
import type { Outline } from './outline.ts';
import { turnOf } from '../../core/ship/aiming.ts';
import { fires, isWeapon } from './outliers.ts';
import { pixelAt } from './raster.ts';
import type { RGB } from './surfaces.ts';

export type Mount = {
  block: Block;
  /** The middle, which way it points, and half its length and width, in squares of the plan. */
  x: number; y: number; way: Point; long: number; wide: number;
  /** Where its strut starts, or null for a weapon that only looks out of the hull. */
  foot: Point | null;
};
export type Finish = 'metal' | 'dark' | 'glass' | 'copper' | 'hazard' | 'bone' | 'violet' | 'hot';
/** A bar from a to b, half as wide as `ra` and `rb` say. Later pieces lie on top of earlier ones. */
export type Piece = { a: Point; b: Point; ra: number; rb: number; /** Round like a pipe, or flat like a plate. */ round: boolean; /** Ends cut straight. */ blunt: boolean; colour: RGB; finish: Finish; /** Dark rings every so many squares, or 0. */ rings: number };

/** How far a weapon looks out of the hull, and the longest strut, in paper squares. */
const TIP = 0.55, REACH = 3.5;

/** Where a weapon points, also halfway to the side. */
const barrel = (b: Block): Point => { const a = (turnOf(b) * Math.PI) / 180; return b.slant ? [Math.sin(a), -Math.cos(a)] : fires(b); };

export function mountsOf(blocks: readonly Block[], outliers: readonly Block[], sides: readonly BareSide[], hull: Outline, mid: number, by: number): Mount[] {
  const make = (block: Block): Mount => {
    const engine = partInfo(partOf(block)).group === 'engines', wideWay = (block.x + block.w / 2) * by > mid ? -1 : 1, way: Point = isWeapon(block) ? barrel(block) : block.w > block.h ? [engine ? wideWay : -wideWay, 0] : [0, -1];
    const flat = !!way[0] && !block.slant;
    return { block, x: (block.x + block.w / 2) * by, y: (block.y + block.h / 2) * by, way, long: ((flat ? block.w : block.h) / 2) * by, wide: ((flat ? block.h : block.w) / 2) * by, foot: null };
  };
  const inBody = blocks.filter((b) => !outliers.includes(b) && isWeapon(b) && sides.some((s) => s.block === b && s.out[0] === fires(b)[0] && s.out[1] === fires(b)[1])).map((b) => {
    const m = make(b); let k = 0;
    while (k < m.long + by && hull.edge[pixelAt(hull, m.x + m.way[0] * k, m.y + m.way[1] * k)] > 0) k += 0.05;
    // The hull may end a little inside the field; the rest of the weapon stays under it.
    const move = k + TIP * by - m.long;
    return { ...m, x: m.x + m.way[0] * move, y: m.y + m.way[1] * move };
  });

  // Every strut starts at the nearest place: the body, or a neighbour that already hangs on it.
  const left = outliers.map(make), done: Mount[] = [], ground = new Map(left.map((m) => [m, nearest(hull, m, mid, by)]));
  const touching = (a: Block, b: Block) => a.x <= b.x + b.w && b.x <= a.x + a.w && a.y <= b.y + b.h && b.y <= a.y + a.h;
  while (left.length) {
    let best = { m: left[0], foot: null as Point | null, far: Infinity };
    for (const m of left) {
      const g = ground.get(m); if (g && g.far < best.far) best = { m, ...g };
      for (const o of done) { const far = Math.hypot(o.x - m.x, o.y - m.y) * 0.8; if (touching(m.block, o.block) && far < best.far) best = { m, foot: [o.x, o.y], far }; }
    }
    left.splice(left.indexOf(best.m), 1); done.push({ ...best.m, foot: best.far < REACH * by + Math.max(best.m.long, best.m.wide) ? best.foot : null });
  }
  return [...inBody, ...done];
}
/** The nearest place well inside the body. Of two equally near ones the inner one, so that both sides of a ship match. */
function nearest(hull: Outline, m: Mount, mid: number, by: number): { foot: Point; far: number } | null {
  let best: { foot: Point; far: number } | null = null, least = Infinity;
  const { W, H, scale, edge } = hull, deep = Math.min(0.5 * by, 0.5 * edge.reduce((n, e) => Math.max(n, e), 0));
  for (let j = 0; j < H; j += 2) for (let i = 0; i < W; i++) if (edge[j * W + i] > deep) {
    const x = i / scale + hull.x, y = j / scale + hull.y, dx = Math.abs(x - m.x), dy = Math.abs(y - m.y);
    // Straight struts look better than slanted ones.
    const far = Math.hypot(dx, dy), v = far + 0.12 * Math.min(dx, dy) + 0.01 * Math.abs(x - mid);
    // No pixel lies exactly behind a part in the middle, but its strut should.
    if (v < least) { least = v; best = { foot: [dx < 0.6 / scale ? m.x : x, y], far }; }
  }
  return best;
}

const STEEL: RGB = [92, 94, 98], DARK: RGB = [44, 44, 48], CRYSTAL: RGB = [206, 210, 178], OCHRE: RGB = [176, 126, 66], PALE: RGB = [170, 170, 162], BRASS: RGB = [152, 134, 84];
/** Places on a mount: `u` across from -1 to 1, `v` along it from its back at -1 to its front at 1. */
type Part = [u0: number, v0: number, u1: number, v1: number, ra: number, rb: number, colour: RGB | null, more?: { flat?: true; tip?: true; rings?: number; finish?: Finish }];
/** What each looks like. Widths are shares of half its width, `null` is the metal of the ship. */
function partsOf(m: Mount): Part[] {
  const twin = m.block.w > 1 && m.block.h > 1, slim = Math.min(1, m.long / m.wide / 2), barrels = twin ? [-0.42, 0.42] : [0], thick = twin ? 0.55 : 1;
  switch (m.block.symbol) {
    case 'cannon': return [...barrels.flatMap((u): Part[] => [[u, -0.3, u, 0.96, 0.3 * thick, 0.26 * thick, STEEL], [u, 0.74, u, 0.96, 0.42 * thick, 0.42 * thick, DARK]]), [0, -0.94, 0, 0.02, 0.72, 0.62, null, { flat: true }], [0, -0.72, 0, -0.3, 0.34, 0.34, STEEL]];
    case 'shotgun': return [[0, -0.94, 0, 0.1, 0.74, 0.62, null, { flat: true }], ...[-0.34, 0, 0.34].flatMap((u): Part[] => [[u * 0.8, -0.2, u * 1.5, 0.9, 0.24, 0.22, STEEL], [u * 1.35, 0.7, u * 1.5, 0.9, 0.3, 0.3, DARK]]), [0, -0.6, 0, -0.25, 0.4, 0.4, BRASS]];
    case 'torpedo': return [[0, -0.92, 0, 0.7, 0.66, 0.74, null, { rings: 0.8 }], [0, 0.4, 0, 0.94, 0.86, 0.86, STEEL], [0, 0.72, 0, 0.98, 0.56, 0.56, DARK], [0, 0.9, 0, 0.91, 0.36, 0.36, CRYSTAL, { tip: true }]];
    case 'aimingUnit': return [[0, -0.86, 0, 0.3, 0.44, 0.44, STEEL], [-0.72, 0, 0.72, 0, 0.12, 0.12, DARK], [0, -0.72, 0, 0.94, 0.12, 0.12, DARK], [0, 0, 0, 0.001, 0.56, 0.56, null, { tip: true, rings: 0.4 }], [0, 0, 0, 0.001, 0.24, 0.24, CRYSTAL, { tip: true }]];
    case 'laser': return [[0, -0.2, 0, 0.98, 0.36, 0.06, CRYSTAL, { tip: true }], [0, -0.94, 0, 0.1, 0.72, 0.46, null, { rings: 0.62 }], [0, 0.02, 0, 0.16, 0.56, 0.5, BRASS]];
    case 'rocket': return [[0, -0.92, 0, 0.5, 0.74, 0.74, null, { flat: true }], ...barrels.flatMap((u): Part[] => [[u, -0.7, u, 0.62, 0.4 * thick, 0.4 * thick, PALE], [u, 0.6, u, 0.98, 0.4 * thick, 0.03, OCHRE, { tip: true }]])];
    case 'missile': { const n = Math.max(2, Math.round(m.wide * 2.2)), r = 0.72 / n; return [...Array.from({ length: n }, (_, i): Part => { const u = ((i + 0.5) / n) * 1.6 - 0.8; return [u, 0.3, u, 0.96, r, r, OCHRE]; }), [0, -0.94, 0, 0.72, 0.84, 0.84, null, { flat: true, rings: 0.9 }]]; }
    case 'area': { const n = Math.max(1, Math.round(m.long / m.wide)); return [[0, -0.92, 0, 0.6, 0.4, 0.4, STEEL], ...Array.from({ length: n }, (_, i): Part => { const v = 1 - (1.7 * slim * 2 * (i + 0.5)) / Math.max(1, n * slim * 2) * 0.9, r = i ? 0.62 : 0.82; return [-0.001, v - 0.02, 0.001, v - 0.02, r, r, i ? null : BRASS, { tip: true, rings: 0.36 }]; }).reverse()]; }
    case 'engine': return [[0, -0.96, 0, -0.5, 0.78, 0.5, DARK, { finish: 'hot' }], [0, -0.62, 0, 0.62, 0.62, 0.7, null, { rings: 0.5 }], [0, 0.5, 0, 0.9, 0.7, 0.42, STEEL]];
    case 'tank': case 'armouredTank': return [[0, -0.9, 0, 0.9, 0.36, 0.36, STEEL], [0, -0.5, 0, 0.5, 0.74, 0.74, null, { tip: true, rings: 1.1 }]];
    case 'armour': case 'reactiveArmour': return [[0, -0.88, 0, 0.1, 0.62, 0.86, null, { flat: true }], [0, 0, 0, 0.88, 0.86, 0.5, null, { flat: true }]];
    case 'energyShield': case 'shieldGenerator': return [[0, -0.8, 0, 0.8, 0.4, 0.4, STEEL], [0, 0, 0, 0, 0.8, 0.8, PALE, { tip: true, rings: 0.4 }]];
    case 'empty': return [[-0.6, -0.8, -0.6, 0.8, 0.12, 0.12, STEEL], [0.6, -0.8, 0.6, 0.8, 0.12, 0.12, STEEL], [-0.6, -0.7, 0.6, 0.7, 0.1, 0.1, DARK], [0.6, -0.7, -0.6, 0.7, 0.1, 0.1, DARK]];
    default: return [[0, -0.92, 0, 0.92, 0.5, 0.5, STEEL], [0, -0.74, 0, 0.74, 0.72, 0.72, DARK], [0, -0.6, 0, 0.6, 0.82, 0.82, null], [0, -0.1, 0, 0.1, 0.86, 0.86, STEEL]];
  }
}
/** What modifiers make struts and outliers of. Struts change first, then the outliers themselves. */
const MADE_OF: Record<ModId, Finish> = { engine: 'hazard', light: 'metal', reload: 'glass', storage: 'violet', thrift: 'copper', regen: 'bone' };
const FRAME: RGB = [176, 168, 146];

/** All pieces of a ship's mounts, struts first. */
export function piecesOf(mounts: readonly Mount[], metal: RGB, by: number, mod: { id: ModId; level: number } | undefined): Piece[] {
  const struts: Piece[] = [], out: Piece[] = [], id = mod?.id, level = mod?.level ?? 0, bar = (list: Piece[], a: Point, b: Point, ra: number, rb: number, colour: RGB, finish: Finish = 'metal', more: Partial<Piece> = {}) => list.push({ a, b, ra, rb, colour, finish, round: true, blunt: true, rings: 0, ...more });
  for (const m of mounts) {
    const [wx, wy] = m.way, to = (u: number, v: number): Point => [m.x + wx * v * m.long - wy * u * m.wide, m.y + wy * v * m.long + wx * u * m.wide], gun = isWeapon(m.block);
    if (m.foot) {
      const [fx, fy] = m.foot, long = Math.hypot(m.x - fx, m.y - fy) || 1, nx = -(m.y - fy) / long, ny = (m.x - fx) / long, along = (t: number, off: number): Point => [fx + (m.x - fx) * t + nx * off, fy + (m.y - fy) * t + ny * off];
      const half = Math.min(0.25 * by, 0.6 * m.wide), thick = 0.115 * by, finish = id ? MADE_OF[id] : 'metal';
      if (id === 'regen') {
        // A bony limb, with a knuckle in the middle.
        const bend = 0.16 * by * Math.sign((m.x - fx) * (m.y - fy) || 1), r = (0.17 + 0.03 * level) * by;
        bar(struts, along(0, 0), along(0.5, bend), r * 1.2, r * 0.8, metal, finish, { blunt: false }); bar(struts, along(0.5, bend), along(1, 0), r * 0.8, r, metal, finish, { blunt: false }); bar(struts, along(0.5, bend), along(0.51, bend), r * 1.25, r * 1.25, metal, finish, { blunt: false });
      } else if (id === 'light') {
        const n = Math.max(2, Math.round(long / (0.5 * by))), w = Math.min(half * (1.2 + 0.25 * level), 0.85 * m.wide) * (m.x < fx ? -1 : 1);
        for (let k = 0; k < n; k++) bar(struts, along(k / n, k % 2 ? w : -w), along((k + 1) / n, k % 2 ? -w : w), thick * 0.6, thick * 0.6, FRAME);
        for (const off of [-w, w]) bar(struts, along(0, off), along(1, off), thick * 0.8, thick * 0.8, FRAME);
      } else {
        bar(struts, along(0, 0), along(1, 0), half * 0.95, half * 0.95, DARK, 'dark', { round: false });
        if (id === 'storage') bar(struts, along(0, 0), along(1, 0), half * 0.55, half * 0.55, metal, 'violet', { rings: 0.7 });
        for (const off of [-half, half]) bar(struts, along(0, off), along(1, off), thick * (id ? 1.15 : 1), thick * (id ? 1.15 : 1), id === 'storage' ? STEEL : metal, id === 'storage' ? 'metal' : finish);
      }
    }
    for (const [u0, v0, u1, v1, ra, rb, colour, { flat, tip, rings = 0, finish = 'metal' } = {}] of partsOf(m)) {
      // At level 2 the plain parts change too, at level 3 everything but the muzzles.
      const changed = id && id !== 'light' && finish === 'metal' && ((level > 1 && !colour) || (level > 2 && !(gun && v1 > 0.9))) ? (id === 'engine' && level < 3 ? 'metal' : id === 'engine' && colour ? 'metal' : MADE_OF[id]) : finish;
      bar(out, to(u0, v0), to(u1, v1), ra * m.wide, rb * m.wide, colour ?? (id === 'light' && level > 1 ? FRAME : metal), changed, { round: !flat, blunt: !tip, rings: rings * by });
    }
    // A sign of the modifier on each, from the first level on.
    if (id === 'thrift') for (const v of [-0.55, -0.25, 0.05].slice(0, level)) bar(out, to(0, v - 0.05), to(0, v + 0.05), 0.8 * m.wide, 0.8 * m.wide, metal, 'copper');
    if (id === 'storage') bar(out, to(0, -0.72), to(0, -0.72 + 0.18 * level), 0.34 * m.wide, 0.34 * m.wide, metal, 'violet', { blunt: false });
    if (id === 'engine' && m.block.symbol === 'engine') bar(out, to(0, 0.1), to(0, 0.36), 0.74 * m.wide, 0.74 * m.wide, metal, 'hazard');
    if (id === 'reload' && gun) bar(out, to(0, -0.8), to(0, -0.1), 0.4 * m.wide, 0.3 * m.wide, metal, 'glass');
  }
  return [...struts, ...out];
}
/** How deep a place lies inside a piece, less than 0 outside, how far along it is, and how far from its middle line. */
export function within(p: Piece, x: number, y: number): { deep: number; t: number; off: number; r: number } {
  const dx = p.b[0] - p.a[0], dy = p.b[1] - p.a[1], long = Math.hypot(dx, dy) || 1e-6, k = ((x - p.a[0]) * dx + (y - p.a[1]) * dy) / long, t = Math.min(1, Math.max(0, k / long)), r = p.ra + (p.rb - p.ra) * t;
  const off = Math.hypot(x - p.a[0] - t * dx, y - p.a[1] - t * dy);
  if (!p.blunt) return { deep: r - off, t, off, r };
  const across = Math.abs((x - p.a[0]) * dy - (y - p.a[1]) * dx) / long;
  return { deep: Math.min(r - across, k, long - k), t, off: across, r };
}
