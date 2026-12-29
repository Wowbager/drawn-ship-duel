/** What every effect gets to work with. */
import type { Container } from 'pixi.js';
import type { BattleEvent, BattleState } from '../../core/battle/types.ts';
import type { Vec } from '../../core/geometry.ts';
import type { ShipLook } from '../battle/ship.ts';
import type { Atlas } from '../gpu/atlas.ts';
import type { Painter } from '../gpu/painter.ts';
import type { Sparks } from './sparks.ts';

export type Stage = {
  state: BattleState; ships: ShipLook[]; atlas: Atlas; sparks: Sparks;
  /** Beneath the ships, and on top of them. */
  under: Painter; over: Painter;
  /** Reduced motion: nothing flickers, shakes or drifts. */
  calm: boolean;
  /** World size of one screen pixel. */
  pixel: number;
  /** For looks only; the fight has its own random numbers. */
  random: () => number;
  /** Where something that moves is at the moment being drawn, which lies between two steps. */
  moved: (o: Vec & { vx: number; vy: number }) => Vec;
  /** Makes the view tremble. Ignored in calm mode. */
  shake: (strength: number) => void;
};
export interface Effect {
  /** Something happened in the last step. */
  on?(e: BattleEvent, stage: Stage): void;
  /** Runs after every step. */
  step?(stage: Stage): void;
  draw(stage: Stage, dt: number): void;
  /** A new fight starts, or the view closes. */
  clear(): void;
  destroy?(): void;
  /** Puts something that can't be seen on the picture with every shader it has, so that they are ready before the fight. Gives back how to take it away. */
  warm?(): () => void;
  readonly layer?: Container;
}
