/** The stick under the thumb. It says where to go: the ship turns that way first, and pushes by itself once its nose is almost there. How far it is pulled doesn't matter. */
import { angleDiff } from '../../../core/geometry.ts';

/** A shorter pull does nothing. In pixels. */
const DEAD = 8;
/** Radians between nose and stick. It starts pushing within the first and stops outside the second, so that small corrections don't make the engines stutter. */
const START = 0.35, STOP = 0.7;

export class Stick {
  /** The centre: where the thumb came down. It stays there until the thumb is lifted. */
  readonly x: number; readonly y: number; dx = 0; dy = 0;
  pushing = false;
  constructor(x: number, y: number) { this.x = x; this.y = y; }

  move(x: number, y: number) { this.dx = x - this.x; this.dy = y - this.y; }
  /** Where to go and whether to push, for a ship that looks this way. Null while the thumb only rests. */
  steer(heading: number): { course: number; thrust: number } | null {
    if (Math.hypot(this.dx, this.dy) < DEAD) { this.pushing = false; return null; }
    const course = Math.atan2(this.dx, -this.dy);
    this.pushing = Math.abs(angleDiff(heading, course)) < (this.pushing ? STOP : START);
    return { course, thrust: this.pushing ? 1 : 0 };
  }
}
