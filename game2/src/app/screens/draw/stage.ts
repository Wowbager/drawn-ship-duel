/** The moment the game is about: the player's own drawing turns into a ship, square by square, from the nose down. */
import { seededRandom } from '../../../core/geometry.ts';
import type { ShipDesign } from '../../../core/ship/design.ts';
import type { Coat } from '../../../view/hull/looks.ts';
import type { HullArt } from '../../../view/types.ts';
import { extent, hull } from '../../pieces.ts';
import type { Picture } from './work.ts';

/** Seconds. The pen line runs along the outline, then the squares turn. After that the living ship takes over. */
export const LENGTH = 2.1;
const TRACE = [0.15, 0.9], TURN = [0.7, 1.95], ONE = 0.34;
/** As the window behind the ship, and as the page in front of it. */
const DARK = '#0a1216', PAPER = '#bcc7c1', LINES = '#93a7a6';
const part = (t: number, [a, b]: number[]) => Math.max(0, Math.min(1, (t - a) / (b - a)));
const soft = (k: number) => k * k * (3 - 2 * k);

type Tile = { x: number; y: number; /** When it turns, from 0 to 1. */ at: number };
/** Where a ship of this size floats in a window of w by h, with room for its trail. */
export function floats(d: ShipDesign, w: number, h: number) { const e = extent(d); return { x: w / 2, y: h * 0.47, zoom: Math.min(56, (w * 0.78) / e.w, (h * 0.7) / e.h) }; }

export class Stage {
  readonly canvas = document.createElement('canvas');
  private design: ShipDesign; private at?: Picture; private photo: ImageBitmap | null; private art: HullArt;
  private box: { x0: number; y0: number; x1: number; y1: number };
  private k = 1; private ox = 0; private oy = 0;
  /** Same size as the canvas: before, and after. */
  private paper = document.createElement('canvas'); private ship = document.createElement('canvas');
  private tiles: Tile[] = [];

  constructor(design: ShipDesign, coat: Coat, photo: ImageBitmap | null, at?: Picture) {
    this.design = design; this.photo = at ? photo : null; this.at = at;
    this.art = hull(design, coat, 32);
    const e = extent(design);
    this.box = { x0: e.x - e.w / 2, y0: e.y - e.h / 2, x1: e.x + e.w / 2, y1: e.y + e.h / 2 };
  }

  /** Call when the canvas has got its place on the page or another size. */
  fit(): boolean {
    const c = this.canvas, dense = Math.min(2, devicePixelRatio || 1), W = Math.round(c.clientWidth * dense), H = Math.round(c.clientHeight * dense), { x0, y0, x1, y1 } = this.box;
    if (!W || !H) return false;
    for (const l of [c, this.paper, this.ship]) { l.width = W; l.height = H; }
    const place = floats(this.design, W / dense, H / dense);
    this.k = place.zoom * dense; this.ox = place.x * dense - ((x0 + x1) / 2) * this.k; this.oy = place.y * dense - ((y0 + y1) / 2) * this.k;
    this.drawPaper(W, H); this.drawShip(W, H); this.cut(W, H);
    return true;
  }

  private drawPaper(W: number, H: number) {
    const g = this.paper.getContext('2d')!, { k, ox, oy, photo, at } = this;
    g.fillStyle = PAPER; g.fillRect(0, 0, W, H);
    g.strokeStyle = LINES; g.lineWidth = Math.max(1, k * 0.03); g.beginPath();
    for (let x = ox % k; x < W; x += k) { g.moveTo(x, 0); g.lineTo(x, H); }
    for (let y = oy % k; y < H; y += k) { g.moveTo(0, y); g.lineTo(W, y); }
    g.stroke();
    if (photo && at) { g.drawImage(photo, ox + at.x * k, oy + at.y * k, at.w * k, at.h * k); return; }
    // No photo came along: draw the lines ourselves.
    g.strokeStyle = '#26343a'; g.lineWidth = k * 0.1; g.stroke(this.outline());
    for (const b of this.design.blocks) g.strokeRect(ox + b.x * k, oy + b.y * k, b.w * k, b.h * k);
  }
  private drawShip(W: number, H: number) {
    const g = this.ship.getContext('2d')!, { k, ox, oy, art } = this;
    g.fillStyle = DARK; g.fillRect(0, 0, W, H);
    g.imageSmoothingQuality = 'high';
    g.drawImage(art.canvas, ox + art.x * k, oy + art.y * k, (art.canvas.width / art.scale) * k, (art.canvas.height / art.scale) * k);
  }
  /** Every square on show turns at its own moment: those of the ship from nose to tail, the bare paper a little later. */
  private cut(W: number, H: number) {
    const { k, ox, oy, box } = this, random = seededRandom(7), high = box.y1 - box.y0 || 1;
    this.tiles = [];
    for (let j = Math.floor(-oy / k); j * k + oy < H; j++) for (let i = Math.floor(-ox / k); i * k + ox < W; i++) {
      const inside = i + 1 > box.x0 && i < box.x1 && j + 1 > box.y0 && j < box.y1, down = Math.max(0, Math.min(1, (j - box.y0) / high));
      this.tiles.push({ x: i, y: j, at: Math.min(1, down * 0.72 + random() * 0.14 + (inside ? 0 : 0.14)) });
    }
  }
  private outline(): Path2D {
    const p = new Path2D(), { k, ox, oy } = this;
    for (const o of this.design.hull) { o.forEach(([x, y], i) => (i ? p.lineTo(ox + x * k, oy + y * k) : p.moveTo(ox + x * k, oy + y * k))); p.closePath(); }
    return p;
  }

  /** Paints the moment `t`, in seconds. From LENGTH on, the finished ship. */
  paint(t: number) {
    const c = this.canvas, g = c.getContext('2d')!, { k, ox, oy } = this, W = c.width, H = c.height;
    if (!W || !H) return;
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    if (t >= TURN[1]) { g.drawImage(this.ship, 0, 0); return; }
    g.drawImage(this.paper, 0, 0);
    const span = TURN[1] - TURN[0] - ONE;
    if (t > TURN[0]) for (const q of this.tiles) {
      const p = part(t - TURN[0] - q.at * span, [0, ONE]);
      if (!p) continue;
      // Whole pixels, so that no lines show between squares that have turned.
      const x = Math.round(ox + q.x * k), y = Math.round(oy + q.y * k), w = Math.round(ox + (q.x + 1) * k) - x, h = Math.round(oy + (q.y + 1) * k) - y;
      const sx = Math.max(0, x), sy = Math.max(0, y), sw = Math.min(W, x + w) - sx, sh = Math.min(H, y + h) - sy;
      if (sw <= 0 || sh <= 0) continue;
      // Turns over like a card: narrow, then the other side.
      const wide = Math.abs(1 - 2 * soft(p)), left = sx + sw / 2 - (sw * wide) / 2;
      g.fillStyle = DARK; g.fillRect(sx, sy, sw, sh);
      if (p < 0.5) g.drawImage(this.paper, sx, sy, sw, sh, left, sy, sw * wide, sh);
      else {
        g.drawImage(this.ship, sx, sy, sw, sh, left, sy, sw * wide, sh);
        // Fresh metal is still hot.
        g.globalCompositeOperation = 'lighter'; g.globalAlpha = 1 - p;
        g.drawImage(this.ship, sx, sy, sw, sh, left, sy, sw * wide, sh);
        g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
      }
    }
    this.trace(g, t);
  }
  /** A hot line runs along the drawn outline once more. */
  private trace(g: CanvasRenderingContext2D, t: number) {
    const run = soft(part(t, TRACE)), fade = 1 - part(t, [TURN[0] + 0.3, TURN[1] - 0.2]), { k } = this;
    if (!run || !fade) return;
    const long = Math.max(...this.design.hull.map((o) => o.reduce((n, p, i) => { const q = o[(i + 1) % o.length]; return n + Math.hypot(p[0] - q[0], p[1] - q[1]); }, 0))) * k;
    g.save();
    g.globalAlpha = fade; g.lineJoin = g.lineCap = 'round'; g.setLineDash([long * run, long * 2]);
    g.strokeStyle = '#e6a15c'; g.lineWidth = k * 0.2;
    g.stroke(this.outline());
    g.restore();
  }
}
