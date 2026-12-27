/** The shipyard's actions on saved ships. The rules are in core/economy/yard.ts; this keeps ship and bank together in the store. */
import { classesOf, MISSIONS, SECTORS, type Mission } from '../../core/campaign/progress.ts';
import { MATERIAL_INFO } from '../../core/economy/materials.ts';
import { build, isOutdated, locked, offerBuild, offerRefit, refit, scrap, whyNotBuild, type Deal, type Means, type Offer } from '../../core/economy/yard.ts';
import { classOf, type ClassId } from '../../core/ship/classes.ts';
import type { ShipDesign } from '../../core/ship/design.ts';
import { canFly } from '../../core/ship/problems.ts';
import type { SavedShip, Store } from '../store/types.ts';

export const meansOf = (store: Pick<Store, 'progress'>): Means => { const p = store.progress(); return { bank: p.bank, found: p.found, classes: classesOf(p) }; };

export type Status = 'plan' | 'built' | 'changed';
export const statusOf = (s: SavedShip): Status => (!s.build ? 'plan' : isOutdated(s) ? 'changed' : 'built');

/** Always works on the ship as it is in the store now: another tab, or a second tap, may have been faster. */
function settle(store: Store, id: string, deal: (s: SavedShip) => Deal | null): boolean {
  const s = store.ship(id), d = s && s.place === 'campaign' ? deal(s) : null;
  if (!d) return false;
  store.settle(id, d);
  return true;
}
export const buildShip = (store: Store, id: string) => settle(store, id, (s) => build(s, meansOf(store)));
export const refitShip = (store: Store, id: string) => settle(store, id, (s) => refit(s, meansOf(store)));
export const scrapShip = (store: Store, id: string) => settle(store, id, (s) => scrap(s, store.progress().bank));

/** The one thing to do next with a ship, and what it takes. Null when it is built and up to date. */
export function nextStep(s: SavedShip, m: Means): { kind: 'build' | 'refit'; offer: Offer } | null {
  const now = statusOf(s);
  return now === 'built' ? null : now === 'plan' ? { kind: 'build', offer: offerBuild(s, m) } : { kind: 'refit', offer: offerRefit(s, m) };
}

/** The mission that teaches how to build a class, or null for scouts. */
export const teacherOf = (id: ClassId): Mission | null => MISSIONS.find((m) => m.unlocks === id) ?? null;
/** How to get to a class, such as "Win Set Square in the Rim to build frigates." Null when the player can build it. */
export function howToUnlock(id: ClassId, classes: readonly ClassId[]): string | null {
  const m = teacherOf(id);
  if (classes.includes(id)) return null;
  // A demo ends before some classes are taught.
  return !m ? `The campaign of this demo has no ${id}s. In a quick battle you can fly them.` : `Win ${m.name} in ${SECTORS[m.sector].name.replace(/^The/, 'the')} to build ${id}s.`;
}
/** Why a plan can't be built whatever is in the bank, with the way out where there is one. */
export function whyNever(d: ShipDesign, m: Means): string | null {
  const why = whyNotBuild(d, m), c = classOf(d);
  if (!c) return 'This ship is too large for every class, so it can’t be built. Take some fields off, or make the largest ones smaller.';
  const how = why && howToUnlock(c.id, m.classes);
  return how ? `This is a ${c.name.toLowerCase()}. ${how}` : why;
}

/** The same in a few words, for the button that would build it. */
export function neverInShort(d: ShipDesign, m: Means): string | null {
  if (!whyNever(d, m)) return null;
  const c = classOf(d);
  if (!c) return 'Too large to build';
  if (!canFly(d)) return 'It can’t fly yet';
  if (!m.classes.includes(c.id)) { const m = teacherOf(c.id); return m ? `Win ${m.name} first` : 'Not in this demo'; }
  const [needs] = locked(d, m.found).needs;
  return needs ? `You haven’t found ${MATERIAL_INFO[needs].name.toLowerCase()} yet` : 'It can’t be built';
}
