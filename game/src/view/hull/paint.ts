/** Paints a planned hull into plain pixels: shape, surfaces, then light from the front left. */
import type { MetalId } from '../../core/battle/types.ts';
import type { Exhaust } from './exhausts.ts';
import { FAMILIES } from './heat.ts';
import { gridFor, type Outline } from './outline.ts';
import { plateMap } from './plates.ts';
import { RIM, zonePixels, type HullPlan } from './plan.ts';
import { fraction, hash, metalWear, resample, smooth, wearAt, type Grid } from './raster.ts';
import { bridgeOn, machineOn, shadesOf, SURFACES, type Ship, type Spot } from './surfaces.ts';

export type HullPixels = Grid & { data: Uint8ClampedArray<ArrayBuffer> };

export function paintHull(plan: HullPlan, metal: MetalId, scale: number): HullPixels {
  const { bounds, deepest, bridge, machines } = plan, grid = gridFor(bounds, scale), hull: Outline = { ...grid, edge: resample(plan.hull.edge, plan.hull, grid) }, { W, H, edge } = hull, N = W * H;
  const { plate, zoneAt, room } = zonePixels(hull, plateMap(plan.plates, bounds, scale), plan.zone), shades = shadesOf(metal);
  const ship: Ship = { shades, top: bounds.top, h: bounds.h, big: plan.cells > 250 }, chances = plan.plates.map((_, p) => hash(p + 1, 3, 7));

  const pillow = resample(plan.pillow, plan.hull, grid);
  const height = new Float32Array(N), colour = new Float32Array(N * 3), { wear, scratch } = metalWear();
  const s: Spot = { x: 0, y: 0, side: 0, room: 0, raised: 0, chance: 0, seam: false, z: 0, tone: 1, dark: 0, wear: 0, colour: shades.deck };
  for (let py = 1; py < H - 1; py++) {
    s.y = py / scale + hull.y;
    const near = machines.filter((m) => Math.abs(m.y - s.y) < m.r * 1.12), withBridge = bridge && Math.abs(bridge.y - s.y) < bridge.long * 1.2;
    for (let px = 1, i = py * W + 1; px < W - 1; px++, i++) {
      const e = edge[i];
      if (e <= 0) continue;
      const family = e < RIM ? 0 : zoneAt[i];
      s.x = px / scale + hull.x; s.side = Math.abs(s.x - bounds.mid); s.room = room[i];
      s.z = pillow[i] + 0.34 * smooth(0.66, 0.86, e); s.tone = 0.84 + 0.34 * smooth(0, 1, e / deepest); s.dark = 0; s.wear = 0.42; s.colour = shades.deck;
      if (e < RIM) {
        // The dark lower edge around the raised deck.
        s.colour = shades.metal; s.tone *= 0.6;
        if (e > 0.62 || fraction(s.y * 1.15) < 0.09) s.dark = 0.35;
      } else {
        s.raised = family ? smooth(0.05, 0.3, s.room) : 0; s.chance = chances[plate[i]];
        s.seam = (plate[i + 1] !== plate[i] && s.side > 0.08 && edge[i + 1] > 0) || (plate[i + W] !== plate[i] && edge[i + W] > 0);
        if (family && s.room < 0.05) s.dark = 0.45;
        SURFACES[FAMILIES[family]](s, ship);
        if (family && s.room > 0.06 && s.room < 0.26) { s.tone *= 1.05; s.z += 0.05; }
      }
      for (let m = 0; m < near.length; m++) machineOn(s, near[m], pillow[i], shades);
      if (withBridge) bridgeOn(s, bridge, pillow[i], shades);
      const w = wearAt(s.side, s.y), c = i * 3;
      s.tone *= 1 - s.wear * wear[w];
      if (s.wear > 0.3 && scratch[w]) s.tone *= 0.84;
      const k = s.tone * (1 - s.dark);
      height[i] = s.z - s.dark * 0.07; colour[c] = s.colour[0] * k; colour[c + 1] = s.colour[1] * k; colour[c + 2] = s.colour[2] * k;
    }
  }

  const data = new Uint8ClampedArray(N * 4);
  for (const e of plan.exhausts) if (!e.way) nozzle(data, hull, e);
  for (let py = 1; py < H - 1; py++) for (let i = py * W + 1, end = i + W - 2; i < end; i++) {
    const a = Math.min(1, 0.5 + edge[i] * scale);
    if (a <= 0) continue;
    // Right at the edge the slope would be a cliff, so it counts less there.
    const steep = scale * (edge[i] < 0.105 ? 0.165 : 0.55), nx = (height[i - 1] - height[i + 1]) * steep, ny = (height[i - W] - height[i + W]) * steep, l = 1 / Math.sqrt(nx * nx + ny * ny + 1);
    const light = 0.18 + 1.16 * Math.max(0, (0.82 - 0.3 * nx - 0.48 * ny) * l), facing = Math.max(0, (0.94 - 0.16 * nx - 0.3 * ny) * l), f2 = facing * facing, f8 = f2 * f2 * f2 * f2, shine = f8 * f8 * f2 * 16;
    const shade = 0.35 + 0.65 * smooth(0, 0.45, edge[i]), o = i * 4, c = i * 3;
    for (let q = 0; q < 3; q++) { const v = (colour[c + q] * light + shine) * shade; data[o + q] = data[o + 3] ? v * a + data[o + q] * (1 - a) : v; }
    data[o + 3] = Math.max(255 * a, data[o + 3]);
  }
  return { W, H, scale, x: hull.x, y: hull.y, data };
}

/** A short metal bell that sticks out from under the hull. */
function nozzle(data: Uint8ClampedArray, g: Grid, e: Exhaust) {
  const half = Math.min(e.width, 2.6) * 0.38;
  for (let y = Math.floor((e.y - 0.9 - g.y) * g.scale); y < (e.y + 0.6 - g.y) * g.scale; y++) for (let x = Math.floor((e.x - half - g.x) * g.scale); x <= (e.x + half - g.x) * g.scale; x++) {
    if (x < 0 || y < 0 || x >= g.W || y >= g.H) continue;
    const v = y / g.scale + g.y - e.y, u = (x / g.scale + g.x - e.x) / (half * (0.93 + 0.12 * v));
    if (Math.abs(u) > 1) continue;
    const ring = (v > 0.05 && v < 0.13) || (v > 0.31 && v < 0.39) ? 0.5 : 1, t = u < -0.2 ? (u + 1) / 0.8 : 1 - (u + 0.2) / 1.2, o = (y * g.W + x) * 4;
    data[o] = (32 + 86 * t) * ring; data[o + 1] = (32 + 82 * t) * ring; data[o + 2] = (34 + 76 * t) * ring; data[o + 3] = 255;
  }
}
