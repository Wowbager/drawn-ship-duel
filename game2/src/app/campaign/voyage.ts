/** How the player's ship travels over the map: it flies to the fight that is looked at and then circles it. Only the sums, in pixels of the map, so it can be tested without one. */
import { angleDiff, clamp, type Vec } from '../../core/geometry.ts';

/** Shares of the map's longer side per second: what one unit of a ship's top speed is worth, and what the slowest ships get, so that even one without engines arrives soon. */
const PER_SPEED = 0.065, SLOWEST = 0.22, FASTEST = 0.9;
/** Seconds to get up to full speed, and radians a second around a fight. */
const START_UP = 0.45, AROUND = 0.55;
/** Radians a second the nose turns at most. In a tight bend the ship slides sideways for a moment, as ships in space do. */
const NOSE = 8;
/** Pieces the way is cut into. */
const PIECES = 60;

/** Pixels per second for a ship with this top speed (ShipStats) on a map this large. */
export const pace = (topSpeed: number, span: number) => span * Math.min(FASTEST, Math.max(SLOWEST, topSpeed * PER_SPEED));

type Way = { points: Vec[]; /** Pixels from the start to each point. */ far: number[]; to: Vec & { r: number }; /** Where on the circle it ends. */ turn: number | null };

export class Voyage {
  x = 0; y = 0;
  /** Where the nose points, 0 up the page, clockwise. */
  angle = 0;
  private speed = 0;
  private gone = 0;
  private way: Way | null = null;
  private turn = 3.6;

  /** Still under way, and not circling. */
  get flying() { return this.way !== null; }

  /** Puts it into its circle at once, as if it had flown there for some seconds. */
  settle(c: Vec, r: number, seconds = 0) { this.way = null; this.speed = AROUND * r; this.turn = 3.6 + AROUND * seconds; this.circle(c, r); }
  /** Puts it somewhere, nose towards `at`, already at `speed`. */
  place(from: Vec, at: Vec, speed: number) { this.way = null; this.x = from.x; this.y = from.y; this.angle = Math.atan2(at.x - from.x, from.y - at.y); this.speed = speed; }

  /** Plans a smooth way from where it is, and where it is heading, into the circle around `c`. */
  flyTo(c: Vec, r: number) {
    const dx = this.x - c.x, dy = this.y - c.y, d = Math.hypot(dx, dy);
    // It joins the circle where a straight line would touch it.
    const turn = Math.atan2(dy, dx) + (d > r ? Math.acos(r / d) : 0.6);
    this.plan({ x: c.x + Math.cos(turn) * r, y: c.y + Math.sin(turn) * r }, turn + Math.PI, { ...c, r }, turn);
  }
  /** Plans a way that ends at a point, for a ship that leaves. */
  leaveBy(p: Vec) { this.plan(p, Math.atan2(p.x - this.x, this.y - p.y), { ...p, r: 0 }, null); }

  private plan(end: Vec, facing: number, to: Way['to'], turn: number | null) {
    const d = Math.hypot(end.x - this.x, end.y - this.y), reach = Math.min(260, d) * 1.1, a = { x: Math.sin(this.angle) * reach, y: -Math.cos(this.angle) * reach }, b = { x: Math.sin(facing) * reach, y: -Math.cos(facing) * reach };
    const points: Vec[] = [], far: number[] = [];
    for (let i = 0; i <= PIECES; i++) {
      const t = i / PIECES, t2 = t * t, t3 = t2 * t, h0 = 2 * t3 - 3 * t2 + 1, h1 = t3 - 2 * t2 + t, h2 = 3 * t2 - 2 * t3, h3 = t3 - t2;
      const p = { x: h0 * this.x + h1 * a.x + h2 * end.x + h3 * b.x, y: h0 * this.y + h1 * a.y + h2 * end.y + h3 * b.y };
      far.push(i ? far[i - 1] + Math.hypot(p.x - points[i - 1].x, p.y - points[i - 1].y) : 0); points.push(p);
    }
    this.way = { points, far, to, turn }; this.gone = 0;
  }

  /** Moves on by `dt` seconds. The circle may move while the page is laid out anew; then the rest of the way is planned again. */
  step(dt: number, c: Vec, r: number, cruise: number) {
    const w = this.way, nose = this.angle;
    this.move(dt, c, r, cruise, w);
    this.angle = nose + clamp(angleDiff(nose, this.angle), -NOSE * dt, NOSE * dt);
  }
  private move(dt: number, c: Vec, r: number, cruise: number, w: Way | null) {
    if (!w) { this.speed = AROUND * r; this.turn += AROUND * dt; this.circle(c, r); return; }
    if (w.turn !== null && Math.hypot(w.to.x - c.x, w.to.y - c.y) + Math.abs(w.to.r - r) > 2) { this.flyTo(c, r); }
    this.along(dt, r, cruise);
  }
  private along(dt: number, r: number, cruise: number) {
    const w = this.way!, all = w.far[PIECES], push = cruise / START_UP, last = w.turn === null ? cruise : Math.min(cruise, AROUND * r);
    // It slows down in time, so that it slips into the circle instead of stopping there.
    this.speed = Math.max(last * 0.6, Math.min(this.speed + push * dt, cruise, Math.sqrt(last * last + 2 * push * Math.max(0, all - this.gone))));
    this.gone += this.speed * dt;
    if (this.gone >= all) {
      this.way = null;
      if (w.turn !== null) { this.turn = w.turn; this.circle(w.to, w.to.r); } else { this.x = w.to.x; this.y = w.to.y; }
      return;
    }
    let i = 1;
    while (w.far[i] < this.gone) i++;
    const a = w.points[i - 1], b = w.points[i], k = (this.gone - w.far[i - 1]) / (w.far[i] - w.far[i - 1] || 1), heading = (p: Vec, q: Vec) => Math.atan2(q.x - p.x, p.y - q.y);
    this.x = a.x + (b.x - a.x) * k; this.y = a.y + (b.y - a.y) * k;
    // Between two pieces the nose turns evenly, or it would twitch.
    const now = heading(a, b), next = i < PIECES ? heading(b, w.points[i + 1]) : now;
    this.angle = now + angleDiff(now, next) * k;
  }
  private circle(c: Vec, r: number) { this.x = c.x + Math.cos(this.turn) * r; this.y = c.y + Math.sin(this.turn) * r; this.angle = this.turn + Math.PI; }
}
