/** What a fight leaves on one hull: holes, soot and acid. A small coarse picture; the ship's shader gives it sharp edges. */
import { BufferImageSource } from 'pixi.js';
import { TUNING } from '../../core/tuning.ts';
import type { ShipState } from '../../core/battle/types.ts';
import type { Outline } from '../hull/outline.ts';
import type { Vec } from '../../core/geometry.ts';

const CELL = TUNING.cell;
/** Pixels per paper square. */
const FINE = 6;
/** Steps in which a hole closes on a living hull. */
const MEND = 8;
/** Seconds between two uploads of the same ship's damage. */
const PAUSE = 0.1;
/** Channels: how deep a hole is (it opens at half), soot, corrosion. */
const HOLE = 0, SOOT = 1, ACID = 2;

export class Damage {
  readonly source: BufferImageSource;
  readonly W: number; readonly H: number;
  /** Size in paper squares. */
  readonly span: [number, number];
  private pixels: Uint8Array;
  private changed = false;
  private wait = 0;
  private hurt = 0;
  private holes: { x: number; y: number; r: number; mended: number }[] = [];
  /** Holes a ship can have. */
  private most: number;
  /** The armour it had when it was last looked at, and what grew back since a hole closed a little, in holes. */
  private armour: number; private grown = 0;
  private x: number; private y: number;
  private ship: ShipState;
  private random: () => number;

  constructor(ship: ShipState, { hull }: { hull: Outline }, [left, top]: readonly [number, number], random: () => number) {
    this.ship = ship; this.random = random; this.armour = ship.armour; this.most = Math.min(36, Math.max(10, ship.stats.cells / 9));
    this.x = left; this.y = top;
    this.W = Math.ceil((hull.W / hull.scale) * FINE); this.H = Math.ceil((hull.H / hull.scale) * FINE);
    this.span = [this.W / FINE, this.H / FINE];
    this.pixels = new Uint8Array(this.W * this.H * 4);
    this.source = new BufferImageSource({ resource: this.pixels, width: this.W, height: this.H, scaleMode: 'linear', alphaMode: 'no-premultiply-alpha' });
  }
  /** `r` in paper squares. `shape` gives the strength for a distance and direction from the middle. */
  private stamp(channel: number, x: number, y: number, r: number, most: number, shape: (d: number, a: number, old: number) => number) {
    const cx = (x - this.x) * FINE, cy = (y - this.y) * FINE, R = r * FINE;
    for (let j = Math.max(0, Math.floor(cy - R)); j < Math.min(this.H, cy + R); j++) for (let i = Math.max(0, Math.floor(cx - R)); i < Math.min(this.W, cx + R); i++) {
      const dx = i + 0.5 - cx, dy = j + 0.5 - cy, d = Math.sqrt(dx * dx + dy * dy) / R, o = (j * this.W + i) * 4 + channel;
      if (d < 1) this.pixels[o] = Math.min(most, Math.max(this.pixels[o], shape(d, Math.atan2(dy, dx), this.pixels[o])));
    }
    this.changed = true;
  }
  private paper = (x: number, y: number): Vec => ({ x: x / CELL + this.ship.stats.centre.x, y: y / CELL + this.ship.stats.centre.y });

  /** Soot builds up slowly and never gets as dark as a hole. Places and sizes in world units around the ship's centre. */
  soot(x: number, y: number, r: number, strength: number) {
    for (let i = 0; i < 3; i++) {
      const a = this.random() * 6.283, k = this.random() * 0.45 * r, p = this.paper(x + Math.cos(a) * k, y + Math.sin(a) * k);
      this.stamp(SOOT, p.x, p.y, ((r / CELL) * (0.6 + 0.5 * this.random())), 190, (d, _, old) => old + 255 * strength * (1 - d) ** 1.5);
    }
  }
  /** Pitted spots where acid has been. */
  corrode(x: number, y: number, r: number) {
    const p = this.paper(x, y), turn = this.random() * 6;
    this.stamp(ACID, p.x, p.y, r / CELL, 210, (d, a, old) => old + 50 * Math.max(0, 1 - d / (0.7 + 0.3 * Math.sin(a * 3 + turn))));
  }

  /** Counts damage, and shoots a hole in the plates for every so much of it. Gives the place of a new hole around the ship's centre. */
  hit(local: Vec, amount: number): Vec | null {
    const { stats, entrant } = this.ship, { cells } = stats, { most } = this;
    this.hurt += amount;
    if (this.hurt < stats.armour / most || this.holes.length >= most) return null;
    this.hurt = 0;
    // On one of the nearest blocks, so that there is something to see underneath, and beside older holes rather than on top of them.
    const at = this.paper(local.x, local.y), r = Math.min(1.7, 0.65 + cells / 500) * (0.7 + 0.5 * this.random());
    let best = Infinity, x = at.x, y = at.y;
    for (const b of entrant.design.blocks) {
      const px = b.x + b.w * (0.1 + 0.8 * this.random()), py = b.y + b.h * (0.1 + 0.8 * this.random()), crowded = this.holes.some((h) => Math.hypot(h.x - px, h.y - py) < (h.r + r) * 0.9);
      const d = Math.hypot(px - at.x, py - at.y) + this.random() * 4 + (crowded ? 8 : 0);
      if (d < best) { best = d; x = px; y = py; }
    }
    this.holes.push({ x, y, r, mended: 0 });
    const jag = Array.from({ length: 11 }, () => 0.68 + 0.5 * this.random());
    this.stamp(HOLE, x, y, r * 2.4, 255, (d, a) => {
      const u = ((a / 6.2832 + 1) % 1) * jag.length, i = Math.floor(u), edge = (jag[i] + (jag[(i + 1) % jag.length] - jag[i]) * (u - i)) / 2.4;
      return 255 * Math.max(0, 1 - (0.5 * d) / edge);
    });
    this.stamp(SOOT, x, y, r * 2.2, 220, (d, _, old) => old + 150 * (1 - d));
    return { x: (x - stats.centre.x) * CELL, y: (y - stats.centre.y) * CELL };
  }
  /** A living hull closes its holes, the oldest first, as its armour comes back. Call it every frame with the armour it has now. */
  mend(armour: number) {
    const [hole] = this.holes, grown = armour - this.armour;
    this.armour = armour;
    if (grown <= 0 || !hole) return;
    this.grown += (grown * this.most) / this.ship.stats.armour;
    // In a few steps, because the pixels are whole numbers.
    if (this.grown < 1 / MEND) return;
    this.grown = 0;
    const left = 1 - 1 / (MEND - hole.mended++), cx = (hole.x - this.x) * FINE, cy = (hole.y - this.y) * FINE, R = hole.r * 2.4 * FINE;
    for (let j = Math.max(0, Math.floor(cy - R)); j < Math.min(this.H, cy + R); j++) for (let i = Math.max(0, Math.floor(cx - R)); i < Math.min(this.W, cx + R); i++) if (Math.hypot(i + 0.5 - cx, j + 0.5 - cy) < R) {
      const o = (j * this.W + i) * 4;
      this.pixels[o + HOLE] *= left; this.pixels[o + SOOT] *= left;
    }
    if (hole.mended >= MEND) this.holes.shift();
    this.changed = true;
  }
  /** Sends changes to the graphics card, but not every frame. */
  send(dt: number) {
    if ((this.wait -= dt) > 0 || !this.changed) return;
    this.changed = false; this.wait = PAUSE;
    this.source.update();
  }
  destroy() { this.source.destroy(); }
}
