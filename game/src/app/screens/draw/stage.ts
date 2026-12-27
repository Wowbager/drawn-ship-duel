/** The moment the game is about: the player's own drawing turns into a ship, square by square, from the nose down. */
import { seededRandom } from '../../../core/geometry.ts';
import type { ShipDesign } from '../../../core/ship/design.ts';
import { renderHull } from '../../../view/hull/index.ts';
import type { HullArt } from '../../../view/types.ts';
import type { Picture } from './work.ts';

/** Seconds. The pen line runs along the outline, then the squares turn, then the engines light up. */
export const LENGTH = 2.4;
const TRACE = [0.15, 0.9], TURN = [0.7, 1.85], ONE = 0.34, LIGHT = [1.9, 2.4], ROOM = 2.2;
const part = (t: number, [a, b]: number[]) => Math.max(0, Math.min(1, (t - a) / (b - a)));
const soft = (k: number) => k * k * (3 - 2 * k);

type Tile = { x: number; y: number; /** When it turns, from 0 to 1. */ at: number };

export class Stage {
  readonly canvas = document.createElement('canvas');
  private design: ShipDesign; private at?: Picture; private photo: ImageBitmap | null; private art: HullArt;
  private box: { x0: number; y0: number; x1: number; y1: number };
  private k = 1; private ox = 0; private oy = 0;
  /** Same size as the canvas: before, after, and the ship alone. */
  private paper = document.createElement('canvas'); private space = document.createElement('canvas'); private ship = document.createElement('canvas');
  private tiles: Tile[] = [];

  constructor(design: ShipDesign, photo: ImageBitmap | null, at?: Picture) {
    this.design = design; this.photo = at ? photo : null; this.at = at;
    this.art = renderHull(design, 'blue', { scale: 24 });
    const p = design.hull.flat(), xs = p.map((v) => v[0]), ys = p.map((v) => v[1]);
    this.box = { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
  }

  /** Call when the canvas has got its place on the page or another size. */
  fit(): boolean {
    const c = this.canvas, dense = Math.min(2, devicePixelRatio), W = Math.round(c.clientWidth * dense), H = Math.round(c.clientHeight * dense), { x0, y0, x1, y1 } = this.box;
    if (!W || !H) return false;
    for (const l of [c, this.paper, this.space, this.ship]) { l.width = W; l.height = H; }
    this.k = Math.min(W / (x1 - x0 + 2 * ROOM), H / (y1 - y0 + 2 * ROOM));
    this.ox = W / 2 - ((x0 + x1) / 2) * this.k; this.oy = H / 2 - ((y0 + y1) / 2) * this.k;
    this.drawPaper(W, H); this.drawSpace(W, H); this.drawShip();
    this.cut(W, H);
    return true;
  }

  private drawPaper(W: number, H: number) {
    const g = this.paper.getContext('2d')!, { k, ox, oy, photo, at } = this;
    g.fillStyle = '#ece7da'; g.fillRect(0, 0, W, H);
    g.strokeStyle = '#c9cbcb'; g.lineWidth = Math.max(1, k * 0.04); g.beginPath();
    for (let x = ox % k; x < W; x += k) { g.moveTo(x, 0); g.lineTo(x, H); }
    for (let y = oy % k; y < H; y += k) { g.moveTo(0, y); g.lineTo(W, y); }
    g.stroke();
    if (photo && at) {
      g.shadowColor = '#0006'; g.shadowBlur = k * 0.5;
      g.drawImage(photo, ox + at.x * k, oy + at.y * k, at.w * k, at.h * k);
      g.shadowColor = 'transparent';
      return;
    }
    // No photo came along: draw the lines ourselves.
    g.strokeStyle = '#1f3fa8'; g.lineWidth = k * 0.1; g.stroke(this.outline());
    for (const b of this.design.blocks) g.strokeRect(ox + b.x * k, oy + b.y * k, b.w * k, b.h * k);
  }
  private drawSpace(W: number, H: number) {
    const g = this.space.getContext('2d')!, r = Math.hypot(W, H) / 2, sky = g.createRadialGradient(W / 2, H * 0.45, 0, W / 2, H / 2, r), random = seededRandom(11);
    sky.addColorStop(0, '#24405a'); sky.addColorStop(0.55, '#182a44'); sky.addColorStop(1, '#0c1426');
    g.fillStyle = sky; g.fillRect(0, 0, W, H);
    for (let i = 0; i < (W * H) / 2600; i++) { const s = random() > 0.93 ? 2.4 : 1.2; g.fillStyle = `rgba(225,238,255,${0.12 + random() * 0.55})`; g.fillRect(random() * W, random() * H, s, s); }
  }
  private drawShip() {
    const g = this.ship.getContext('2d')!, { k, ox, oy, art } = this;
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
    if (t >= TURN[1] + 0.05) { g.drawImage(this.space, 0, 0); g.drawImage(this.ship, 0, 0); }
    else {
      g.drawImage(this.paper, 0, 0);
      const turning = t > TURN[0], span = TURN[1] - TURN[0] - ONE;
      if (turning) for (const q of this.tiles) {
        const p = part(t - TURN[0] - q.at * span, [0, ONE]);
        if (!p) continue;
        // Whole pixels, so that no lines show between squares that have turned.
        const x = Math.round(ox + q.x * k), y = Math.round(oy + q.y * k), w = Math.round(ox + (q.x + 1) * k) - x, h = Math.round(oy + (q.y + 1) * k) - y;
        const sx = Math.max(0, x), sy = Math.max(0, y), sw = Math.min(W, x + w) - sx, sh = Math.min(H, y + h) - sy;
        if (sw <= 0 || sh <= 0) continue;
        // Turns over like a card: narrow, then the other side.
        const wide = Math.abs(1 - 2 * soft(p)), mid = sx + sw / 2;
        g.drawImage(this.space, sx, sy, sw, sh, sx, sy, sw, sh);
        if (p < 0.5) g.drawImage(this.paper, sx, sy, sw, sh, mid - (sw * wide) / 2, sy, sw * wide, sh);
        else {
          g.drawImage(this.ship, sx, sy, sw, sh, mid - (sw * wide) / 2, sy, sw * wide, sh);
          // Fresh metal is still hot.
          g.globalCompositeOperation = 'lighter'; g.globalAlpha = 1 - p;
          g.drawImage(this.ship, sx, sy, sw, sh, mid - (sw * wide) / 2, sy, sw * wide, sh);
          g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
        }
      }
    }
    this.trace(g, t);
    this.engines(g, soft(part(t, LIGHT)));
  }
  /** A bright pen runs along the drawn outline once more. */
  private trace(g: CanvasRenderingContext2D, t: number) {
    const run = soft(part(t, TRACE)), fade = 1 - part(t, [TURN[0] + 0.3, TURN[1] - 0.2]), { k } = this;
    if (!run || !fade) return;
    const long = Math.max(...this.design.hull.map((o) => o.reduce((n, p, i) => { const q = o[(i + 1) % o.length]; return n + Math.hypot(p[0] - q[0], p[1] - q[1]); }, 0))) * k;
    g.save();
    g.globalAlpha = fade; g.lineJoin = g.lineCap = 'round'; g.setLineDash([long * run, long * 2]);
    g.shadowColor = '#4f8cff'; g.shadowBlur = k * 0.6; g.strokeStyle = '#2f62e0'; g.lineWidth = k * 0.2;
    g.stroke(this.outline());
    g.restore();
  }
  private engines(g: CanvasRenderingContext2D, on: number) {
    if (!on) return;
    const { k, ox, oy, design } = this;
    g.save(); g.globalCompositeOperation = 'lighter';
    for (const b of design.blocks) {
      if (b.symbol !== 'engine') continue;
      // Only engines at the back of the ship have room for a flame.
      if (design.blocks.some((o) => o !== b && o.y >= b.y + b.h && o.x < b.x + b.w && b.x < o.x + o.w)) continue;
      const x = ox + (b.x + b.w / 2) * k, y = oy + (b.y + b.h) * k, w = b.w * k * 0.42, h = Math.min(3, 0.8 + b.w * b.h * 0.25) * k * on, glow = g.createRadialGradient(0, 0, 0, 0, 0, 1);
      glow.addColorStop(0, `rgba(190,225,255,${0.75 * on})`); glow.addColorStop(0.4, `rgba(90,160,255,${0.32 * on})`); glow.addColorStop(1, 'rgba(60,110,255,0)');
      g.save(); g.translate(x, y); g.scale(w, h); g.fillStyle = glow; g.fillRect(-1, -0.12, 2, 1.12); g.restore();
    }
    g.restore();
  }
}
