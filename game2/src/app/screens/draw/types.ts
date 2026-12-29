/** What the server says about a photo. Everything is in squares of the straightened page. See docs/architecture.md. */
import type { Box, SymbolId } from '../../../core/ship/design.ts';
import type { Up } from '../../frame.ts';
import type { Child } from '../../ui.ts';

export type Found = Box & { symbol: SymbolId | null; side?: 'left' | 'right'; slant?: true; /** 0 to 1. */ sure: number; guesses: SymbolId[]; /** Where it was really drawn, when that was between the squares of the ship, so with halves. */ drawn?: Box };
/** One box and two boxes explain this place almost equally well: `now` is what was read, `or` what could be there instead. */
export type Doubt = { now: Box[]; or: Found[] };
export type Scan = { id: string; version: string; columns: number; rows: number; blocks: Found[]; doubts?: Doubt[]; unread: (Box & { drawn?: Box })[]; /** Closed boxes on the ship with nothing drawn in them. */ blank?: (Box & { drawn?: Box })[]; blurry: Box[]; small: boolean; sureLimit: number; /** Printed squares along one square of the ship. Boxes and pages are always counted in squares of the ship. */ scale?: 1 | 2; /** It could be the other size as well, so the player is asked. */ maybe?: boolean; /** After a close-up: how far everything has moved, because the page grew at the left and the top. */ shift?: { x: number; y: number } };

export const STEPS = ['Photo', 'Read', 'Check', 'Ship'] as const;
/** What a step puts into the frame. The elements stay the view's own, so it can change them whenever it likes. */
export type View = {
  step: (typeof STEPS)[number];
  /** Fills the left window. */
  picture: HTMLElement;
  /** What the left window is called, when it isn't the player's drawing. */
  title?: string;
  /** Goes below the steps in the right window, and scrolls there. */
  words: Child[];
  /** One step back, where that isn't the way out of drawing. */
  up?: Up;
  /** Buttons at the bottom of the right window, the main one last. */
  acts: HTMLElement[];
  /** The player is in the middle of a drawing: a ship that arrives from a phone waits. */
  busy?: boolean;
  /** Something to read beside the four steps. */
  aside?: boolean;
  leave?: () => void;
};
