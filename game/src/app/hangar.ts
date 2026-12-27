/** Every ship that can be picked for a fight: the player's own first, then the ready-made ones. */
import { ENEMIES, READY_SHIPS, type EnemyId } from '../core/content/index.ts';
import { cost, METALS } from '../core/campaign/rules.ts';
import type { MetalId } from '../core/battle/types.ts';
import type { ShipDesign } from '../core/ship/design.ts';
import { canFly, problems } from '../core/ship/problems.ts';
import type { ShipSource, Store } from './store/types.ts';

export type Pick = {
  /** A saved id, a ready-made id, or `enemy:` and the enemy's id. */
  key: string;
  design: ShipDesign; role: string; tip: string; cost: number;
  kind: 'own' | 'ready' | 'enemy';
  /** Why it can't fly, in words for the player. */
  grounded: string | null;
  metal?: MetalId;
};

const SOURCE: Record<ShipSource, string> = { drawn: 'Your drawing', copy: 'Your own version', received: 'From a friend' };
export function hangar(store: Only<Store, 'ships'>): Pick[] {
  return [
    ...store.ships().map((s): Pick => ({ key: s.id, design: s.design, role: SOURCE[s.source], tip: 'Find out what this ship is good at.', cost: cost(s.design), kind: 'own', grounded: canFly(s.design) ? null : problems(s.design).find((p) => p.level === 'error')!.text })),
    ...READY_SHIPS.map((r): Pick => ({ key: r.id, design: r.design, role: r.role, tip: r.tip, cost: cost(r.design), kind: 'ready', grounded: null })),
  ];
}
/** Only as opponents, in their own metals. */
export const enemyPicks = (): Pick[] => (Object.keys(ENEMIES) as EnemyId[]).map((id) => [id, ENEMIES[id]] as const).map(([id, design]) => ({ key: `enemy:${id}`, design, role: 'From the campaign', tip: '', cost: cost(design), kind: 'enemy', grounded: null, metal: METALS[id] }));
type Only<T, K extends keyof T> = { [P in K]: T[P] };
