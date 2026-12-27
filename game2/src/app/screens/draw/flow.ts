/** What every step of the drawing screen can use. index.ts makes it. */
import type { ShipDesign } from '../../../core/ship/design.ts';
import type { Place } from '../../store/types.ts';
import type { App, ServerInfo } from '../../types.ts';
import type { View } from './types.ts';
import type { Picture, Work } from './work.ts';

/** A ship that is ready to be shown, saved already. */
export type Finished = { id: string; design: ShipDesign; picture?: Blob; at?: Picture; /** Its outline had to be guessed. */ guessed?: boolean; /** The same ship with the other outline: even on both sides, or just as it was drawn. */ other?: ShipDesign; /** The one shown now is the even one. */ even?: boolean; /** It was shown before, so it doesn't have to turn into a ship once more. */ again?: boolean; /** It came from a phone. */ arrived?: boolean };

export interface Flow {
  app: Pick<App, 'store' | 'toast'>;
  server: ServerInfo | null;
  /** The camera is here, not on another device. */
  phone: boolean;
  /** This is the scanner page, not the game. */
  scanner: boolean;
  /** The computer that waits for this phone's ship. */
  to: string | null;
  /** Where a finished ship goes. */
  readonly place: Place;
  /** Also puts it in the address, so that reloading keeps it. */
  setPlace(p: Place): void;
  /** Ends when the player leaves the screen. */
  gone: AbortSignal;
  /** Ends when another view is shown: whatever still comes after that is of no use. */
  step(): AbortSignal;
  show(v: View): void;
  /** Shows or hides "no connection". */
  lost(is: boolean): void;

  /** The first step, or what is left of it without the scanner. */
  start(): void;
  /** The first step with the camera on at once. */
  camera(): void;
  /** A code for the phone, which then is the camera. */
  phoneCode(): void;
  /** How to draw a ship. */
  lesson(): void;
  closeup(w: Work): void;
  /** Reads a photo, then opens the check. */
  read(photo: Blob, closeup?: Work): Promise<void>;
  check(w: Work): Promise<void>;
  /** Ends without showing anything when the player wants to go back to the check. */
  finish(w: Work): Promise<void>;
  reveal(f: Finished): void;
  /** A phone delivered something: check it, save it, show it. */
  parcel(v: unknown): void;
  /** Remembers the checking, in case the page is closed. Null forgets it. */
  keep(w: Work | null): void;
}
