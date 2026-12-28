/** What each kind of damage leaves on the glass. All of it is thin and pale, because it lies in front of the game. */
import type { HurtBy } from '../../core/battle/types.ts';
import { seededRandom } from '../../core/geometry.ts';

type Pen = { g: CanvasRenderingContext2D; /** Half the size of the picture, in pixels. */ r: number; random: () => number };
const FULL = Math.PI * 2;

/** A line that wanders off from where it starts, thinner towards its end. */
function crack({ g, r, random }: Pen, x: number, y: number, way: number, long: number, colour: string, o: { wide?: number; bend?: number; steps?: number; fork?: number } = {}) {
  const { wide = 1.3, bend = 0.5, steps = 6, fork = 0 } = o;
  for (let i = 0; i < steps; i++) {
    const l = (long / steps) * (0.6 + 0.8 * random()), nx = x + Math.cos(way) * l, ny = y + Math.sin(way) * l;
    g.strokeStyle = `rgba(${colour},${0.75 * (1 - i / steps) + 0.12})`; g.lineWidth = Math.max(0.5, wide * (1 - i / steps));
    g.beginPath(); g.moveTo(x, y); g.lineTo(nx, ny); g.stroke();
    if (fork && random() < fork && long > r * 0.12) crack({ g, r, random }, nx, ny, way + (random() < 0.5 ? -1 : 1) * (0.4 + 0.5 * random()), long * 0.45, colour, { ...o, wide: wide * 0.6, steps: Math.max(3, steps - 2) });
    x = nx; y = ny; way += (random() - 0.5) * bend;
  }
}
function smudge({ g }: Pen, x: number, y: number, r: number, stops: readonly (readonly [number, string])[]) {
  const f = g.createRadialGradient(x, y, 0, x, y, r);
  for (const [at, c] of stops) f.addColorStop(at, `rgba(${c})`);
  g.fillStyle = f; g.fillRect(x - r, y - r, 2 * r, 2 * r);
}

const KINDS: Record<HurtBy, (p: Pen) => void> = {
  /** Shells and rockets: long scratches in one direction, a chip, and a singed edge. */
  fire(p) {
    const { r, random } = p, way = random() * FULL;
    smudge(p, 0, 0, r * 0.5, [[0, '16,10,6,.5'], [0.4, '88,48,22,.22'], [1, '88,48,22,0']]);
    for (let i = 0; i < 4; i++) crack(p, (random() - 0.5) * r * 0.5, (random() - 0.5) * r * 0.5, way + (random() - 0.5) * 0.35, r * (0.4 + 0.5 * random()), '238,216,190', { bend: 0.06, wide: 1.4 });
    for (let i = 0; i < 5; i++) crack(p, 0, 0, random() * FULL, r * (0.12 + 0.16 * random()), '255,226,190', { steps: 3 });
  },
  /** Lasers and lightning: a burn that branches like a tree. */
  electricity(p) {
    const { r, random } = p, way = random() * FULL;
    smudge(p, 0, 0, r * 0.22, [[0, '220,240,255,.3'], [1, '140,196,255,0']]);
    for (let i = 0; i < 4; i++) crack(p, 0, 0, way + (i * FULL) / 4 + (random() - 0.5) * 0.8, r * (0.55 + 0.35 * random()), '190,222,255', { bend: 1.1, steps: 9, fork: 0.5, wide: 1.1 });
  },
  /** Blind spots with an etched edge that ran down the glass. */
  acid(p) {
    const { g, r, random } = p;
    for (let i = 0; i < 9; i++) {
      const x = (random() - 0.5) * r * 1.1, y = (random() - 0.75) * r * 0.8, s = r * (0.05 + 0.13 * random() ** 2), run = random() < 0.5 ? r * (0.2 + 0.5 * random()) : 0;
      if (run) { const f = g.createLinearGradient(0, y, 0, y + run); f.addColorStop(0, 'rgba(172,206,120,.3)'); f.addColorStop(1, 'rgba(172,206,120,0)'); g.fillStyle = f; g.fillRect(x - s * 0.3, y, s * 0.6, run); }
      // Eaten away unevenly, so never a clean circle.
      const a1 = random() * FULL, a2 = random() * FULL, deep = 0.14 + 0.14 * random();
      g.beginPath();
      for (let k = 0; k <= 28; k++) { const a = (k * FULL) / 28, q = s * (1 + deep * Math.sin(a * 2 + a1) + deep * 0.7 * Math.sin(a * 5 + a2) + (random() - 0.5) * 0.12); g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q * 0.85); }
      g.fillStyle = 'rgba(160,196,110,.13)'; g.fill(); g.strokeStyle = 'rgba(206,230,160,.34)'; g.lineWidth = 1; g.stroke();
    }
  },
  /** Energy torpedoes: the glass melted and set again in waves. */
  plasma(p) {
    const { g, r, random } = p;
    smudge(p, 0, 0, r * 0.75, [[0, '200,160,255,.2'], [0.5, '150,100,230,.12'], [1, '150,100,230,0']]);
    for (let i = 1; i < 5; i++) {
      const wave = random() * FULL, from = random() * FULL, long = FULL * (0.35 + 0.4 * random()), R = r * i * 0.17;
      g.strokeStyle = `rgba(218,196,255,${0.5 - i * 0.08})`; g.lineWidth = 1.2; g.beginPath();
      for (let k = 0; k <= 40; k++) { const a = from + (long * k) / 40, q = R * (1 + 0.09 * Math.sin(a * 5 + wave)); g.lineTo(Math.cos(a) * q, Math.sin(a) * q); }
      g.stroke();
    }
  },
  /** Pulsars: thin arcs, one inside the other. */
  field(p) {
    const { g, r, random } = p, way = random() * FULL;
    for (let i = 0; i < 7; i++) { const a = way + (random() - 0.5) * 0.5, l = 0.4 + 0.6 * random(); g.strokeStyle = `rgba(226,232,236,${0.2 + 0.3 * random()})`; g.lineWidth = 1; g.beginPath(); g.arc(-Math.cos(way) * r, -Math.sin(way) * r, r * (0.7 + i * 0.15), a - l / 2, a + l / 2); g.stroke(); }
  },
  /** Running into something: the glass breaks, with rays and a web between them. */
  impact(p) {
    const { g, r, random } = p, rays = Array.from({ length: 9 }, (_, i) => ((i + random() * 0.7) * FULL) / 9);
    smudge(p, 0, 0, r * 0.12, [[0, '235,244,244,.5'], [1, '235,244,244,0']]);
    for (const a of rays) crack(p, 0, 0, a, r * (0.5 + 0.4 * random()), '226,238,238', { bend: 0.22, fork: 0.15, wide: 1.5 });
    for (const far of [0.16, 0.31]) rays.forEach((a, i) => { if (random() < 0.3) return; const b = rays[(i + 1) % rays.length], q = r * far * (0.85 + 0.3 * random()); g.strokeStyle = 'rgba(226,238,238,.32)'; g.lineWidth = 0.9; g.beginPath(); g.moveTo(Math.cos(a) * q, Math.sin(a) * q); g.lineTo(Math.cos(b) * q, Math.sin(b) * q); g.stroke(); });
  },
};

/** `size` in CSS pixels. The same seed gives the same picture. */
export function drawMark(by: HurtBy, size: number, seed: number): HTMLCanvasElement {
  const c = document.createElement('canvas'), dense = Math.min(2, devicePixelRatio || 1), g = c.getContext('2d')!;
  c.width = c.height = Math.round(size * dense);
  g.setTransform(dense, 0, 0, dense, (size * dense) / 2, (size * dense) / 2); g.lineCap = 'round';
  KINDS[by]({ g, r: size / 2, random: seededRandom(seed) });
  return c;
}
