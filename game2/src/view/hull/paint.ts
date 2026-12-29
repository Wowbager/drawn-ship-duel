/** Paints a planned hull into plain pixels: shape, surfaces, what the modifiers add, whose lamps it carries, then light from the front left. */
import type { Exhaust } from './exhausts.ts';
import type { Track } from './guides.ts';
import { FAMILIES } from './heat.ts';
import { bud, grow, notch } from './limbs.ts';
import type { Look } from './looks.ts';
import { MARKS, shine, WHOLE, type Wild } from './marks.ts';
import { paintMounts } from './mount-paint.ts';
import { piecesOf } from './mounts.ts';
import { dropCrumbs, gridFor, type Outline } from './outline.ts';
import { plateMap } from './plates.ts';
import { RIM, zonePixels, type HullPlan } from './plan.ts';
import { fraction, hash, metalWear, pixelAt, resample, smooth, wearAt, type Grid } from './raster.ts';
import type { OnTile } from './tiles.ts';
import { bridgeOn, lightOn, machineOn, mix, shadesFrom, SURFACES, type RGB, type Ship } from './surfaces.ts';

/** How strong its engines are, 0 to 3. */
export const powerOf = (look: Look) => look.mods.find((m) => m.id === 'engine')?.level ?? 0;
/** Skin instead of metal around the cockpit. */
const FLESH = { ...shadesFrom([136, 140, 112]), deck: [128, 132, 104] as RGB };

/** The lines or the map that a modifier follows, on the grid of the picture. */
function guideOf(plan: HullPlan, mod: Look['mods'][number] | undefined, g: Grid): { track?: Track; end?: Float32Array; map?: Float32Array; plates?: { order: Float32Array; bare: Float32Array } } {
  const { guides, hull } = plan, on = (m: Float32Array) => resample(m, hull, g), all = (t: Track): Track => ({ off: on(t.off), run: on(t.run), size: on(t.size), inner: on(t.inner) });
  switch (mod?.id) {
    case 'storage': return { track: all(guides.pipes()) };
    case 'thrift': { const c = guides.cables(); return { track: all(c), end: on(c.end) }; }
    case 'reload': return { map: on(guides.guns()) };
    case 'regen': return mod.level > 2 ? { track: all(guides.spine()) } : { map: on(guides.mixed()) };
    case 'light': case 'engine': return { plates: guides.unused() };
    default: return {};
  }
}

/** Lamps in the middle of each cooling plate at the edge, so that none is cut to a splinter. */
const onPlate = ({ tile, gap, dx, dy }: OnTile, { bounds: b }: HullPlan) => tile.outer && gap > 0.2 && tile.y < b.top + 0.6 * b.h && Math.abs(tile.x - b.mid) > 0.2 * b.w && Math.abs(dx * tile.along[0] + dy * tile.along[1]) < 0.3;

export type HullPixels = Grid & { data: Uint8ClampedArray<ArrayBuffer> };
export function paintHull(plan: HullPlan, look: Look, scale: number): HullPixels {
  const { bounds, deepest, bridge, machines } = plan, grid = gridFor(plan.frame, scale, plan.margin), hull: Outline = { ...grid, edge: resample(plan.hull.edge, plan.hull, grid) }, { W, H, edge } = hull, N = W * H;
  const strong = [...look.mods].sort((a, b) => b.level - a.level), whole = strong[0]?.level > 2 && WHOLE[strong[0].id] ? strong[0].id : null, grown = look.mods.find((m) => m.id === 'regen')?.level ?? 0, marks = strong.filter((m) => m.level > 0 && m.id !== whole), { lamp } = look;
  const alive = whole === 'regen', limb = new Float32Array(alive ? N : 0).fill(-1);
  /** A living hull is round all over, not a plate with soft edges. */
  const body = (e: number) => 0.62 * deepest * Math.sqrt(1 - (1 - Math.min(1, e / (deepest * 0.95))) ** 2);
  // Grown and cut hulls leave the drawn line a little.
  if (alive) grow(hull, plan, limb);
  else if (whole) notch(hull, plan.guides.tiles());
  else if (grown > 1) { bud(hull, bounds.mid); /* Pixels just outside the line are still painted a little. */ const faint = edge.map((e) => -e - 0.5 / scale); dropCrumbs(faint, W, H, scale); for (let i = 0; i < N; i++) if (faint[i] === 1) edge[i] = -1; }
  const power = powerOf(look), points = power ? plan.guides.pointed(power) : null, blades = points && [points.past, points.off, points.wide].map((m) => resample(m, plan.hull, grid));
  if (points) edge.set(resample(points.edge, plan.hull, grid));
  const { plate, zoneAt, room } = zonePixels(hull, plateMap(plan.plates, bounds, scale), plan.zone), shades = shadesFrom(look.metal);
  const ship: Ship = { shades, top: bounds.top, h: bounds.h, big: plan.cells > 250 }, chances = plan.plates.map((_, p) => hash(p + 1, 3, 7));
  const pillow = resample(plan.pillow, plan.hull, grid), height = new Float32Array(N), colour = new Float32Array(N * 3), glow = new Float32Array(N * 3), solid = new Float32Array(N).fill(1), gloss = new Float32Array(N).fill(1), { wear, scratch } = metalWear();
  const guide = guideOf(plan, strong[0], grid), tiles = strong[0]?.id === 'reload' && strong[0].level ? plan.guides.tiles() : null;
  const s: Wild = { x: 0, y: 0, side: 0, room: 0, raised: 0, chance: 0, seam: false, z: 0, tone: 1, dark: 0, wear: 0, colour: shades.deck, limb: -1, e: 0, t: 0, across: 0, deep: 0, off: 99, run: 0, size: 0, inner: 0, end: 99, rank: 0, glow: [0, 0, 0], solid: 1, gloss: 1, flat: 0, on: null, past: -9, ridge: 9, half: 0 };
  for (let py = 1; py < H - 1; py++) {
    s.y = py / scale + hull.y; s.t = (s.y - bounds.top) / bounds.h;
    const near = machines.filter((m) => Math.abs(m.y - s.y) < m.r * 1.12), withBridge = bridge && Math.abs(bridge.y - s.y) < bridge.long * 1.2;
    for (let px = 1, i = py * W + 1; px < W - 1; px++, i++) {
      const e = (s.e = edge[i]); if (e <= 0) continue;
      const family = e < RIM ? 0 : zoneAt[i];
      s.x = px / scale + hull.x; s.side = Math.abs(px - W / 2) / scale; s.across = s.side / (bounds.w / 2); s.room = room[i]; s.deep = e / deepest; s.glow[0] = s.glow[1] = s.glow[2] = 0; s.solid = 1; s.gloss = 1; s.limb = alive ? limb[i] : -1; s.chance = chances[plate[i]];
      if (guide.track) { s.off = guide.track.off[i]; s.run = guide.track.run[i]; s.size = guide.track.size[i]; s.inner = guide.track.inner[i]; }
      if (guide.end) s.end = guide.end[i];
      if (tiles) s.on = tiles.at(s.x, s.y);
      s.flat = pillow[i]; if (blades) { s.past = blades[0][i]; s.ridge = blades[1][i]; s.half = blades[2][i]; }
      s.rank = guide.plates ? guide.plates.order[plate[i]] : guide.map ? guide.map[i] : 0; if (guide.plates) s.size = guide.plates.bare[plate[i]];
      s.z = pillow[i] + 0.34 * smooth(0.66, 0.86, e); s.tone = 0.84 + 0.34 * smooth(0, 1, s.deep); s.dark = 0; s.wear = 0.42; s.colour = shades.deck;
      if (whole) { s.z = alive ? body(e) : pillow[i] * 1.5; WHOLE[whole]!(s, plan); }
      else if (e < RIM) { s.colour = shades.metal; s.tone *= 0.6; if (e > 0.62 || fraction(s.y * 1.15) < 0.09) s.dark = 0.35; }
      else {
        s.raised = family ? smooth(0.05, 0.3, s.room) : 0; const n = px < W / 2 ? i + 1 : i - 1; s.seam = (plate[n] !== plate[i] && s.side > 0.08 && edge[n] > 0) || (plate[i + W] !== plate[i] && edge[i + W] > 0);
        if (family && s.room < 0.05) s.dark = 0.45;
        SURFACES[FAMILIES[family]](s, ship);
        if (family && s.room > 0.06 && s.room < 0.26) { s.tone *= 1.05; s.z += 0.05; }
        if (s.t < 0.13 + s.across * 0.1 || (look.striped && Math.abs(s.across - 0.5) < 0.035)) { s.colour = look.trim; s.wear = 0.8; }
      }
      for (const m of marks) MARKS[m.id](s, m.level, plan);
      if (!whole) for (let m = 0; m < near.length; m++) { const d = s.dark, z = s.z; machineOn(s, near[m], pillow[i], shades); if (s.z !== z || s.dark !== d) { s.solid = 1; s.gloss = 1; s.wear = 0.42; s.glow[0] = s.glow[1] = s.glow[2] = 0; } }
      if (withBridge) { const z = s.z; bridgeOn(s, bridge, alive ? body(e) + 0.3 : pillow[i] * (whole ? 1.5 : 1), alive ? FLESH : shades); if (s.z !== z) { s.solid = 1; s.gloss = 2; s.glow[0] = s.glow[1] = s.glow[2] = 0; if (s.colour[0] < 40) shine(s, lamp, 0.2); } }
      // Whose ship it is: the same lamps in the same places on every hull.
      const off = Math.abs(s.t - 0.74 + s.across * 0.16) * bounds.h, along = s.across > 0.42 && s.across < 0.92 && e > 0.3, spot = Math.hypot(off, (fraction(s.side * 0.85) - 0.5) / 0.85), strip = along && (alive ? spot < 0.26 : off < 0.12 && fraction(s.side * 0.42) > 0.08), tip = !alive && grown < 2 && s.past < 0 && e > 0.3 && e < 0.52 && (whole && s.on ? onPlate(s.on, plan) : s.t < 0.6 && s.across > 0.4 && fraction(s.y * 0.55) < 0.3);
      if (alive && along && !strip && spot < 0.46) { s.dark = 0; s.colour = mix(s.colour, [40, 40, 44], 0.7 * smooth(0.46, 0.24, spot)); shine(s, lamp, 0.35 * smooth(0.46, 0.2, spot)); }
      if (!alive && along && off < 0.3) { s.colour = [26, 26, 30]; s.solid = 1; s.dark = 0; s.tone = 1; s.gloss = 0.4; s.glow[0] = s.glow[1] = s.glow[2] = 0; if (!strip) shine(s, lamp, 0.42 * (1 - off / 0.3)); }
      if (strip || tip) { s.colour = mix(lamp, [20, 20, 26], 0.45); s.solid = 1; s.dark = 0; s.wear = 0; s.glow[0] = s.glow[1] = s.glow[2] = 0; shine(s, lamp, 0.95); if (strip) shine(s, [255, 255, 255], 0.35 * (1 - Math.min(1, (alive ? spot * 0.6 : off) / 0.12))); }
      const w = wearAt(s.side, s.y), c = i * 3;
      s.tone *= 1 - s.wear * wear[w]; if (s.wear > 0.3 && scratch[w]) s.tone *= 0.84;
      const k = s.tone * (1 - s.dark);
      height[i] = s.z - s.dark * 0.07; solid[i] = s.solid; gloss[i] = s.gloss; for (let q = 0; q < 3; q++) { colour[c + q] = s.colour[q] * k; glow[c + q] = s.glow[q]; }
    }
  }
  const data = new Uint8ClampedArray(N * 4);
  paintMounts(data, hull, piecesOf(plan.mounts, look.metal, plan.by, strong.find((m) => m.level > 0)), bounds.mid, plan.by, lamp, power);
  for (const e of plan.exhausts) if (!e.way && !e.mounted) nozzle(data, hull, e, alive ? [62, 62, 48] : [40, 42, 48], power, alive);
  for (let py = 1; py < H - 1; py++) for (let i = py * W + 1, end = i + W - 2; i < end; i++) {
    const a = Math.min(1, 0.5 + edge[i] * scale) * solid[i]; if (a <= 0) continue;
    // Right at the edge the slope would be a cliff, so it counts less there.
    const steep = scale * (edge[i] < 0.105 ? 0.165 : 0.55), nx = (height[i - 1] - height[i + 1]) * steep, ny = (height[i - W] - height[i + W]) * steep, { light, shine: sh } = lightOn(nx, ny, gloss[i]), shade = 0.35 + 0.65 * smooth(0, 0.45, edge[i]), o = i * 4, c = i * 3;
    for (let q = 0; q < 3; q++) { const v = (colour[c + q] * light + sh) * shade + glow[c + q]; data[o + q] = data[o + 3] ? v * a + data[o + q] * (1 - a) : v; }
    data[o + 3] = Math.max(255 * a, data[o + 3]);
  }
  return { W, H, scale, x: hull.x, y: hull.y, data };
}

/** A thin lip under the hull; stronger engines get a larger one that is hot inside. */
function nozzle(data: Uint8ClampedArray, g: Outline, e: Exhaust, c: RGB, power = 0, round = false) {
  let half = Math.min(e.width * (0.3 + 0.045 * power), 1.1 + 0.15 * power);
  // Where the hull gets narrow or slants away, the nozzle does too, or it would float beside the ship.
  const under = (x: number) => g.edge[pixelAt(g, x, e.y - 0.45)] > 0;
  while (half > 0.3 && !(under(e.x - half) && under(e.x + half))) half -= 0.05;
  if (half <= 0.3 && !under(e.x)) return;
  const deep = 0.2 + 0.1 * power;
  for (let y = Math.floor((e.y - 1.6 - g.y) * g.scale); y < (e.y + deep - g.y) * g.scale; y++) for (let x = Math.floor((e.x - half - g.x) * g.scale); x <= (e.x + half - g.x) * g.scale; x++) {
    if (x < 0 || y < 0 || x >= g.W || y >= g.H) continue;
    const u = Math.abs((x / g.scale + g.x - e.x) / half), o = (y * g.W + x) * 4; if (u > 1) continue;
    // On a living hull it has no corners.
    if (round && y / g.scale + g.y > e.y + deep - 0.55 * (1 - Math.sqrt(1 - u * u))) continue;
    const t = 1 - 0.6 * u, hot = power > 1 && y / g.scale + g.y > e.y + deep - 0.13 ? 0.35 * power * (1 - u * u) : 0; data[o] = c[0] * t + 14 + 200 * hot; data[o + 1] = c[1] * t + 14 + 120 * hot; data[o + 2] = c[2] * t + 16 + 40 * hot; data[o + 3] = 255;
  }
}
