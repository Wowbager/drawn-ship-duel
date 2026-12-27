/** Which ship a hangar shows when it opens: the one that was looked at last, or one that was drawn or changed since. */
import { classOf, CLASSES, type ClassId } from '../../core/ship/classes.ts';
import type { Place, Store } from '../store/types.ts';

export type Filter = ClassId | 'all';
type Memo = { ship?: string; filter?: Filter; at?: number };

export function remembered(store: Pick<Store, 'ships' | 'recall' | 'remember'>, place: Place) {
  const KEY = `hangar.${place}`;
  return {
    start(): { ship: string | undefined; filter: Filter } {
      const m = store.recall<Memo | null>(KEY) ?? {}, ships = store.ships(place), newest = ships[0];
      const s = newest && newest.changed > (m.at ?? 0) ? newest : ships.find((x) => x.id === m.ship) ?? newest;
      const filter = CLASSES.find((c) => c.id === m.filter)?.id ?? 'all';
      return { ship: s?.id, filter: s && classOf(s.design)?.id === filter ? filter : 'all' };
    },
    /** Whatever changes after this is newer than the newest ship of now. */
    keep(ship: string | undefined, filter: Filter) { store.remember(KEY, { ship, filter, at: store.ships(place)[0]?.changed ?? 0 }); },
  };
}
