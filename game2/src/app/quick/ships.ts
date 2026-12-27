/** Every ship a quick battle can use. Nothing here knows about materials or unlocking: every part works. */
import type { MetalId } from '../../core/battle/types.ts';
import { CLASSIC_SHIPS, ENEMIES, READY_SHIPS, type EnemyId, type ReadyShip } from '../../core/content/index.ts';
import { classOf, classPoints, type ClassId } from '../../core/ship/classes.ts';
import type { ShipDesign } from '../../core/ship/design.ts';
import type { Mods } from '../../core/ship/modifiers.ts';
import { problems } from '../../core/ship/problems.ts';
import type { ShipSource, Store } from '../store/types.ts';

export type Kind = 'own' | 'ready' | 'classic' | 'enemy';
export type QuickShip = {
  /** A saved id, a ready-made or classic id, or `enemy:` and the enemy's id. */
  key: string;
  design: ShipDesign; mods?: Mods;
  role: string; tip: string;
  /** Class points, which compare any two ships, also those too large for a class. */
  points: number;
  classId: ClassId | null;
  kind: Kind;
  /** Why it can't fly, in words for the player. */
  grounded: string | null;
  /** What it is made of when it is against the player. Only campaign enemies bring their own. */
  metal: MetalId;
};

export const SOURCE: Record<ShipSource, string> = { drawn: 'Your drawing', copy: 'Your own version', received: 'Given to you' };

type Basics = Pick<QuickShip, 'key' | 'design' | 'role' | 'tip' | 'kind'> & Partial<Pick<QuickShip, 'mods' | 'grounded' | 'metal'>>;
const ship = (s: Basics): QuickShip => ({ grounded: null, metal: 'plain', points: classPoints(s.design), classId: classOf(s.design)?.id ?? null, ...s });
const builtIn = (kind: 'ready' | 'classic') => (r: ReadyShip) => ship({ key: r.id, design: r.design, role: r.role, tip: r.tip, kind });

export const ownShips = (store: Pick<Store, 'ships'>): QuickShip[] => store.ships('quick').map((s) => ship({
  key: s.id, design: s.design, mods: s.mods, role: SOURCE[s.source], tip: 'Find out what this ship is good at.', kind: 'own',
  grounded: problems(s.design).find((p) => p.level === 'error')?.text ?? null,
}));
export const readyShips = (): QuickShip[] => READY_SHIPS.map(builtIn('ready'));
export const classicShips = (): QuickShip[] => CLASSIC_SHIPS.map(builtIn('classic'));
export const enemyShips = (): QuickShip[] => (Object.keys(ENEMIES) as EnemyId[]).map((id) => ship({
  key: `enemy:${id}`, design: ENEMIES[id].design, mods: ENEMIES[id].mods, role: ENEMIES[id].faction === 'order' ? 'Compass Order' : 'Ruler Guard', tip: '', kind: 'enemy', metal: ENEMIES[id].faction === 'order' ? 'dusk' : 'rust',
}));
/** Own ships first, because they are what people look for. */
export const allShips = (store: Pick<Store, 'ships'>): QuickShip[] => [...ownShips(store), ...readyShips(), ...classicShips(), ...enemyShips()];
