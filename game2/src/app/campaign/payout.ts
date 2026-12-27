/** What a finished mission does to the player's progress, and how to say what it opened up. */
import type { BattleState } from '../../core/battle/types.ts';
import { classesOf, isOpen, win, type Mission, type Progress, type Reward } from '../../core/campaign/progress.ts';
import { lockOf, type Unlocks } from '../../core/economy/yard.ts';
import type { ShipDesign } from '../../core/ship/design.ts';
import { PART_IDS, partInfo, type PartId } from '../../core/ship/parts.ts';
import type { Store } from '../store/types.ts';

/** Pays for every won fight once, however often it is asked about the same one. */
export function cashier(store: Pick<Store, 'progress' | 'setProgress'>, m: Mission, fleet: readonly ShipDesign[]) {
  const paid = new WeakMap<BattleState, Reward>();
  return (state: BattleState): Reward | null => {
    if (state.winner !== 0) return null;
    const before = paid.get(state);
    if (before) return before;
    // The campaign was started over in another window while this fight went on.
    if (!isOpen(store.progress(), m)) return null;
    const { progress, reward } = win(store.progress(), m, fleet);
    paid.set(state, reward);
    store.setProgress(progress);
    return reward;
  };
}

export const unlocksOf = (p: Progress): Unlocks => ({ found: p.found, classes: classesOf(p) });
/** Parts that open up with new materials or a new class. `large` ones were there before in small sizes. */
export function opened(before: Unlocks, after: Unlocks): { part: PartId; large: boolean; w: number; h: number }[] {
  return PART_IDS.filter((id) => id !== 'empty' && !partInfo(id).enemyOnly).flatMap((part) => {
    const { symbol, sizes } = partInfo(part);
    const all = sizes.map(([w, h]) => ({ w, h, b: { symbol, x: 0, y: 0, w, h } }));
    const fresh = all.find((s) => !lockOf(s.b, after) && lockOf(s.b, before));
    return fresh ? [{ part, large: all.some((s) => !lockOf(s.b, before)), w: fresh.w, h: fresh.h }] : [];
  });
}
