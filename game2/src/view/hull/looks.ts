/**
 * What a ship looks like from outside: its type sets the metal, its modifiers change the hull a little more with every level.
 * Blue and red are never used as paint. They only say whose ship it is.
 */
import type { MetalId, TeamId } from '../../core/battle/types.ts';
import { countFields } from '../../core/ship/classes.ts';
import type { ShipDesign } from '../../core/ship/design.ts';
import { modOf, type ModId, type Mods } from '../../core/ship/modifiers.ts';
import type { RGB } from './surfaces.ts';

export type Kind = 'gunship' | 'tank' | 'fast' | 'all-round';
export type Look = { metal: RGB; /** Nose and stripes. */ trim: RGB; /** Gunships have a stripe along each side. */ striped: boolean; lamp: RGB; mods: { id: ModId; level: number }[] };
/** What a screen has to say about a ship to get its picture. Without anything: a ship of the player without modifiers. */
export type Coat = { mods?: Mods; metal?: MetalId; side?: TeamId };

export const KINDS: Record<Kind, { metal: RGB; trim: RGB }> = {
  gunship: { metal: [146, 118, 82], trim: [84, 62, 44] },
  tank: { metal: [92, 108, 74], trim: [52, 60, 44] },
  fast: { metal: [158, 156, 146], trim: [70, 70, 68] },
  'all-round': { metal: [104, 114, 128], trim: [58, 64, 74] },
};
/** Enemy factions bring their own metal. */
const FACTIONS: Record<Exclude<MetalId, 'plain'>, RGB> = { rust: [142, 84, 62], dusk: [112, 100, 124] };
/** Lamps, cockpit glass, engine glow and trails: yours, and the enemy's. */
export const LAMPS: Record<TeamId, RGB> = { 0: [70, 175, 255], 1: [255, 62, 44] };

/** The usual share of each kind of field. More than its share of one makes a ship that type. */
const USUAL = { weapon: 0.17, engine: 0.24, defence: 0.15 }, CLEAR = 1.12;
export function kindOf(d: ShipDesign): Kind {
  const f = countFields(d), all = f.weapon + f.engine + f.energy + f.defence || 1, w = f.weapon / all / USUAL.weapon, e = f.engine / all / USUAL.engine, a = f.defence / all / USUAL.defence, most = Math.max(w, e, a);
  return most < CLEAR ? 'all-round' : most === a ? 'tank' : most === e ? 'fast' : 'gunship';
}
/** The look a ship has earned. Modifiers without a level leave no trace. */
export function lookOf(d: ShipDesign, { mods = {}, metal = 'plain', side = 0 }: Coat = {}): Look {
  const kind = kindOf(d), mod = modOf(d, mods);
  return { ...KINDS[kind], ...(metal !== 'plain' && { metal: FACTIONS[metal] }), striped: kind === 'gunship', lamp: LAMPS[side], mods: mod ? [mod] : [] };
}
