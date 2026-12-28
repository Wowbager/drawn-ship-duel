/** Whether the player could have another ship right now. Many never find out by themselves, so the map, the fleet, the hangar and the end of a fight all say it. */
import { command, fleetPoints } from '../../core/campaign/progress.ts';
import { READY_SHIPS } from '../../core/content/index.ts';
import { buildPrice, MATERIALS, missing } from '../../core/economy/materials.ts';
import { whyNotBuild } from '../../core/economy/yard.ts';
import type { SavedShip, Store } from '../store/types.ts';
import { meansOf, nextStep } from './yard.ts';

/** Room in the fleet for one more ship, and whether there is metal for it. */
export type Room = { places: number; /** A plan of the player's own that can be built right now. */ own: SavedShip | null; /** Metal still missing for the cheapest ready-made plan; 0 when a ship can be built now. */ short: number };
/** Null while there is no ship at all, which has help of its own, and when the fleet is full. */
export function roomFor(store: Pick<Store, 'progress' | 'ships'>): Room | null {
  const p = store.progress(), m = meansOf(store), ships = store.ships('campaign'), built = ships.filter((x) => x.build), places = command(p) - built.reduce((n, x) => n + fleetPoints(x.build!.design) * x.build!.copies, 0);
  if (!built.length || places < 1) return null;
  const own = ships.find((x) => !x.build && !nextStep(x, m)?.offer.why && fleetPoints(x.design) <= places) ?? null;
  // Rare materials that are missing come from certain fights. What is said here is only about saving up.
  const short = READY_SHIPS.filter((r) => fleetPoints(r.design) <= places && !whyNotBuild(r.design, m)).map((r) => missing(m.bank, buildPrice(r.design))).filter((s) => MATERIALS.every((k) => k === 'metal' || !s[k])).map((s) => s.metal);
  return own ? { places, own, short: 0 } : short.length ? { places, own, short: Math.min(...short) } : null;
}
/** The same in words, for the map, the fleet and the end of a fight. */
export const roomInWords = (r: Room): string => (r.short ? `Your fleet has room for another ship. ${r.short} more metal and you can build one.` : 'You can build another ship now. Your fleet has room, and you have the metal.');
export const NEW_SHIP = { label: 'Build another ship', route: { screen: 'shipyard', fresh: true } } as const;
