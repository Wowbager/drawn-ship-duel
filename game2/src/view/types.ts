/** The battle picture. Only src/view may import PixiJS. */
import type { BattleState } from '../core/battle/types.ts';
import type { ShipDesign } from '../core/ship/design.ts';
import type { Exhaust } from './hull/exhausts.ts';
import type { Coat } from './hull/looks.ts';

export interface BattleView {
  /** Paints the ships of a fight in the background. Wait for it before `load`, or `load` does it while everything stands still. */
  prepare(state: BattleState): Promise<void>;
  /** Draws once with everything a fight can need, before the picture is on the page, so that nothing has to be made ready in the middle of it. Call after `load`. */
  warm(): void;
  /** Starts showing a fight. `pilot` is the player's ship, or null when watching. */
  load(state: BattleState, pilot: number | null): void;
  setPilot(ship: number | null): void;
  /** Call after every step, to pick up its events. */
  collect(): void;
  /** Call once per screen refresh. `dt` is real seconds; `ahead` is how far time is into the next step, from 0 to 1, for smooth motion. */
  draw(dt: number, ahead: number): void;
  /** Room taken by bars and buttons, in CSS pixels. */
  setInsets(i: { left: number; right: number; top: number; bottom: number }): void;
  setCalm(reducedMotion: boolean): void;
  destroy(): void;
}
export type CreateBattleView = (host: HTMLElement) => Promise<BattleView>;

/** A finished hull picture. Same design and coat always give the same picture. */
export type HullArt = {
  canvas: HTMLCanvasElement;
  /** Canvas pixels per paper square, and the paper position of the canvas's top-left corner. */
  scale: number; x: number; y: number;
  /** Where the engines glow, in paper squares, and how strong they are, 0 to 3. */
  exhausts: Exhaust[]; power: number;
  /** The part of the canvas with something on it, in pixels: left, top, right, bottom. */
  box: readonly [number, number, number, number];
};
/** Doesn't need PixiJS, so any screen may use it. */
export type RenderHull = (design: ShipDesign, coat?: Coat, options?: { /** Pixels per paper square. */ scale?: number }) => HullArt;
