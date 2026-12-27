/** The campaign's own bookkeeping on top of the rules: what a win changes, and what is asleep in a ship. */
import { asleepParts, isOpen, learned, STARS, type Star } from '../../../core/campaign/rules.ts';
import type { Block, ShipDesign } from '../../../core/ship/design.ts';
import { partInfo, partOf, type FamilyId } from '../../../core/ship/parts.ts';
import { shipStats } from '../../../core/ship/stats.ts';

type Won = readonly string[];
/** The star to look at first: the next one that can be won. */
export const nextStar = (won: Won): Star => STARS.find((s) => isOpen(s, won) && !won.includes(s.id)) ?? STARS[STARS.length - 1];
export const starsWon = (won: Won) => STARS.filter((s) => won.includes(s.id)).length;
export const familyOf = (b: Block): FamilyId | undefined => partInfo(partOf(b)).family;
export const wakes = (d: ShipDesign, f: FamilyId) => d.blocks.filter((b) => familyOf(b) === f).length;

/** What of this ship can't be used yet. */
export function sleeping(d: ShipDesign, won: Won) {
  const parts = asleepParts(learned(won)), blocks = d.blocks.filter((b) => parts.has(partOf(b)));
  return { blocks: new Set(blocks), needs: [...new Set(blocks.map((b) => familyOf(b)!))], armed: shipStats(d, parts).mounts.length > 0 };
}

export type Reward = { won: string[]; first: boolean; points: number; family?: FamilyId; /** The map is finished. */ last: boolean };
export function reward(won: Won, star: Star): Reward {
  const first = !won.includes(star.id), now = first ? [...won, star.id] : [...won];
  return { won: now, first, points: first ? star.points : 0, ...(first && star.teaches && { family: star.teaches }), last: first && starsWon(now) === STARS.length };
}
