/** Opens the player's saved things. Rules are in keeper.ts, the database in idb.ts. */
import type { Store } from './types.ts';
import { Keeper } from './keeper.ts';
import { openIdb } from './idb.ts';

export async function openStore(): Promise<Store> {
  try { return await Keeper.open(await openIdb()); }
  // Private windows and strict settings: play on, but nothing survives closing the page.
  catch (e) { console.warn('Nothing will be saved:', e); return Keeper.open(null); }
}
