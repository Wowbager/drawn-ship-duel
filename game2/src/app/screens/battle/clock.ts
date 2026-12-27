/** Turns uneven screen refreshes into even steps of the fight. */

/** After a hitch the fight goes on where it was instead of catching up, so nothing jumps and a slow device can't fall further and further behind. */
const MOST = 5;

export class Clock {
  private readonly step: number;
  private lag = 0;
  constructor(step: number) { this.step = step; }
  /** How many steps are due after this many seconds. */
  advance(seconds: number): number {
    if (!(seconds > 0)) return 0;
    this.lag += seconds;
    // A refresh a hair early still counts, so 60 pictures a second mean one step each.
    const due = Math.floor(this.lag / this.step + 1e-6);
    if (due > MOST) { this.lag = 0; return MOST; }
    this.lag = Math.max(0, this.lag - due * this.step);
    return due;
  }
  /** How far time is into the next step, from 0 to 1. */
  get ahead() { return Math.min(1, this.lag / this.step); }
  reset() { this.lag = 0; }
}
