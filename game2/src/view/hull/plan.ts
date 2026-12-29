/**
 * Everything about a hull that doesn't depend on its looks or on the size of the picture.
 * Small ships are worked out at a larger size, so that they get as many plates and details as large ones. All measures in a plan are in these
 * larger squares; `onPaper` gives those of the drawing.
 */
import { polyArea } from '../../core/geometry.ts';
import type { Point, ShipDesign } from '../../core/ship/design.ts';
import { exhaustsOf, seepsOf, type Exhaust } from './exhausts.ts';
import { guidesOf, type Guides } from './guides.ts';
import { heatOf } from './heat.ts';
import { bridgeOf, machinesOf, type Bridge, type Machine } from './machines.ts';
import { mountsOf, piecesOf, within, type Mount } from './mounts.ts';
import { boundsOf, distances, gridFor, outlineOf, type Bounds, type Outline } from './outline.ts';
import { plateMap, platesOf, zonesOf, type Plate } from './plates.ts';
import { blur, FAR, MARGIN, pixelAt, spread } from './raster.ts';

export type HullPlan = {
  /** How many times larger than on paper everything here is. */
  by: number;
  /** Empty squares around the ship. */
  margin: number;
  /** Of the body, and of the whole drawing. */
  bounds: Bounds; frame: Bounds;
  /** Hull area in squares, and how deep its middle lies. */
  cells: number; deepest: number;
  /** `zone` holds the family index of each plate, `area` its size on the ship. */
  plates: Plate[]; zone: number[]; area: Float32Array;
  /** Distance to the edge, and the overall shape: a soft pillow, so that no block shows through. */
  hull: Outline; pillow: Float32Array;
  /** What is mounted on the hull, and the edge of everything together. */
  mounts: Mount[]; outer: Float32Array;
  bridge: Bridge | null; machines: Machine[]; exhausts: Exhaust[]; /** Faint exhaust of covered engines, of which the hull shows nothing. */ seeps: Exhaust[];
  /** What modifiers follow. */
  guides: Guides;
};

/** Pixels per square while planning. */
const SCALE = 10;
/** Within this many squares of the edge there is only the rim. */
export const RIM = 0.8;

/** The zone of every pixel, and the distance to the nearest zone border or rim in squares. */
export function zonePixels(hull: Outline, plateAt: (x: number, y: number) => number, zone: number[]) {
  const { W, H, edge, scale } = hull, plate = new Uint16Array(W * H), zoneAt = new Uint8Array(W * H), room = new Float32Array(W * H).fill(FAR);
  for (let y = 0; y < H; y++) for (let x = 0, i = y * W; x < W; x++, i++) if (edge[i] > 0) { plate[i] = plateAt(x / scale + hull.x, y / scale + hull.y); zoneAt[i] = zone[plate[i]]; }
  // Beside it, a pixel looks towards the middle, so that borders lie in the same place on both sides.
  for (let y = 1; y < H - 1; y++) for (let x = 0, i = y * W; x < W; x++, i++) { const n = x < W / 2 ? i + 1 : i - 1; if (edge[i] < RIM || (edge[n] > 0 && zoneAt[n] !== zoneAt[i]) || (edge[i + W] > 0 && zoneAt[i + W] !== zoneAt[i])) room[i] = 0; }
  spread(room, W, H);
  for (let i = 0; i < room.length; i++) room[i] /= scale;
  return { plate, zoneAt, room };
}

/** Ships of at least this many squares are worked out as they are, smaller ones up to `most` times larger. */
const DETAIL = { cells: 125, most: 2.4 };
/** Shields glow this far around the ship, in squares of the drawing. */
const SHIELD = 3;
function enlargement(d: ShipDesign): number {
  const area = d.hull.reduce((n, o) => n + polyArea(o.map(([x, y]) => ({ x, y }))), 0);
  return Math.min(DETAIL.most, Math.max(1, Math.sqrt(DETAIL.cells / Math.max(1, area))));
}

/** Moves a nozzle in to where the hull ends, which can be a little inside the field of its engine. */
function onHull(e: Exhaust, hull: Outline, by: number): Exhaust {
  for (let k = 0; k < 1.6 * by; k += 0.05) { const x = e.x - e.way * k, y = e.way ? e.y : e.y - k; if (hull.edge[pixelAt(hull, x, y)] > 0) return { ...e, x, y }; }
  return e;
}
/** Where the body lies. Its middle stays the middle of the drawing. */
function boundsIn({ W, H, edge, scale, x, y }: Outline, { mid }: Bounds): Bounds {
  let top = H, low = 0, half = 0;
  for (let j = 0, i = 0; j < H; j++) for (let k = 0; k < W; k++, i++) if (edge[i] > 0) { top = Math.min(top, j); low = Math.max(low, j); half = Math.max(half, Math.abs(k / scale + x - mid)); }
  return { left: mid - half, top: top / scale + y, w: 2 * half, h: (low - top) / scale, mid };
}
/** The edge of the hull and everything mounted on it. */
function edgeWith(hull: Outline, mounts: Mount[], by: number): Float32Array {
  if (!mounts.length) return hull.edge;
  const { W, H, scale } = hull, all = hull.edge.map((e) => -e * scale), at = (v: number, from: number) => Math.round((v - from) * scale);
  for (const p of piecesOf(mounts, [0, 0, 0], by, undefined)) {
    const r = Math.max(p.ra, p.rb) + 0.3;
    for (let j = Math.max(1, at(Math.min(p.a[1], p.b[1]) - r, hull.y)); j < Math.min(H - 1, at(Math.max(p.a[1], p.b[1]) + r, hull.y)); j++) for (let i = Math.max(1, at(Math.min(p.a[0], p.b[0]) - r, hull.x)); i < Math.min(W - 1, at(Math.max(p.a[0], p.b[0]) + r, hull.x)); i++) all[j * W + i] = Math.min(all[j * W + i], -within(p, i / scale + hull.x, j / scale + hull.y).deep * scale);
  }
  return distances(all, W, H, scale);
}
export function planHull(design: ShipDesign): HullPlan {
  const by = enlargement(design), margin = Math.max(MARGIN, SHIELD * by), large: ShipDesign = { ...design, hull: design.hull.map((o) => o.map(([x, y]): Point => [x * by, y * by])), blocks: design.blocks.map((b) => ({ ...b, x: b.x * by, y: b.y * by, w: b.w * by, h: b.h * by })) };
  const frame = boundsOf(large), { hull, drawn, sides, outliers } = outlineOf(large, gridFor(frame, SCALE, margin), design, by), bounds = outliers.length ? boundsIn(hull, frame) : frame;
  let cells = 0, deepest = 0;
  for (const e of hull.edge) if (e > 0) { cells += 1 / SCALE / SCALE; if (e > deepest) deepest = e; }
  const roll = deepest * 0.62, bulge = new Float32Array(hull.edge.length);
  for (let i = 0; i < bulge.length; i++) if (hull.edge[i] > 0) bulge[i] = 0.5 * roll * Math.sqrt(1 - (1 - Math.min(1, hull.edge[i] / roll)) ** 2);
  const pillow = blur(bulge, hull.W, hull.H, Math.round(SCALE * 0.34));
  const heat = heatOf(design, bounds, cells, by), plates = platesOf(bounds, cells, design.blocks.length), plateAt = plateMap(plates, bounds, SCALE);
  const { zone, area } = zonesOf(plates.length, plateAt, hull, heat, cells), { zoneAt, room } = zonePixels(hull, plateAt, zone), bridge = bridgeOf(bounds, hull, deepest, by);
  const areaOf = (k: number) => zone.reduce((n, z, p) => n + (z === k ? area[p] : 0), 0);
  const mounts = mountsOf(design.blocks, outliers, sides, hull, bounds.mid, by), outer = edgeWith(hull, mounts, by);
  const open = exhaustsOf(design, bounds.mid / by, outliers), placed = (e: Exhaust) => onHull({ ...e, x: e.x * by, y: e.y * by, width: e.width * by }, { ...hull, edge: outer }, by);
  const exhausts = open.map(placed), seeps = seepsOf(design, open).map(placed);
  const guides = guidesOf({ design, by, bounds, hull, drawn, mounts, exhausts, plates: plates.length, plateAt, plateArea: area });
  return { by, margin, bounds, frame, hull, mounts, outer, pillow, cells, deepest, plates, zone, area, bridge, machines: machinesOf(bounds, hull, zoneAt, room, heat, areaOf, bridge), exhausts, seeps, guides };
}
/** The outline with everything mounted on it, and all exhausts, in squares of the drawing. */
export function onPaper({ by, hull, outer, exhausts, seeps }: HullPlan): { hull: Outline; exhausts: Exhaust[] } {
  return { hull: { ...hull, scale: hull.scale * by, x: hull.x / by, y: hull.y / by, edge: outer.map((e) => e / by) }, exhausts: [...exhausts, ...seeps].map((e) => ({ ...e, x: e.x / by, y: e.y / by, width: e.width / by })) };
}
