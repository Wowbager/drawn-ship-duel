/** The background: a soft nebula, two layers of stars, and the line around the battlefield. */
import { Container, Graphics, Sprite, Texture, TilingSprite } from 'pixi.js';
import { seededRandom } from '../../core/geometry.ts';

const canvas = (w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d', { willReadFrequently: true })!]; };
/** Stars that repeat in every direction without a seam. */
function stars(size: number, count: number, biggest: number, seed: number, grain = 0): Texture {
  const [c, g] = canvas(size, size), random = seededRandom(seed);
  if (grain) {
    // Fine grain hides the steps between the dark colours of the nebula.
    const d = g.createImageData(size, size);
    for (let i = 0; i < d.data.length; i += 4) { d.data[i] = d.data[i + 1] = d.data[i + 2] = random() < 0.5 ? 0 : 255; d.data[i + 3] = random() * grain; }
    g.putImageData(d, 0, 0);
  }
  for (let i = 0; i < count; i++) {
    const x = random() * size, y = random() * size, r = 0.4 + random() ** 6 * biggest;
    g.globalAlpha = 0.2 + random() * 0.6; g.fillStyle = random() < 0.2 ? '#ffe6c8' : '#dcecff';
    for (const dx of [-size, 0, size]) for (const dy of [-size, 0, size]) { g.beginPath(); g.arc(x + dx, y + dy, r, 0, 7); g.fill(); }
  }
  return Texture.from(c, true);
}
/** Almost black, with old dust: cold on one side, rusty on the other. */
function nebula(): Texture {
  const w = 512, h = 320, [c, g] = canvas(w, h), random = seededRandom(7), f = g.createLinearGradient(0, 0, w, h * 0.4);
  for (const [at, colour] of [[0, '#0f1b20'], [0.5, '#090c0f'], [1, '#1c130f']] as const) f.addColorStop(at, colour);
  g.fillStyle = f; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 22; i++) {
    const x = random() * w, y = random() * h, r = 50 + random() * 110, q = g.createRadialGradient(x, y, 0, x, y, r);
    q.addColorStop(0, x < w * (0.3 + random() * 0.4) ? 'rgba(90,140,150,.05)' : 'rgba(170,110,70,.045)'); q.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = q; g.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  return Texture.from(c, true);
}

export class Space {
  readonly layer = new Container();
  /** Lies in the world, unlike the rest. */
  readonly edge = new Graphics();
  private sky = new Sprite(nebula());
  private far = new TilingSprite({ texture: stars(1024, 420, 0.8, 3, 5), width: 1, height: 1 });
  private near = new TilingSprite({ texture: stars(1024, 60, 1.6, 9), width: 1, height: 1 });
  private page = { w: 1, h: 1 };
  constructor() { this.layer.addChild(this.sky, this.far, this.near); }

  load(page: { w: number; h: number }) {
    const { w, h } = this.page = page, away = 400, k = 5;
    this.edge.clear();
    for (const [x, y, a, b] of [[-away, -away, w + 2 * away, away], [-away, h, w + 2 * away, away], [-away, 0, away, h], [w, 0, away, h]]) this.edge.rect(x, y, a, b);
    this.edge.fill({ color: 0x03060c, alpha: 0.45 });
    this.edge.rect(0, 0, w, h).stroke({ width: 0.08, color: 0x54717c, alpha: 0.25 });
    for (const [x, y, a, b] of [[0, 0, 1, 1], [w, 0, -1, 1], [w, h, -1, -1], [0, h, 1, -1]]) this.edge.moveTo(x + a * k, y).lineTo(x, y).lineTo(x, y + b * k);
    this.edge.stroke({ width: 0.16, color: 0x54717c, alpha: 0.55 });
  }
  /** The sky moves less than the ships do, so it looks far away. */
  draw(width: number, height: number, x: number, y: number) {
    const { w, h } = this.page;
    this.sky.width = width * 1.16; this.sky.height = height * 1.16;
    this.sky.position.set(-width * 0.16 * Math.min(1, Math.max(0, x / w)), -height * 0.16 * Math.min(1, Math.max(0, y / h)));
    for (const [t, k] of [[this.far, 1.2], [this.near, 3.2]] as const) { t.width = width; t.height = height; t.tilePosition.set(-x * k, -y * k); }
  }
  destroy() {
    for (const s of [this.sky, this.far, this.near]) { const t = s.texture; s.destroy(); t.destroy(true); }
    this.edge.destroy(); this.layer.destroy();
  }
}
