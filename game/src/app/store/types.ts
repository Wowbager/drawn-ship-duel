/** What the player owns. Kept in this browser (IndexedDB); works from memory when storage is blocked. */
import type { ShipDesign } from '../../core/ship/design.ts';

export type ShipSource =
  /** Scanned from paper. */
  | 'drawn'
  /** Started as a copy of a ready-made ship. */
  | 'copy'
  /** Came through a link or file. */
  | 'received';
export type SavedShip = {
  id: string; source: ShipSource; design: ShipDesign;
  /** As it first arrived, before any editing, so the player can always go back. Never changes. */
  original: ShipDesign;
  /** The straightened photo of the drawing. */
  picture?: Blob;
  /** Where the page of `picture` lies: its top-left corner and size in the design's paper squares. */
  pictureAt?: { x: number; y: number; w: number; h: number };
  created: number; changed: number;
};
export type Settings = { /** The intro was finished or skipped. */ introDone: boolean; reducedMotion: 'system' | 'on' };

export interface Store {
  /** Newest change first. */
  ships(): SavedShip[];
  ship(id: string): SavedShip | undefined;
  /** Adds a ship. The same drawing from the same source twice gives back the first one. */
  addShip(s: { source: ShipSource; design: ShipDesign; picture?: Blob; pictureAt?: SavedShip['pictureAt']; /** A copy on purpose, even when the same ship is already there. */ again?: boolean }): SavedShip;
  /** Saves an edit; `original` stays. */
  updateShip(id: string, design: ShipDesign): void;
  /** Returns what was removed, so that it can be put back with `restoreShip`. */
  removeShip(id: string): SavedShip | undefined;
  restoreShip(s: SavedShip): void;
  /** Stars won in the campaign, in order. */
  won(): string[];
  setWon(ids: string[]): void;
  settings(): Settings;
  setSettings(s: Partial<Settings>): void;
  /** Something a screen wants to remember between visits, such as the last quick battle. JSON only. */
  recall<T>(key: string): T | undefined;
  remember(key: string, value: unknown): void;
  /** False when nothing will survive closing the page. */
  readonly lasting: boolean;
  /** Called after any change, also from another tab. Returns how to stop. */
  onChange(f: () => void): () => void;
}
