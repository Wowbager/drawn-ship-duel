/** Watches how long pictures take and draws fewer pixels on devices that can't keep up. */

/** Pixels of the picture per CSS pixel, from the sharpest down. */
export const SHARP = [2, 1.5, 1] as const;
/** Slower than this many seconds a picture counts as too slow: about 45 a second. */
const SLOW = 1 / 45;
/** The slowest pictures, up to this share, are hitches, such as another tab at work, and say nothing about the fight. */
const HITCHES = 0.1;
/** Seconds to watch before deciding, and to let pass after a change. */
const WATCH = 2.5, REST = 0.7;
/** In the end, fewer pixels must make pictures at least this much quicker. Otherwise something else is slow, and a blurred picture would be for nothing. */
const WORTH = 0.92;

export class Sharpness {
  private step = 0;
  private time = 0; private pictures: number[] = []; private rest = REST;
  /** Seconds a picture took before the first step down, while that is on trial, and where it started. */
  private before = 0; private was = 0;
  private settled = false;

  /** What to draw with on a screen of this many pixels per CSS pixel. */
  on(screen: number) { return Math.min(screen, SHARP[this.step]); }
  /** Call with the seconds since the last picture. True when `on` has changed. */
  watch(dt: number, screen: number): boolean {
    if (this.settled || dt <= 0) return false;
    if (this.rest > 0) { this.rest -= dt; return false; }
    this.time += dt; this.pictures.push(dt);
    if (this.time < WATCH) return false;
    const usual = this.pictures.sort((a, b) => a - b).slice(0, Math.ceil(this.pictures.length * (1 - HITCHES))), each = usual.reduce((n, v) => n + v, 0) / usual.length;
    this.time = 0; this.pictures = [];
    if (each <= SLOW) { this.before = 0; return false; }
    // Screens with few pixels skip the steps that change nothing.
    const next = SHARP.findIndex((s, i) => i > this.step && s < this.on(screen));
    if (next < 0) {
      // Only here, at the bottom: screens show pictures at fixed moments, so a single step may change nothing although the next one does.
      this.settled = true;
      if (!this.before || each <= this.before * WORTH) return false;
      this.step = this.was;
      return true;
    }
    if (!this.before) { this.before = each; this.was = this.step; }
    this.step = next; this.rest = REST;
    return true;
  }
  /** A new fight, or back from a pause: what was measured half way doesn't count. */
  again() { this.time = 0; this.pictures = []; this.rest = REST; }
}
/** One for the whole visit, so that the next fight starts with what worked in the last. */
export const sharpness = new Sharpness();
