/**
 * How each weapon looks. Most of it follows from its material and its numbers, so a new weapon already looks right without an entry here.
 * To give one its own shape, add a line to SPECIAL.
 */
import { partInfo, type PartId } from '../../core/ship/parts.ts';
import type { Material, WeaponSpec } from '../../core/ship/weapons.ts';
import { MATERIALS, type MaterialLook } from '../palette.ts';

export type WeaponLook = Omit<MaterialLook, 'sparks'> & {
  material: Material;
  /** Width of a shot or beam, and length of a shot's tail or of a rocket, in world units. */
  width: number; length: number;
  /** Size of the flash where it leaves the hull, and how strongly it lights the plates there. */
  flash: number; light: number;
  /** How many sparks a hit throws, and the share of hits that do. */
  sparks: number; sparkle: number; sparkColour: number;
};
const SPECIAL: Partial<Record<PartId, Partial<WeaponLook>>> = {
  // Many fire at once, so each one is quieter.
  lightning: { light: 0.8 },
};

function derive(spec: WeaponSpec): Pick<WeaponLook, 'width' | 'length' | 'flash' | 'light' | 'sparks' | 'sparkle'> {
  switch (spec.kind) {
    case 'shell': {
      if (spec.cloud) return { width: spec.cloud.radius * 0.2, length: 0, flash: 0.7, light: 1, sparks: 0, sparkle: 0 };
      // Stronger shots are larger, and ones that don't reach far are smaller.
      const size = Math.min(1.35, Math.max(0.6, (spec.damage / 4) ** 0.35 * (spec.range < 10 ? 0.8 : 1)));
      return { width: 0.15 * size, length: (spec.pellets > 1 ? 0.8 : 1.5) * size, flash: 0.42 * size, light: 0.95, sparks: spec.pellets > 1 ? 5 : 7, sparkle: spec.pellets > 1 ? 0.4 : 1 };
    }
    case 'rocket': return { width: 0, length: spec.volley ? 0.32 : spec.blast > 4 ? 0.75 : 0.5, flash: 0.4, light: 0.8, sparks: Math.round(6 + 3.5 * spec.blast), sparkle: 1 };
    case 'beam': return { width: spec.jagged ? 0.075 : spec.steady ? 0.065 : 0.04, length: 0, flash: 0.38, light: 0.95, sparks: spec.jagged ? 0 : 4, sparkle: 0.7 };
    case 'field': return { width: 0, length: 0, flash: 0, light: 0.75, sparks: 0, sparkle: 0 };
  }
}
const known = new Map<PartId, WeaponLook>();
export function lookOf(part: PartId): WeaponLook {
  let look = known.get(part);
  if (!look) {
    const { spec, material } = partInfo(part).weapon!, m = MATERIALS[material];
    known.set(part, (look = { ...m, material, ...derive(spec), sparkColour: m.sparks, ...SPECIAL[part] }));
  }
  return look;
}
