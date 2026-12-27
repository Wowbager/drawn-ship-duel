/** Which parts need which material, worked out from the prices so that it can't go stale. */
import { MATERIAL_INFO, needsOf, type MaterialId } from '../../../core/economy/materials.ts';
import type { Block } from '../../../core/ship/design.ts';
import { PART_IDS, partInfo, partOf, type PartId } from '../../../core/ship/parts.ts';

/** A box that is this part, or null when that size would be another part. */
export function boxFor(id: PartId, [w, h]: readonly [number, number]): Block | null {
  const p = partInfo(id), b: Block = { symbol: p.symbol, x: 0, y: 0, w, h };
  return partOf(b) === id ? b : null;
}
export const materialNames = (m: readonly MaterialId[]) => m.map((x) => MATERIAL_INFO[x].name.toLowerCase()).join(', ');

/** Part names that need this material. A part that only needs it when built large is called "large ...". */
export function partsNeeding(m: MaterialId): string[] {
  const out: string[] = [];
  for (const id of PART_IDS) {
    const p = partInfo(id);
    if (p.enemyOnly || id === 'empty') continue;
    const sizes = [...p.sizes].sort((a, b) => a[0] * a[1] - b[0] * b[1]), small = boxFor(id, sizes[0]), large = boxFor(id, sizes[sizes.length - 1]);
    if (small && needsOf(small).includes(m)) out.push(p.name.toLowerCase());
    else if (large && needsOf(large).includes(m)) out.push(`large ${p.name.toLowerCase()}`);
  }
  return out;
}
