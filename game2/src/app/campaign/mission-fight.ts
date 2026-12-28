/** Turns a mission and a fleet into a fight. What the result looks like is the screen's business: `show`. */
import type { BattleState, Entrant } from '../../core/battle/types.ts';
import { enemyFleet, isWon, type Mission } from '../../core/campaign/progress.ts';
import type { Unlocks } from '../../core/economy/yard.ts';
import type { ShipDesign } from '../../core/ship/design.ts';
import type { Store } from '../store/types.ts';
import type { BattleRequest } from '../types.ts';
import { cashier, unlocksOf, type Pay } from './payout.ts';

type Ending = ReturnType<BattleRequest['ended']>;
export type Result = Pay & { state: BattleState; mission: Mission; /** What the player could build before the reward. */ before: Unlocks; /** What flew. */ fleet: readonly ShipDesign[] };
export const newSeed = () => (Math.random() * 2 ** 31) | 0;

export function missionFight(store: Store, m: Mission, fleet: Entrant[], show: (r: Result) => Ending): BattleRequest {
  const pay = cashier(store, m, fleet.map((e) => e.design));
  return {
    mode: 'campaign', back: { screen: 'ready', mission: m.id },
    names: [fleet.length > 1 ? 'Your fleet' : fleet[0].design.name, m.name],
    // Both are asked again for every round: after a win a patrol holds the place, and what was said about the first fleet no longer fits.
    get tip() { return isWon(store.progress(), m.id) ? 'A new patrol holds this place.' : m.about; },
    setup: () => ({ goal: { kind: 'lastStanding' }, seed: newSeed(), skill: ['hard', m.skill], teams: [fleet, enemyFleet(store.progress(), m)] }),
    ended(state) { const before = unlocksOf(store.progress()); return show({ state, mission: m, before, fleet: fleet.map((e) => e.design), ...pay(state) }); },
  };
}
