/** Everything about a hull that doesn't depend on its metal or on the size of the picture. */
import type { ShipDesign } from '../../core/ship/design.ts';
import { exhaustsOf, type Exhaust } from './exhausts.ts';
import { heatOf } from './heat.ts';
import { bridgeOf, machinesOf, type Bridge, type Machine } from './machines.ts';
import { boundsOf, gridFor, outlineOf, type Bounds, type Outline } from './outline.ts';
import { plateMap, platesOf, zonesOf, type Plate } from './plates.ts';
import { blur, FAR, spread } from './raster.ts';

export type HullPlan = {
  design: ShipDesign; bounds: Bounds;
  /** Hull area in squares, and how deep its middle lies. */
  cells: number; deepest: number;
  /** `zone` holds the family index of each plate, `area` its size on the ship. */
  plates: Plate[]; zone: number[]; area: Float32Array;
  /** Distance to the edge, and the overall shape: a soft pillow, so that no block shows through. */
  hull: Outline; pillow: Float32Array;
  bridge: Bridge | null; machines: Machine[]; exhausts: Exhaust[];
};

/** Pixels per square while planning. */
const SCALE = 10;
/** Within this many squares of the edge there is only the rim. */
export const RIM = 0.8;

/** The zone of every pixel, and the distance to the nearest zone border or rim in squares. */
export function zonePixels(hull: Outline, plateAt: (x: number, y: number) => number, zone: number[]) {
  const { W, H, edge, scale } = hull, plate = new Uint16Array(W * H), zoneAt = new Uint8Array(W * H), room = new Float32Array(W * H).fill(FAR);
  for (let y = 0; y < H; y++) for (let x = 0, i = y * W; x < W; x++, i++) if (edge[i] > 0) { plate[i] = plateAt(x / scale + hull.x, y / scale + hull.y); zoneAt[i] = zone[plate[i]]; }
  for (let i = W; i < W * (H - 1); i++) if (edge[i] < RIM || (edge[i + 1] > 0 && zoneAt[i + 1] !== zoneAt[i]) || (edge[i + W] > 0 && zoneAt[i + W] !== zoneAt[i])) room[i] = 0;
  spread(room, W, H);
  for (let i = 0; i < room.length; i++) room[i] /= scale;
  return { plate, zoneAt, room };
}

export function planHull(design: ShipDesign): HullPlan {
  const bounds = boundsOf(design), hull = outlineOf(design, gridFor(bounds, SCALE));
  let cells = 0, deepest = 0;
  for (const e of hull.edge) if (e > 0) { cells += 1 / SCALE / SCALE; if (e > deepest) deepest = e; }
  const roll = deepest * 0.62, bulge = new Float32Array(hull.edge.length);
  for (let i = 0; i < bulge.length; i++) if (hull.edge[i] > 0) bulge[i] = 0.5 * roll * Math.sqrt(1 - (1 - Math.min(1, hull.edge[i] / roll)) ** 2);
  const pillow = blur(bulge, hull.W, hull.H, Math.round(SCALE * 0.34));
  const heat = heatOf(design, bounds, cells), plates = platesOf(bounds, cells, design.blocks.length), plateAt = plateMap(plates, bounds, SCALE);
  const { zone, area } = zonesOf(plates.length, plateAt, hull, heat, cells), { zoneAt, room } = zonePixels(hull, plateAt, zone), bridge = bridgeOf(bounds, hull, deepest);
  const areaOf = (k: number) => zone.reduce((n, z, p) => n + (z === k ? area[p] : 0), 0);
  return { design, bounds, hull, pillow, cells, deepest, plates, zone, area, bridge, machines: machinesOf(bounds, hull, zoneAt, room, heat, areaOf, bridge), exhausts: exhaustsOf(design, bounds.mid) };
}
