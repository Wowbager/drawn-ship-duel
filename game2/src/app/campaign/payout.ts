/** What a finished mission does to the player's progress, and how to say what it opened up. */
import type { BattleState } from '../../core/battle/types.ts';
import { classesOf, isOpen, salvage, scrapFor, win, type Mission, type Progress, type Reward } from '../../core/campaign/progress.ts';
import { NOTHING, type Stock } from '../../core/economy/materials.ts';
import { lockOf, type Unlocks } from '../../core/economy/yard.ts';
import type { ShipDesign } from '../../core/ship/design.ts';
import { PART_IDS, partInfo, type PartId } from '../../core/ship/parts.ts';
import type { Store } from '../store/types.ts';

/** What a fight brought: a reward when it was won, or else the scrap of the ships that were shot down. */
export type Pay = { reward: Reward | null; scrap: Stock; /** How many enemies were shot down. */ down: number };
/** Pays for every fight once, however often it is asked about the same one. */
export function cashier(store: Pick<Store, 'progress' | 'setProgress'>, m: Mission, fleet: readonly ShipDesign[]) {
  const paid = new WeakMap<BattleState, Pay>();
  return (state: BattleState): Pay => {
    const before = paid.get(state);
    if (before) return before;
    const p = store.progress(), foes = state.ships.filter((s) => s.team === 1), lost = foes.filter((s) => !s.alive), pay: Pay = { reward: null, scrap: NOTHING, down: lost.length };
    // The campaign was started over in another window while this fight went on.
    if (!isOpen(p, m)) return pay;
    if (state.winner === 0) {
      const { progress, reward } = win(p, m, fleet);
      pay.reward = reward; store.setProgress(progress);
    } else if (lost.length) {
      const of = (list: typeof foes) => list.map((s) => s.entrant.design);
      pay.scrap = scrapFor(p, m, of(lost), of(foes)); store.setProgress(salvage(p, pay.scrap));
    }
    paid.set(state, pay);
    return pay;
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
