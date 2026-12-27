/** Opens the player's saved things. Rules are in keeper.ts, the database in idb.ts. */
import type { Store } from './types.ts';
import { Keeper } from './keeper.ts';
import { openIdb } from './idb.ts';

/** `name` is for a page that keeps its things apart from the game. */
export async function openStore(name?: string): Promise<Store> {
  try { return await Keeper.open(await openIdb(name)); }
  // Private windows and strict settings: play on, but nothing survives closing the page.
  catch (e) { console.warn('Nothing will be saved:', e); return Keeper.open(null); }
}
