/** What differs between drawing inside the game and the scanner page on a phone. The steps in between are the same. */
import type { Place } from '../../store/types.ts';
import type { Finished, Flow } from './flow.ts';
import type { View } from './types.ts';

export type Host = {
  /** This is the scanner page: it only reads drawings and hands them on. */
  scanner: boolean;
  /** The computer that waits for this phone's ship. */
  to: string | null;
  /** Where a finished ship goes. */
  place: Place;
  /** The bar at the bottom. */
  dock(v: View, place: Place, flow: Flow): HTMLElement;
  /** The player chose another place for the ship. */
  moved?(p: Place): void;
  /** What is shown once a ship is finished and saved. */
  ready(flow: Flow, f: Finished): View;
  /** What is shown when nothing here can read photos. */
  without(flow: Flow): View;
};
