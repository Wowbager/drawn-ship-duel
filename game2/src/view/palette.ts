/** Every colour of the battle, from the visual design guide. Hull metals and lamps are in hull/looks.ts. */
import type { TeamId } from '../core/battle/types.ts';
import type { Material } from '../core/ship/weapons.ts';

/** `glow` is the light it throws on plates, `hot` its bright centre, `sparks` what flies off a hit. */
export type MaterialLook = { glow: number; hot: number; sparks: number };
export const MATERIALS: Record<Material, MaterialLook> = {
  fire: { glow: 0xff7a2a, hot: 0xffd9a8, sparks: 0xffc890 },
  electricity: { glow: 0xa9cdf0, hot: 0xf6faff, sparks: 0xffc890 },
  acid: { glow: 0x9be35a, hot: 0xe2f7c8, sparks: 0x9be35a },
  // Energy torpedoes. Not orange, so that nobody takes one for a flare or a flame.
  plasma: { glow: 0xa45cff, hot: 0xeedcff, sparks: 0xcfa8ff },
  // A field has no colour of its own: it shows its owner's.
  field: { glow: 0xffffff, hot: 0xffffff, sparks: 0xffffff },
};
/** Arcs are a little bluer than the light they give. */
export const ARC = { soft: 0x8cc4ff, core: 0xdcecff };
export const SMOKE = { dull: 0x8a8782, acid: 0x8b9560, dark: 0x463e3a };

/** What shows the owner: a rim or a band, never the whole shot. */
export type SideLook = { field: number; band: number; cloud: number; shield: number; ink: string; /** Engines and their trails. */ glow: number };
export const SIDES: Record<TeamId, SideLook> = {
  0: { field: 0x7fb2e8, band: 0x6f9bd6, cloud: 0x5aa0ff, shield: 0x7cc8ff, ink: '#1f3fa8', glow: 0x46afff },
  1: { field: 0xe8745c, band: 0xcf6a4c, cloud: 0xff5a4c, shield: 0xf08a70, ink: '#b3202c', glow: 0xff3e2c },
};
export const css = (c: number) => `#${c.toString(16).padStart(6, '0')}`;
/** A colour as three numbers from 0 to 1, for shaders. */
export const rgb = (c: number): [number, number, number] => [(c >> 16) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255];
