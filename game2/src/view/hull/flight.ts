/** Finished ships on a plain canvas, with glowing engines and fading trails: for every screen except the battle, which has its own picture. */
import type { TeamId } from '../../core/battle/types.ts';
import type { HullArt } from '../types.ts';
import { LAMPS } from './looks.ts';
import { brightness, FAINT, LAYERS, LIFE, wider, widthAt } from './trail.ts';

export type Actor = {
  /** Trails belong to a key, so a ship keeps its own while it moves about. */
  key: string;
  art: HullArt;
  /** The place on the paper that stands at x, y on the canvas; the angle turns around it. */
  middle: readonly [number, number];
  x: number; y: number; angle: number;
  /** Canvas pixels per square of the drawing. */
  zoom: number;
  /** How hard the engines burn, from 0 to 1. */
  push: number;
  alpha?: number;
  side?: TeamId;
  /** Where trails drift in pixels per second, for a ship that seems to fly but stays in its place. */
  drift?: readonly [number, number];
};
type Trail = { points: { x: number; y: number; age: number; push: number }[]; width: number; side: TeamId; wait: number; covered?: true };
/** Seconds between two points of a trail, and how many pixels further than which it is cut because the ship jumped. */
const EVERY = 1 / 30, JUMP = 80;

const colour = (side: TeamId, a: number) => `rgba(${LAMPS[side].join()},${a})`;
/** The engines at the back, as seen on the canvas. */
const engines = (a: Actor) => a.art.exhausts.filter((e) => !e.way).map((e) => {
  const x = (e.x - a.middle[0]) * a.zoom, y = (e.y - a.middle[1]) * a.zoom, c = Math.cos(a.angle), s = Math.sin(a.angle);
  return { x: a.x + x * c - y * s, y: a.y + x * s + y * c, width: e.width * a.zoom, covered: e.covered };
});
const GLOW = 128, glows: Partial<Record<TeamId, HTMLCanvasElement>> = {};
/** The light of an engine at full strength. Made once, because gradients are slow to make for every engine in every picture. */
function lightOf(side: TeamId): HTMLCanvasElement {
  const c = document.createElement('canvas'), r = GLOW / 2;
  c.width = c.height = GLOW;
  const g = c.getContext('2d')!, f = g.createRadialGradient(r, r, 0, r, r, r);
  f.addColorStop(0, 'rgba(255,255,255,1)'); f.addColorStop(0.22, colour(side, 0.85)); f.addColorStop(1, colour(side, 0));
  g.fillStyle = f; g.fillRect(0, 0, GLOW, GLOW);
  return c;
}
function glow(g: CanvasRenderingContext2D, x: number, y: number, r: number, side: TeamId, strength: number) { g.globalAlpha = strength; g.drawImage((glows[side] ??= lightOf(side)), x - r, y - r, 2 * r, 2 * r); g.globalAlpha = 1; }

export class Flight {
  private trails = new Map<string, Trail>();

  clear() { this.trails.clear(); }
  step(dt: number, actors: readonly Actor[]) {
    const used = new Set<string>();
    for (const a of actors) if (a.push > 0) engines(a).forEach((e, i) => {
      const key = `${a.key}/${i}`, t = this.trails.get(key) ?? { points: [], width: 0, side: 0, wait: 0 }, [dx, dy] = a.drift ?? [0, 0];
      used.add(key); this.trails.set(key, t);
      for (const p of t.points) { p.x += dx * dt; p.y += dy * dt; p.age += dt; }
      t.width = e.width * wider(a.art.power); t.side = a.side ?? 0; t.covered = e.covered;
      // The front follows the engine; behind it a point stays now and then.
      if ((t.wait -= dt) <= 1e-6 || t.points.length < 2) { t.wait = EVERY; t.points.unshift({ x: e.x, y: e.y, age: 0, push: a.push }); } else Object.assign(t.points[0], { x: e.x, y: e.y, age: 0, push: a.push });
      while (t.points[t.points.length - 1].age > LIFE) t.points.pop();
    });
    for (const k of this.trails.keys()) if (!used.has(k)) this.trails.delete(k);
  }
  /** Draws over what is on the canvas. */
  paint(g: CanvasRenderingContext2D, actors: readonly Actor[]) {
    g.save();
    g.globalCompositeOperation = 'lighter'; g.lineCap = 'butt';
    for (const { points: p, width, side, covered } of this.trails.values()) { g.strokeStyle = colour(side, 1); for (let i = 1; i < p.length; i++) {
      const left = 1 - p[i].age / LIFE;
      if (left <= 0 || Math.hypot(p[i].x - p[i - 1].x, p[i].y - p[i - 1].y) > JUMP) continue;
      for (const [size, strength] of LAYERS) {
        g.globalAlpha = strength * left * left * brightness(p[i].push, 0.4, covered); g.lineWidth = Math.max(0.6, width * widthAt(size, p[i].age));
        g.beginPath(); g.moveTo(p[i - 1].x, p[i - 1].y); g.lineTo(p[i].x, p[i].y); g.stroke();
      }
    } }
    g.globalAlpha = 1;
    for (const a of actors) {
      const hot = a.push * (1 + 0.3 * a.art.power), side = a.side ?? 0, lit = a.push > 0 ? engines(a) : [], k = a.zoom / a.art.scale;
      for (const e of lit) glow(g, e.x, e.y, e.width * (1.1 + 0.7 * hot), side, e.covered ? FAINT * a.push : Math.min(1, 0.55 + 0.4 * hot));
      g.save();
      g.globalCompositeOperation = 'source-over'; g.globalAlpha = a.alpha ?? 1;
      g.translate(a.x, a.y); g.rotate(a.angle);
      g.drawImage(a.art.canvas, (a.art.x - a.middle[0]) * a.zoom, (a.art.y - a.middle[1]) * a.zoom, a.art.canvas.width * k, a.art.canvas.height * k);
      g.restore();
      for (const e of lit) if (!e.covered) glow(g, e.x, e.y, e.width * (0.55 + 0.12 * a.art.power), side, Math.min(1, 0.5 + 0.4 * hot));
    }
    g.restore();
  }
}
