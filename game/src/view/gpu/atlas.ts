/** All small pictures of the battle on one texture, so that everything that flies can be drawn in one go. Made once per view. */
import { Texture } from 'pixi.js';
import type { TeamId } from '../../core/battle/types.ts';
import type { Material } from '../../core/ship/weapons.ts';
import { css, MATERIALS, SIDES } from '../palette.ts';

/** A piece of the atlas: left, top, right, bottom from 0 to 1. */
export type Region = readonly [u0: number, v0: number, u1: number, v1: number];
export type Atlas = {
  texture: Texture;
  /** Round and white: a light, a smoke puff, a thin ring, a filled disc with a soft border. */
  glow: Region; puff: Region; ring: Region; disc: Region;
  /** Across a line: a clean core and a soft glow. */
  core: Region; soft: Region;
  /** The tail of a shot, getting stronger and wider towards its front on the right. */
  tail: Region;
  /** The hot front of a shot, three times as long as wide. */
  head: Region;
  /** In colour, pointing right: the owner's band and a tip that says what it carries. */
  rocket: Record<TeamId, Record<Material, Region>>;
  /** Engine fire, hot end on the left. */
  flame: Region;
  /** Pointers, in white with a dark edge. */
  arrow: Region; chevron: Region;
};
const SIZE = 1024;
/** Empty pixels between pictures, so that they don't run into each other when drawn small. */
const GAP = 14;
/** World size of the picture of a rocket of length 1, and where in it the tail end lies (0 to 1). */
export const ROCKET = { w: 2.5, h: 0.8, tail: 0.2 };

type G = CanvasRenderingContext2D;
const white = (a: number) => `rgba(255,255,255,${a})`;
const round = (g: G, w: number, h: number, stops: [number, number][]) => {
  const f = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.min(w, h) / 2);
  for (const [at, a] of stops) f.addColorStop(at, white(a));
  g.fillStyle = f; g.fillRect(0, 0, w, h);
};
const line = (g: G, x0: number, x1: number, y: number, width: number, style: string) => { g.strokeStyle = style; g.lineWidth = width; g.lineCap = 'round'; g.beginPath(); g.moveTo(x0, y); g.lineTo(x1, y); g.stroke(); };
/** Bright in the middle, falling off like real light. */
export const GLOW: [number, number][] = [[0, 1], [0.15, 0.85], [0.4, 0.28], [0.7, 0.07], [1, 0]];

/** Dark body, a band in the owner's colour, and a tip that says what it carries. */
const rocket = (band: number, tip: number) => (g: G, w: number, h: number) => {
  const k = w / ROCKET.w, tail = ROCKET.tail * w, y = h / 2;
  line(g, tail, tail + 1.5 * k, y, 0.46 * k, '#2a2a2e');
  line(g, tail, tail + 1.5 * k, y, 0.3 * k, css(band));
  line(g, tail + 1.42 * k, tail + 1.52 * k, y, 0.3 * k, css(tip));
  line(g, tail - 0.02 * k, tail + 0.12 * k, y, 0.3 * k, '#2a2a2e');
};
const across = (profile: (t: number) => number) => (g: G, w: number, h: number) => { for (let y = 0; y < h; y++) { g.fillStyle = white(profile(Math.abs((y + 0.5) / h - 0.5) * 2)); g.fillRect(0, y, w, 1); } };
const pointer = (points: number[][]) => (g: G, w: number, h: number) => {
  g.beginPath(); points.forEach(([x, y], i) => (i ? g.lineTo(x * w, y * h) : g.moveTo(x * w, y * h))); g.closePath();
  g.lineJoin = 'round'; g.lineWidth = w * 0.12; g.strokeStyle = '#0a1420'; g.stroke(); g.fillStyle = '#fff'; g.fill();
};

export function makeAtlas(): Atlas {
  const c = document.createElement('canvas');
  c.width = c.height = SIZE;
  const g = c.getContext('2d')!;
  let x = 0, y = 0, row = 0;
  const put = (w: number, h: number, draw: (g: G, w: number, h: number) => void): Region => {
    if (x + w + GAP > SIZE) { x = 0; y += row + GAP; row = 0; }
    const at = [x + GAP / 2, y + GAP / 2];
    g.save(); g.translate(at[0], at[1]); g.beginPath(); g.rect(0, 0, w, h); g.clip(); draw(g, w, h); g.restore();
    x += w + GAP; row = Math.max(row, h);
    // Half a pixel in, so that neighbours never bleed.
    return [(at[0] + 0.5) / SIZE, (at[1] + 0.5) / SIZE, (at[0] + w - 0.5) / SIZE, (at[1] + h - 0.5) / SIZE];
  };
  const rockets = (team: TeamId): Record<Material, Region> => {
    const one = (tip: number) => put(160, 51, rocket(SIDES[team].band, tip));
    return { fire: one(0xd8b48c), electricity: one(MATERIALS.electricity.glow), acid: one(MATERIALS.acid.glow), field: one(SIDES[team].field) };
  };
  const atlas = {
    disc: put(256, 256, (q, w, h) => round(q, w, h, [[0, 0.8], [0.8, 0.6], [0.95, 0.55], [1, 0]])),
    ring: put(256, 256, (q, w, h) => round(q, w, h, [[0, 0], [0.7, 0], [0.84, 0.18], [0.93, 1], [0.96, 0.8], [1, 0]])),
    glow: put(128, 128, (q, w, h) => round(q, w, h, GLOW)),
    puff: put(128, 128, (q, w, h) => round(q, w, h, [[0, 1], [0.35, 0.72], [0.7, 0.24], [1, 0]])),
    core: put(128, 32, across((t) => Math.min(1, Math.max(0, (1 - t) * 3)))),
    soft: put(128, 64, across((t) => (1 - t) ** 2)),
    tail: put(256, 48, (q, w, h) => { q.globalCompositeOperation = 'lighter'; for (let i = 0; i < 5; i++) line(q, h / 2 + (w - h) * (i / 5), w - h / 2, h / 2, h * (0.42 + 0.14 * i), white(0.2)); }),
    head: put(96, 32, (q, w, h) => line(q, h / 2, w - h / 2, h / 2, h - 2, white(1))),
    rocket: { 0: rockets(0), 1: rockets(1) },
    flame: put(256, 64, (q, w, h) => {
      for (const [wide, long, a] of [[1, 1, 0.35], [0.7, 0.72, 0.5], [0.4, 0.45, 0.8]]) {
        const f = q.createLinearGradient(0, 0, w * long, 0);
        f.addColorStop(0, white(a)); f.addColorStop(0.25, white(a * 0.7)); f.addColorStop(1, white(0));
        q.fillStyle = f; q.beginPath(); q.moveTo(0, h / 2 - (h / 2) * wide * 0.8); q.quadraticCurveTo(w * long * 0.4, h / 2 - (h / 2) * wide * 0.9, w * long, h / 2); q.quadraticCurveTo(w * long * 0.4, h / 2 + (h / 2) * wide * 0.9, 0, h / 2 + (h / 2) * wide * 0.8); q.fill();
      }
    }),
    arrow: put(64, 64, pointer([[0.9, 0.5], [0.2, 0.84], [0.36, 0.5], [0.2, 0.16]])), chevron: put(64, 64, pointer([[0.88, 0.5], [0.3, 0.9], [0.46, 0.5], [0.3, 0.1]])),
  };
  const texture = Texture.from(c, true);
  texture.source.autoGenerateMipmaps = true;
  texture.source.scaleMode = 'linear';
  return { texture, ...atlas };
}
