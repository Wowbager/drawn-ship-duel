/** Step 5: what each family looks like. A surface needs its own shape, low contrast, and no colour that shouts. */
import type { Family } from './heat.ts';
import type { Bridge, Machine } from './machines.ts';
import { fraction, hash, smooth } from './raster.ts';

export type RGB = readonly [number, number, number];

export const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const BONE: RGB = [158, 154, 142], STEEL: RGB = [92, 92, 96], COPPER: RGB = [150, 112, 78], GLASS: RGB = [36, 46, 56], LENS: RGB = [104, 128, 142];
/** Every colour a hull uses, mixed from its metal. */
export function shadesFrom(metal: RGB) {
  const deck = mix(metal, BONE, 0.2);
  return {
    metal, deck, power: mix(deck, STEEL, 0.3), storage: mix(metal, BONE, 0.32), armour: mix(metal, STEEL, 0.12), pale: mix(metal, [186, 192, 194], 0.42), /** From clean to scorched. */ heat: Array.from({ length: 33 }, (_, i) => mix(metal, mix(metal, [92, 70, 58], 0.35), i / 32)),
    boosters: mix(deck, STEEL, 0.45), vent: mix(metal, STEEL, 0.5), socket: mix(mix(metal, [186, 192, 194], 0.42), STEEL, 0.4),
  };
}
export type Shades = ReturnType<typeof shadesFrom>;

/** One place on the hull. Surfaces read the first part and change the second. */
export type Spot = {
  /** Position on the paper, and distance from the middle line. */
  x: number; y: number; side: number;
  /** Distance to the zone's border, and how far it is raised there, 0 to 1. */
  room: number; raised: number;
  /** A random number for this plate, and whether a plate ends here. */
  chance: number; seam: boolean;
  /** Height, brightness, ink in a groove (0 to 1), how worn it is, and colour. */
  z: number; tone: number; dark: number; wear: number; colour: RGB;
};
export type Ship = { shades: Shades; top: number; h: number; big: boolean };

export const SURFACES: Record<Family, (s: Spot, ship: Ship) => void> = {
  /** Quiet plates, thin lines, a few slits. */
  plain(s) {
    s.tone *= 0.95 + 0.12 * s.chance; s.z += 0.05 * s.chance;
    if (s.seam) s.dark = 0.42;
    if (s.chance > 0.82 && s.room > 0.4 && fraction(s.side * 0.8) < 0.55 && fraction(s.y * 2.4) < 0.4) s.dark = 0.4;
  },
  /** Flat deck with vent slits. */
  power(s, { shades }) {
    s.colour = shades.power; s.tone *= 0.9 + 0.08 * s.chance; s.z += 0.1 * s.raised;
    if (s.seam) s.dark = 0.35;
    const across = fraction(s.side * 0.62);
    if (s.chance > 0.55 && s.room > 0.35 && fraction(s.y * 1.7) < 0.3 && across > 0.18 && across < 0.8) s.dark = 0.5;
  },
  /** Long tanks lying side by side, held by straps. */
  storage(s, { shades, top, big }) {
    const width = big ? 1.9 : 1.25, u = fraction(s.side / width), round = Math.sqrt(Math.max(0, 1 - (2 * u - 1) ** 2));
    s.colour = shades.storage; s.z += s.raised * (0.21 * width * round - 0.1); s.tone *= 1 - 0.3 * s.raised * (1 - round);
    if (fraction((s.y - top) / (width * 1.7)) < 0.13 && s.raised > 0.9) { s.z += 0.07; s.tone *= 0.8; }
  },
  /** Thick plates overlapping like scales, riveted. */
  armour(s, { shades, top, big }) {
    const u = fraction((s.y - top + 0.12 * s.side) / (big ? 2.6 : 1.7));
    s.colour = shades.armour; s.wear = 0.6; s.z += s.raised * 0.3 * (1 - u); s.tone *= 1.02 - 0.14 * u;
    if (u < 0.05) s.dark = 0.5;
    if (u > 0.1 && u < 0.2 && fraction(s.side * 1.5) < 0.2) { s.z += 0.06; s.tone *= 1.15; }
  },
  /** Smooth pale skin of six-sided tiles. */
  shield(s, { shades }) {
    const size = 0.62, v = (s.y / size) * 0.6667, row = Math.floor(v), u = s.side / size + (row & 1) * 0.5;
    const across = Math.abs(fraction(u) - 0.5), along = Math.abs(v - row - 0.5);
    s.colour = shades.pale; s.wear = 0.22; s.z += 0.12 * s.raised; s.tone *= 0.98 + 0.05 * hash(Math.floor(u), row, 3);
    if (Math.max(across, across * 0.5 + along * 0.75) > 0.44 && s.raised > 0.7) s.dark = 0.2;
  },
  /** Cooling ribs, scorched towards the back. */
  engines(s, { shades, top, h }) {
    const u = fraction(s.y * 1.05), t = smooth(top + h * 0.45, top + h, s.y);
    s.colour = shades.heat[Math.round(t * 32)]; s.tone *= 0.86; s.z += s.raised * (0.2 * smooth(0, 0.25, u) * smooth(1, 0.7, u) - 0.1);
    if (u < 0.13) s.dark = 0.45;
    if (Math.abs((s.side % 2.6) - 1.3) < 0.09) { s.z += 0.1; s.dark = 0.1; }
  },
  /** Small raised machine boxes. */
  boosters(s, { shades }) {
    const u = s.side * 1.3, v = s.y * 1.3, a = fraction(u), b = fraction(v);
    s.colour = shades.boosters; s.z += 0.12 * s.raised;
    if (s.room > 0.35 && hash(Math.floor(u), Math.floor(v), 4) > 0.45 && a > 0.15 && a < 0.85 && b > 0.15 && b < 0.85) { s.z += 0.12; s.tone *= 1.08; }
  },
};

const eightSided = (x: number, y: number) => Math.max(x, y, (x + y) * 0.73);

/** Draws a machine over a spot. `base` is the height of the hull there. */
export function machineOn(s: Spot, m: Machine, base: number, shades: Shades) {
  const dx = Math.abs(s.x - m.x) / m.r, dy = Math.abs(s.y - m.y) / m.r;
  if (m.family === 'power') {
    const o = eightSided(dx, dy);
    if (o > 1.12) return;
    // A cooling vent: outer groove, frame, inner groove, slats and a copper core.
    s.z = base + 0.45; s.colour = shades.vent; s.tone = 0.95; s.dark = 0;
    if (o > 1.04) s.dark = 0.5;
    else if (o > 0.8) s.z += 0.28 * smooth(1.04, 0.96, o);
    else if (o > 0.72) s.dark = 0.55;
    else if (o > 0.3) { s.z += 0.02; s.tone = 0.62; if (fraction((s.y / m.r) * 4.2) < 0.42) s.dark = 0.62; else s.z += 0.08; }
    else { s.z += 0.3 * smooth(0.3, 0.22, o); if (o < 0.13) { s.colour = COPPER; s.tone = 1.05; } }
    return;
  }
  const o = Math.hypot(dx, dy);
  if (o > 1) return;
  s.z = base + 0.4; s.dark = 0; s.colour = shades.socket;
  if (o > 0.8) { s.z += 0.16; s.tone = 0.95; }
  else if (o > 0.68) s.dark = 0.5;
  else { s.colour = m.family === 'shield' ? LENS : STEEL; s.tone = 0.8 + 0.35 * (1 - o); s.z += 0.42 * Math.sqrt(1 - (o / 0.7) ** 2); }
}

export function bridgeOn(s: Spot, b: Bridge, base: number, shades: Shades) {
  const dx = Math.abs(s.x - b.x) / b.wide, dy = (s.y - b.y) / b.long;
  if (b.kind === 'tower') {
    const wide = 1.9, o = Math.max(dx / wide, Math.abs(dy), (dx / wide + Math.abs(dy)) * 0.68);
    if (o >= 1.1) return;
    s.z = base + 0.4; s.dark = 0; s.colour = shades.deck; s.tone = 1.02;
    if (o > 1) { s.dark = 0.5; return; }
    s.z += 0.55 * smooth(1, 0.86, o);
    if (dy < -0.28 && dy > -0.62 && dx < wide * 0.74) { s.colour = GLASS; s.tone = 0.85 + 0.5 * smooth(0.5, 0, Math.abs(dy + 0.5)); if (fraction(dx * 2.2) < 0.12) s.dark = 0.4; }
    else if (dy > 0.05 && dy < 0.6 && dx < wide * 0.5 && fraction(dy * 5) < 0.35) s.dark = 0.4;
    return;
  }
  const o = Math.hypot(b.kind === 'canopy' ? dx / (1 + 0.28 * dy) : dx, dy);
  if (o >= 1.16 || dy < -1.2) return;
  s.dark = 0;
  if (o > 1) { s.colour = shades.deck; s.tone = 1.05; s.z = base + 0.45; return; }
  s.colour = GLASS; s.z = base + 0.4 + 0.4 * b.wide * Math.sqrt(1 - o * o); s.tone = 0.8 + 0.6 * smooth(0.8, 0.1, Math.hypot(dx - 0.1, dy + 0.4));
  if (b.kind === 'canopy' && (Math.abs(dy - 0.25) < 0.05 || Math.abs(dy + 0.35) < 0.05)) s.dark = 0.35;
}

/** Light from the front left on a slope: how bright the colour is, and the white shine on top. */
export function lightOn(nx: number, ny: number, gloss: number): { light: number; shine: number } {
  const l = 1 / Math.sqrt(nx * nx + ny * ny + 1), facing = Math.max(0, (0.94 - 0.16 * nx - 0.3 * ny) * l), f2 = facing * facing, f8 = f2 * f2 * f2 * f2;
  return { light: 0.18 + 1.16 * Math.max(0, (0.82 - 0.3 * nx - 0.48 * ny) * l), shine: f8 * f8 * f2 * 16 * gloss };
}
