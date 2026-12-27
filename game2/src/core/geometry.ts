/** Plane geometry and a seeded random generator. Angles are radians, 0 up the page, clockwise. */
export type Vec = { x: number; y: number };
export type Poly = Vec[];

export const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** Signed smallest difference between two angles. */
export function angleDiff(from: number, to: number): number {
  const d = (to - from) % (2 * Math.PI);
  return d > Math.PI ? d - 2 * Math.PI : d < -Math.PI ? d + 2 * Math.PI : d;
}

export function polyArea(p: Poly): number {
  let sum = 0;
  for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; sum += a.x * b.y - b.x * a.y; }
  return Math.abs(sum) / 2;
}

export function insidePoly(p: Poly, x: number, y: number): boolean {
  let inside = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const a = p[i], b = p[j];
    if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

/** Distance from a point to a filled polygon; 0 when inside. */
export function distToPoly(p: Poly, x: number, y: number): number {
  if (insidePoly(p, x, y)) return 0;
  let best = Infinity;
  for (let i = 0; i < p.length; i++) {
    const a = p[i], b = p[(i + 1) % p.length], dx = b.x - a.x, dy = b.y - a.y;
    const t = clamp(((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1), 0, 1);
    best = Math.min(best, Math.hypot(a.x + t * dx - x, a.y + t * dy - y));
  }
  return best;
}

/** How far along the segment from a to b it first meets the polygon (0 to 1), or null. */
export function rayHit(p: Poly, a: Vec, b: Vec): number | null {
  if (insidePoly(p, a.x, a.y)) return 0;
  const rx = b.x - a.x, ry = b.y - a.y;
  let best: number | null = null;
  for (let i = 0; i < p.length; i++) {
    const c = p[i], d = p[(i + 1) % p.length], sx = d.x - c.x, sy = d.y - c.y, det = rx * sy - ry * sx;
    if (!det) continue;
    const t = ((c.x - a.x) * sy - (c.y - a.y) * sx) / det, u = ((c.x - a.x) * ry - (c.y - a.y) * rx) / det;
    if (t >= 0 && t <= 1 && u >= 0 && u <= 1 && (best === null || t < best)) best = t;
  }
  return best;
}

/** The same seed always gives the same numbers, so a fight can be replayed exactly. */
export function seededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
