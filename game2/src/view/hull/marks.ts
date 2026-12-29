/** What modifiers do to a hull. Every level carries on with what the one before started. */
import type { ModId } from '../../core/ship/modifiers.ts';
import { RIM, type HullPlan } from './plan.ts';
import type { OnTile } from './tiles.ts';
import { fraction, hash, pixelAt, smooth } from './raster.ts';
import { mix, type RGB, type Spot } from './surfaces.ts';

const YELLOW: RGB = [244, 196, 48], VIOLET: RGB = [186, 112, 255];
/** Soft noise from 0 to 1. */
const noise = (x: number, y: number, k: number) => { const i = Math.floor(x), j = Math.floor(y), u = smooth(0, 1, x - i), v = smooth(0, 1, y - j); return (hash(i, j, k) * (1 - u) + hash(i + 1, j, k) * u) * (1 - v) + (hash(i, j + 1, k) * (1 - u) + hash(i + 1, j + 1, k) * u) * v; };
/** The nearest cell of a random pattern: its number, how near its border is, and where its middle lies. */
export function cell(x: number, y: number, k: number) {
  const i = Math.floor(x), j = Math.floor(y); let a = 9, b = 9, id = 0, cx = 0, cy = 0;
  for (let q = -1; q < 2; q++) for (let p = -1; p < 2; p++) { const u = i + p + 0.15 + 0.7 * hash(i + p, j + q, k), v = j + q + 0.15 + 0.7 * hash(i + p, j + q, k + 1), d = Math.hypot(u - x, v - y); if (d < a) { b = a; a = d; id = hash(i + p, j + q, k + 2); cx = u - x; cy = v - y; } else if (d < b) b = d; }
  return { id, rim: b - a, near: a, cx, cy };
}
export type Wild = Spot & {
  /** How far out along a limb, or -1. */ limb: number; e: number; t: number; across: number; deep: number;
  /** From the ship's guides (guides.ts): distance to the line this modifier follows, how far along it, its size there (or how bare a plate is), how far from its ends, and the distance to a cable's end. */
  off: number; run: number; size: number; inner: number; end: number;
  /** Where this place stands on the map the modifier reads, 0 to 1. */ rank: number;
  /** Light of its own, and how much of the hull is there at all. */
  glow: [number, number, number]; solid: number; gloss: number;
  /** Height of the bare hull, without anything on it. */ flat: number;
  /** The cooling plate of quick loaders. */ on: OnTile | null;
  /** On the blades of strong engines: how far past the collar, less than 0 on the hull, how far from the spine, and half the width there. */ past: number; ridge: number; half: number;
};
export const shine = (s: Pick<Wild, 'glow'>, c: RGB, k: number) => { s.glow[0] += c[0] * k; s.glow[1] += c[1] * k; s.glow[2] += c[2] * k; };

/** Rough lumps in three sizes, from 0 to 1. */
export const lumps = (x: number, y: number, k: number) => 0.55 * noise(x, y, k) + 0.3 * noise(x * 2.3 + 5, y * 2.3, k + 1) + 0.15 * noise(x * 5.1, y * 5.1 + 9, k + 2);
/** Where a crystal's middle lies on the ship, so that whole crystals appear and never half ones. */
const shardAt = (s: Wild, plan: HullPlan, c: { cx: number; cy: number }, sx: number, xy: number, sy: number, yx = 0) => { const det = sx * sy - xy * yx, dx = (c.cx * sy - c.cy * xy) / det, dy = (c.cy * sx - c.cx * yx) / det, side = s.side + dx; return { side, x: plan.bounds.mid + (s.x < plan.bounds.mid ? -side : side), y: s.y + dy }; };

/** How hot the gaps are on their way from the guns to the far end of the ship. */
const HEAT: readonly RGB[] = [[196, 104, 66], [255, 158, 92], [255, 247, 236]];
const heatAt = (heat: number): RGB => (heat < 0.5 ? mix(HEAT[0], HEAT[1], heat * 2) : mix(HEAT[1], HEAT[2], heat * 2 - 1));
/** Black cooling plates. The heat of the guns runs off through the gaps between them and gets weaker on the way; plates at the edge have fins that give it away. */
function cooled(s: Wild, { tile, gap, dx, dy }: OnTile, fins: boolean) {
  const heat = 1 - s.rank, tilt = hash(Math.round(tile.id * 999), 2, 3) - 0.5, side = tile.along[1] === 0 && Math.abs(dx - s.side) < 1e-6 ? 0 : tile.id - 0.5;
  s.colour = mix([30, 29, 34], [62, 58, 66], tile.id); s.tone = 1.02; s.wear = 0.03; s.gloss = 3.6; s.dark = 0;
  s.z = s.flat * 1.4 + 0.24 * smooth(0.03, 0.26, gap) + (dx * side + dy * tilt) * 0.55;
  if (fins && tile.outer && gap > 0.3 && s.e > 0.3) {
    // Across the edge, so that they stand out from it like those of a cooler.
    const u = Math.abs(fraction((dx * tile.along[0] + dy * tile.along[1]) / 0.46) - 0.5) * 2, deep = smooth(0.3, 0.42, gap) * smooth(0.3, 0.45, s.e);
    if (u < 0.42) { s.dark = 0.62 * deep; s.z -= 0.16 * deep; if (heat > 0.25) shine(s, heatAt(heat * 0.6), 0.2 * heat * deep); } else s.z += 0.08 * deep;
  }
  const hot = smooth(0.13, 0.03, gap) * smooth(0.12, 0.5, s.e);
  if (hot > 0) { s.dark = 0.5 * hot; shine(s, heatAt(heat), hot * (0.34 + 0.62 * heat)); }
  // A faint glow beside the hottest ones.
  else if (heat > 0.5) shine(s, HEAT[1], 0.12 * (heat - 0.5) * 2 * smooth(0.42, 0.13, gap) * smooth(0.2, 0.6, s.e));
}
/** Charged crystal: cut faces, dark at the foot and light along the cuts. */
function crystal(s: Wild, c: ReturnType<typeof cell>, charge: number) {
  const k = hash(Math.round(c.id * 999), 5, 7), face = Math.atan2(c.cy, c.cx) / 6.283 + c.id, facet = fraction(face * 5) < 0.5 ? 1 : 0;
  s.colour = mix([54, 36, 84], [134, 104, 176], 0.55 * c.id + 0.35 * facet); s.tone = 0.55 + 0.4 * k; s.wear = 0; s.gloss = 2.4; s.dark = 0.3 * smooth(0.16, 0.05, c.rim);
  s.z += 0.2 + 0.5 * smooth(0, 0.5, c.rim) + (c.cx * (c.id - 0.5) + c.cy * (k - 0.5)) * 1.7;
  if (c.rim < 0.045) shine(s, [196, 146, 250], (0.12 + 0.4 * charge) * (1 - c.rim / 0.045));
}
const OLIVE: RGB = [70, 78, 47], MOSS: RGB = [114, 114, 73], BONE: RGB = [208, 188, 152];
/** Knobs and spikes with pale tips on olive skin, as on a ship that something has grown over. */
function growth(s: Wild, thick: number) {
  const c = cell(s.side * 1.15, s.y * 1.15, 131), size = 0.26 + 0.3 * c.id, knob = Math.max(0, 1 - c.near / size), q = lumps(s.side * 0.9, s.y * 0.9, 141);
  s.colour = mix(mix(OLIVE, MOSS, q), BONE, smooth(0.12, 0.6, knob)); s.tone = 0.86 + 0.2 * q; s.wear = 0.15; s.gloss = 0.5; s.dark = 0.25 * smooth(0.1, 0, c.rim);
  s.z += thick * (0.16 + 0.3 * q) + (0.5 + 0.5 * c.id) * knob * thick;
}

/** At level 3, the two styles that replace the whole surface. */
export const WHOLE: Partial<Record<ModId, (s: Wild, plan: HullPlan) => void>> = {
  /** Quick loaders: nothing but cooling plates, with fins all around. */
  reload(s) { if (s.on) cooled(s, s.on, true); },
  /** Living hull: what grew in patches is one body now, with a backbone through its longest way, ribs and limbs. After the original's Embryo and the Jurgans. */
  regen(s) {
    const q = lumps(s.side * 0.55 + 4, s.y * 0.55, 21), fine = lumps(s.side * 2, s.y * 2, 27), knobs = cell(s.side * 1.15, s.y * 1.15, 131), knob = Math.max(0, 1 - knobs.near / (0.2 + 0.24 * knobs.id)) * (knobs.id > 0.35 ? 1 : 0);
    s.wear = 0.06; s.gloss = 0.7; s.dark = 0; s.z += 0.65 * q + 0.22 * fine; s.colour = mix(mix(OLIVE, MOSS, 0.2 + 0.8 * q), [150, 144, 104], 0.45 * smooth(0.45, 0.8, fine)); s.tone = 0.8 + 0.3 * smooth(0, 0.8, s.deep);
    if (s.limb >= 0) {
      // Horny rings, paler towards the tip.
      const ring = fraction(s.limb * 7 + 0.12 * fine), to = smooth(0.1, 0.34, s.limb);
      s.colour = mix(s.colour, mix([96, 98, 60], BONE, smooth(0.35, 0.95, s.limb)), to); s.z += 0.2 * Math.sin(ring * 3.14) * to; s.dark = 0.45 * to * smooth(0.14, 0, ring); s.tone = 0.95; return;
    }
    // Knobs stay where they were, but the backbone and its ribs push them aside.
    const wide = Math.min(0.95, 0.26 * s.size + 0.12), back = s.off / wide, link = fraction(s.run / 1.15), rib = fraction((s.run - 0.42 * s.off) / 1.15), fade = smooth(1, 0.55, s.off / Math.max(1.2, s.size * 0.92));
    if (back < 1 && s.inner > 0.03) {
      const round = Math.sqrt(1 - back * back), arch = Math.sin(Math.min(1, link / 0.86) * 3.14);
      s.colour = mix([126, 118, 82], BONE, 0.25 + 0.6 * round * arch); s.z += 0.75 * round * (0.45 + 0.55 * arch); s.tone = 0.95; s.gloss = 0.9; s.dark = link > 0.86 ? 0.5 : 0.35 * smooth(0.8, 1, back); return;
    }
    if (s.size > 1.3 && fade > 0 && s.inner > 0.03) { const r = Math.abs(rib - 0.5) / 0.2, high = Math.sqrt(Math.max(0, 1 - r * r)) * fade; s.z += 0.4 * high; s.colour = mix(s.colour, [178, 164, 122], 0.7 * high); if (r > 1 && r < 1.5) s.dark = 0.28 * fade; if (r < 1) return; }
    if (knob > 0) { s.colour = mix(s.colour, BONE, smooth(0.1, 0.55, knob)); s.z += 0.7 * knob; }
  },
};

/** Neighbouring engines share their stripes. */
const banks = new WeakMap<HullPlan, { x0: number; x1: number; y: number }[]>();
function banksOf(plan: HullPlan) {
  const known = banks.get(plan); if (known) return known;
  const out: { x0: number; x1: number; y: number }[] = [];
  for (const e of [...plan.exhausts].filter((e) => !e.way && !e.mounted).sort((a, b) => a.x - b.x)) {
    const x0 = e.x - e.width / 2, x1 = e.x + e.width / 2, last = out[out.length - 1];
    if (last && x0 - last.x1 < 0.9 && Math.abs(last.y - e.y) < 1.6) { last.x1 = Math.max(last.x1, x1); last.y = Math.max(last.y, e.y); } else out.push({ x0, x1, y: e.y });
  }
  banks.set(plan, out); return out;
}
/** A blade that is bolted to the hull: two flat faces with a spine between them, made of plates, in a collar. */
function blade(s: Wild, level: number) {
  const { past, ridge, half } = s, rim = half - ridge;
  s.solid = 1; s.dark = 0; s.gloss = 1.3; s.wear = 0.4; s.tone = 0.95; s.z = 0.5 + 0.5 * Math.max(0, rim); s.colour = level > 2 ? [196, 192, 176] : [146, 146, 142];
  if (past < 0.1) { s.dark = 0.7; return; }
  const collar = 0.2 + 0.1 * level;
  if (past < 0.1 + collar) { s.z = 0.75; s.wear = 0.6; if (level > 1) s.colour = fraction((ridge + past) * 1.5) < 0.5 ? YELLOW : [34, 32, 28]; else s.colour = [104, 104, 104]; return; }
  if (past < 0.17 + collar) { s.dark = 0.55; return; }
  // The spine is a beam of its own.
  if (ridge < 0.09 && half > 0.24) { s.z += 0.14; s.colour = [92, 92, 94]; return; }
  if (ridge < 0.14 && half > 0.3) { s.dark = 0.45; return; }
  if (fraction((past - collar) / 0.8) > 0.92 && half > 0.2) { s.dark = 0.45; return; }
  // From the second level on the outer plates are painted.
  if (level > 1 && rim < 0.24 && half > 0.34) { s.colour = YELLOW; if (rim > 0.19) s.dark = 0.45; }
}
const COPPERY: RGB = [206, 132, 78];

/** What each level adds to the plain hull. Later levels carry on with what the first ones started. */
export const MARKS: Record<ModId, (s: Wild, level: number, plan: HullPlan) => void> = {
  /** Yellow stripes on both sides of the engines, then along the edge of the whole ship; at level 3 pale racing plates on the wings, hazard bands and large hot engine blocks. */
  engine(s, level, plan) {
    if (s.past > 0 && s.ridge < s.half + 0.12) { blade(s, level); return; }
    const paint = (on: boolean, wear = 0.75) => { s.colour = on ? YELLOW : [34, 32, 28]; s.tone = 1; s.dark *= 0.3; s.wear = wear; }, slant = () => fraction((s.y + s.side) * 0.95) < 0.55;
    // Wings with nothing on them are pale all over, the rest of the ship has a pale band along its edge.
    if (level > 2 && s.e > RIM && s.t > 0.14 && s.t < 0.92 && (s.size > 0.62 || s.e < RIM + Math.min(1, plan.deepest * 0.22))) { s.colour = [204, 199, 180]; s.tone = 0.94 + 0.08 * s.chance; s.wear = 0.62; }
    if (level > 2 && s.e > 0.72) for (const e of plan.exhausts) if (!e.way && !e.mounted) {
      const r = Math.min(0.47 * e.width, 1.25), dx = Math.abs(s.x - e.x) / r, up = e.y - s.y, long = Math.min(4, 1.6 + 1.1 * e.width);
      if (dx >= 1 || up >= long) continue;
      const rib = fraction(up * 1.25), round = Math.sqrt(1 - dx * dx); s.solid = 1; s.colour = [92, 90, 90]; s.tone = 0.78 + 0.25 * round; s.wear = 0.4; s.gloss = 1.5; s.dark = 0; s.z += 0.55 * round + (rib < 0.3 ? -0.16 : 0);
      if (up > long - 0.28) { s.dark = 0.5; return; }
      if (rib < 0.3) { s.dark = 0.3; shine(s, mix([255, 196, 90], [226, 70, 20], smooth(0, long * 0.8, up)), 0.85 * round * smooth(long, 0.2, up)); }
      return;
    }
    if (s.e > 0.12) {
      for (const b of banksOf(plan)) {
        const up = b.y - s.y, long = level > 1 ? 4.6 : 2.4, wide = 0.95 - (level > 1 ? 0.1 : 0.16) * up, out = Math.max(b.x0 - s.x, s.x - b.x1);
        if (up > -0.6 && up < long && out > -0.12 && out < wide) { paint(slant()); return; }
      }
      // Those that turn the ship get a frame above and below.
      for (const e of plan.exhausts) if (e.way && !e.mounted) { const dx = (e.x - s.x) * e.way, dy = Math.abs(s.y - e.y) - e.width / 2; if (dx > -0.3 && dx < (level > 1 ? 2.2 : 1.4) && dy > 0 && dy < 0.42) { paint(slant()); return; } }
    }
    const off = (s.t - 0.74 + s.across * 0.16) * plan.bounds.h;
    if (level > 2 && s.e > 0.3 && s.across > 0.3 && off < -0.42 && off > -1.02) { paint(fraction((s.side + s.y * 0.9) * 0.72) < 0.5); return; }
    if (level > 1 && s.e > 0.3 && s.e < 0.78) paint(true, 0.9);
  },
  /** Plates with nothing under them come off first and show the truss; at level 3 almost every plate is gone and the works beneath can be seen. */
  light(s, level) {
    if (s.e < (level > 2 ? 0.7 : 1) || s.t < 0.08) return;
    s.colour = mix(s.colour, [150, 146, 136], level * 0.27);
    if (s.rank > [0, 0.34, 0.62, 0.88][level]) return;
    // A frame of each plate stays, so an opening never ends in the middle of nowhere.
    if (level < 3 && s.seam) { s.colour = [168, 160, 140]; s.dark = 0.15; return; }
    const u = fraction(s.side / 1.6 + 0.5), v = fraction(s.y / 1.6), cross = Math.min(Math.abs(u - v), Math.abs(u + v - 1)), frame = Math.min(u, v, 1 - u, 1 - v), bar = Math.min(cross, frame);
    if (level < 3) { if (bar > (level > 1 ? 0.09 : 0.12)) { s.colour = [20, 20, 22]; s.dark = 0.75; s.z -= 0.6; s.gloss = 0.1; } else { s.colour = [168, 160, 140]; s.z += 0.1; s.dark = 0; } return; }
    s.dark = 0; s.wear = 0.4;
    if (Math.max(Math.abs(u - 0.5), Math.abs(v - 0.5)) > 0.39 && Math.min(u, 1 - u) < 0.12 && Math.min(v, 1 - v) < 0.12) { s.colour = [186, 176, 150]; s.z += 0.32; s.tone = 1.05; return; } // the joints
    if (frame < 0.075) { s.colour = [172, 163, 140]; s.z += 0.2 * Math.sqrt(1 - (frame / 0.076) ** 2); return; }
    if (cross < 0.05) { s.colour = [150, 143, 124]; s.z += 0.12; return; }
    // A second, finer truss and pipes lie deeper; where nothing stands on the hull one can see through.
    const i = Math.floor(s.side / 1.6 + 0.5), j = Math.floor(s.y / 1.6), kind = hash(i, j, 111), a = fraction(s.side / 0.8 + 0.5), b = fraction(s.y / 0.8 + 0.5), thin = Math.min(Math.abs(a - b), Math.abs(a + b - 1)), bare = s.rank < 0.42;
    s.z -= 0.45; s.gloss = 0.4;
    if (!bare && kind < 0.5) { const p = Math.abs(fraction(s.side * 1.9) - 0.5) * 2; if (p < 0.62) { s.colour = kind < 0.24 ? [128, 88, 58] : [84, 88, 92]; s.tone = 0.8; s.z += 0.22 * Math.sqrt(1 - (p / 0.63) ** 2); if (fraction(s.y * 0.9 + kind * 5) < 0.16) s.tone = 1.15; return; } }
    else if (!bare && kind < 0.8) { const o = Math.hypot(u - 0.5, v - 0.5); if (o < 0.3) { s.colour = [98, 98, 94]; s.tone = 0.85; s.z += 0.3 * Math.sqrt(1 - (o / 0.31) ** 2); if (o > 0.2 && o < 0.235) s.dark = 0.5; return; } }
    if (thin < 0.09) { s.colour = [92, 88, 78]; s.tone = 0.72; return; }
    s.colour = [16, 16, 18]; s.dark = 0.6; if (bare) s.solid = 0;
  },
  /** Growth breaks out where the fields are most mixed up and at the edges, then covers most of the ship with some metal still showing. */
  regen(s, level) {
    const q = lumps(s.side * 0.42 + 2, s.y * 0.42, 151), cover = ((level > 1 ? 0.74 : 0.34) - s.rank) * 1.5 + (q - 0.5) * 1.1;
    if (cover > 0.12) growth(s, smooth(0.12, 0.34, cover) * (level > 1 ? 1 : 0.8)); else if (cover > 0.03) { s.dark = Math.max(s.dark, 0.35); s.colour = mix(s.colour, [84, 88, 58], 0.5); }
  },
  /** The first cooling plates around the guns, then most of the way to the engines, now with fins. */
  reload(s, level) {
    if (!s.on || s.on.tile.rank > (level > 1 ? 0.62 : 0.3)) return;
    if (s.e > 0.12) cooled(s, s.on, level > 1);
  },
  /** Violet tubes from the reactors to the tanks in the arms; crystal grows out of them, and at level 3 fills all but the outer plates. */
  storage(s, level, plan) {
    const wide = level > 1 ? 0.5 : 0.3, apart = Math.max(0, Math.min(level > 1 ? 1.25 : 1, (s.size - 1.75) * 0.8)), one = apart < wide * 1.15, d = Math.abs(s.off - (one ? 0 : apart)) / (one ? wide * 1.15 : wide), ends = 1 - [0, 0.5, 0.82, 0.97][level], there = s.inner > ends && s.e > 0.4;
    if (level > 1 && s.e > RIM * (level > 2 ? 0.9 : 1.1)) {
      const c = cell(s.side * 0.62 - 0.1 * s.y, s.y * 0.42 + s.side * 0.16, 61), at = shardAt(s, plan, c, 0.62, -0.1, 0.42, 0.16), track = plan.guides.pipes(), i = pixelAt(plan.hull, at.x, at.y);
      if (track.inner[i] > (level > 2 ? 0 : ends + 0.05) && (level > 2 ? track.off[i] < Math.max(1.6, plan.deepest * 1.15) && c.id > 0.08 : track.off[i] < apart + 1.15 && c.id > 0.24)) crystal(s, c, smooth(2.6, 0.4, s.off - apart));
    }
    if (!there || d > 1.35) return;
    s.solid = 1;
    if (d > 1 || s.inner < ends + 0.03) { s.colour = [58, 54, 62]; s.dark = 0.25; s.z += 0.15; s.gloss = 1; return; }
    const u = fraction(s.run * (level > 1 ? 0.42 : 0.8)); s.z += 0.32 * Math.sqrt(1 - d * d); s.gloss = 2.5; s.wear = 0; s.dark = 0;
    if (u < 0.16) { s.colour = [58, 54, 62]; s.z += 0.05; return; } s.colour = [96, 62, 138]; s.tone = 0.9; shine(s, VIOLET, (level > 1 ? 0.68 : 0.6) * (1 - 0.65 * d * d));
  },
  /** Copper cables from every gun and engine to the middle, then inlay on every plate, then copper plates and thick coils that glow with what they lead. */
  thrift(s, level) {
    const put = () => { s.colour = COPPERY; s.tone = 1.05; s.dark = 0; s.wear = 0.35; s.gloss = 1.8; s.z += 0.08; };
    if (level > 2) { if (s.e < RIM) { s.colour = [138, 88, 54]; s.tone = 0.8; } else if (s.chance > 0.44) { s.colour = mix([168, 106, 62], [196, 136, 78], s.chance); s.gloss = 1.7; s.wear = 0.5; } }
    if (s.e < 0.5) return;
    // A clamp where a cable ends, on a gun or an engine.
    const big = level > 1 ? 0.62 : 0.5;
    if (s.end < big) { put(); const r = s.end / big; s.solid = 1; if (r > 0.62) { s.z += 0.2 * Math.sin((r - 0.62) * 8.2); return; } if (r > 0.46) { s.dark = 0.55; return; } s.z += 0.25 * Math.sqrt(1 - r * r); if (level > 1) shine(s, [255, 150, 70], (level > 2 ? 0.55 : 0.25) * (1 - r)); return; }
    if (level > 2) {
      const r = Math.min(0.34 + 0.13 * Math.sqrt(s.size), 0.75);
      if (s.off < r) { const turn = fraction(s.run * 1.6), round = Math.sqrt(1 - (s.off / r) ** 2); put(); s.z += 0.42 * round + 0.1 * Math.sin(turn * 6.28); s.tone = 0.8 + 0.3 * round; if (turn < 0.16) { s.dark = 0.45; shine(s, [255, 140, 56], 0.55 * round); } return; }
      if (s.off < r + 0.12) { s.dark = 0.5; return; }
    } else {
      // A pair of lines, held together now and then. Those that lead to more have a third one between them.
      if (Math.abs(s.off - 0.2) < 0.075 || (s.size > 1.5 && s.off < 0.06) || (s.off < 0.36 && fraction(s.run / 2.1) < 0.11)) { put(); return; }
      if (s.off < 0.36) { s.dark = Math.max(s.dark, 0.3); return; }
    }
    if (level > 1) {
      const g = 1.3, i = Math.floor(s.side / g), j = Math.floor(s.y / g), u = Math.abs(fraction(s.side / g) - 0.5), v = Math.abs(fraction(s.y / g) - 0.5), h = hash(i, j, 91), node = Math.hypot(u, v) < 0.13;
      if ((h > 0.35 && v < 0.05) || (h < 0.7 && u < 0.05) || node) { put(); if (level > 2) { if (node) { s.z += 0.12; shine(s, [255, 158, 74], 0.22); } else if (Math.min(u, v) < 0.022) shine(s, [255, 146, 60], 0.6); else s.colour = [120, 74, 46]; } else if (h > 0.8) shine(s, [255, 150, 70], 0.3); } else if (s.e < 0.75) s.colour = [150, 98, 62];
    }
  },
};
