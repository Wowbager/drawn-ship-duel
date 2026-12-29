/** What differs between drawing inside the game and the scanner page on a phone. The steps in between are the same. */
import type { Up } from '../../frame.ts';
import type { Place } from '../../store/types.ts';
import type { Finished, Flow } from './flow.ts';
import type { Given } from './means.ts';
import type { View } from './types.ts';

export type Host = {
  /** This is the scanner page: it only reads drawings and hands them on. */
  scanner: boolean;
  /** The computer that waits for this phone's ship. */
  to: string | null;
  /** What the code on the computer said, on the scanner page. */
  given?: Given;
  /** Where a finished ship goes. */
  place: Place;
  title: string;
  /** The way out, or null on a page that has nothing around it. */
  out(flow: Flow): Up | null;
  /** What Report a bug, Help and Settings do here. */
  tools(flow: Flow): { report?: () => void; help?: () => void; settings?: () => void };
  /** Whether the player is asked which game the ship is for. Not when they came from one of the hangars. */
  asks: boolean;
  /** Begin with how to draw. */
  help?: boolean;
  /** The player chose another place for the ship. */
  moved?(p: Place): void;
  /** What is shown once a ship is finished and saved. */
  ready(flow: Flow, f: Finished): View;
  /** What is shown when nothing here can read photos. */
  without(flow: Flow): View;
};
