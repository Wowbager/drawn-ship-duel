/** What the player owns. Kept in this browser (IndexedDB); works from memory when storage is blocked. */
import type { Progress } from '../../core/campaign/progress.ts';
import type { Build, Deal } from '../../core/economy/yard.ts';
import type { ShipDesign } from '../../core/ship/design.ts';
import type { Mods } from '../../core/ship/modifiers.ts';

export type ShipSource =
  /** Scanned from paper. */
  | 'drawn'
  /** Started as a copy of a ready-made ship. */
  | 'copy'
  /** Came through a link or file. */
  | 'received';
/** The campaign's shipyard and the quick battle's hangar are kept apart. A ship is in one of them; to have it in both, copy it. */
export type Place = 'campaign' | 'quick';
export type SavedShip = {
  id: string; source: ShipSource; place: Place;
  /** In the campaign this is only a plan. What flies there is `build`. */
  design: ShipDesign;
  /** Modifiers chosen for the plan. */
  mods: Mods;
  /** What was built from it, in the campaign only. */
  build: Build | null;
  /** As it first arrived, before any editing, so the player can always go back. Never changes. */
  original: ShipDesign;
  /** The straightened photo of the drawing. */
  picture?: Blob;
  /** Where the page of `picture` lies: its top-left corner and size in the design's paper squares. */
  pictureAt?: { x: number; y: number; w: number; h: number };
  created: number; changed: number;
};
export type Settings = { /** The intro was finished or skipped. */ introDone: boolean; reducedMotion: 'system' | 'on'; /** Scratched glass and scan lines in front of everything. */ worn: boolean; /** How loud the game is, from 0 (off) to 1. */ volume: number };

export interface Store {
  /** Newest change first. */
  ships(place: Place): SavedShip[];
  ship(id: string): SavedShip | undefined;
  /** Adds a ship. The same drawing from the same source twice gives back the first one. */
  addShip(s: { place: Place; source: ShipSource; design: ShipDesign; picture?: Blob; pictureAt?: SavedShip['pictureAt']; /** A copy on purpose, even when the same ship is already there. */ again?: boolean }): SavedShip;
  /** Saves an edit; `original` and what was built stay. */
  updateShip(id: string, design: ShipDesign): void;
  setMods(id: string, mods: Mods): void;
  /** A copy of the drawing in the other place, never built. */
  copyShip(id: string, to: Place): SavedShip | undefined;
  /** What became of a ship and the bank after building, refitting or scrapping (core/economy/yard.ts). */
  settle(id: string, deal: Deal): void;
  /** Returns what was removed, so that it can be put back with `restoreShip`. */
  removeShip(id: string): SavedShip | undefined;
  restoreShip(s: SavedShip): void;
  /** Missions won, materials and what was found. */
  progress(): Progress;
  setProgress(p: Progress): void;
  /** Back to the start: progress and everything that was built. The plans stay. */
  startOver(): void;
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
