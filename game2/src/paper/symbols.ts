/** The shape of every symbol. Each is drawn once, whatever the size of its box, and never squashed until it reads as something else. */
import { SHAPES, type SymbolId } from '../core/ship/design.ts';

/** One pen stroke in paper squares, from the top-left corner of the box. Curves are drawn through their points, the rest has corners. */
export type Line = { points: [x: number, y: number][]; curve?: boolean; dot?: boolean };

type Pt = [number, number];
const round = (cx: number, cy: number, rx: number, ry = rx): Line => {
  const n = 14, points = Array.from({ length: n + 1 }, (_, i): Pt => [cx + Math.sin((i / n) * 2 * Math.PI) * rx, cy - Math.cos((i / n) * 2 * Math.PI) * ry]);
  return { points, curve: true };
};

/** An arrow that runs round, open at the top. */
function turning(x: number, y: number, size: number): Line[] {
  const rad = Math.PI / 180, r = 0.27 * size, at = (deg: number, from: Pt = [x, y], by = r): Pt => [from[0] + by * Math.cos(deg * rad), from[1] + by * Math.sin(deg * rad)], n = 14, end = at(-76);
  // Anticlockwise from the upper left, round the bottom, to the upper right.
  return [{ points: Array.from({ length: n + 1 }, (_, i) => at(-132 - (304 * i) / n)), curve: true }, { points: [at(-38, end, 0.2 * size), end, at(56, end, 0.2 * size)] }];
}

/** The strokes of a symbol in a box of w by h squares. */
export function symbolIn(s: SymbolId, w: number, h: number): Line[] {
  const small = Math.min(w, h), cx = w / 2, cy = h / 2;
  /** Fills the box. */
  const wide = (pts: Pt[], curve = false): Line => ({ points: pts.map(([u, v]) => [u * w, v * h]), curve });
  /** Keeps its proportions, in the middle of the box; long boxes may stretch it by half. */
  const fw = Math.min(w, small * 1.5), fh = Math.min(h, small * 1.5);
  const even = (pts: Pt[], curve = false): Line => ({ points: pts.map(([u, v]) => [cx + (u - 0.5) * fw, cy + (v - 0.5) * fh]), curve });
  const box = (a: number, b: number) => wide([[a, a], [b, a], [b, b], [a, b], [a, a]]);
  const diamond = (r: number) => wide([[0.5, 0.5 - r], [0.5 + r, 0.5], [0.5, 0.5 + r], [0.5 - r, 0.5], [0.5, 0.5 - r]]);
  const dot = (x: number, y: number): Line => ({ ...round(x, y, small * 0.05), dot: true });
  /** Arrow heads keep their size, so a long arrow is a longer line and not a sharper point. */
  const arrow = (heads: number): Line[] => {
    const half = Math.min(w * 0.27, small * 0.36), drop = small * (heads > 1 ? 0.24 : 0.3), top = Math.max(h * 0.12, h * 0.16 - small * 0.02), gap = small * 0.25;
    return [{ points: [[cx, h - Math.min(h * 0.14, small * 0.2)], [cx, top]] }, ...Array.from({ length: heads }, (_, i): Line => ({ points: [[cx - half, top + drop + i * gap], [cx, top + i * gap], [cx + half, top + drop + i * gap]] }))];
  };
  switch (s) {
    // Just the box.
    case 'empty': return [];
    case 'cannon': return [wide([[0.25, 0.2], [0.25, 0.8], [0.75, 0.8], [0.75, 0.2]]), dot(cx, cy)];
    case 'laser': { const base = h - small * 0.22, half = Math.min(w * 0.29, small * 0.4); return [{ points: [[cx, h * 0.18], [cx, base]] }, { points: [[cx - half, base], [cx + half, base]] }]; }
    case 'rocket': return arrow(2);
    case 'missile': return arrow(1);
    case 'area': return [round(cx, cy, fw * 0.32, fh * 0.32), dot(cx, cy)];

    // A fork with a dot between its arms: shots that spread.
    case 'shotgun': return [wide([[0.5, 0.84], [0.5, 0.53]]), wide([[0.17, 0.15], [0.5, 0.53], [0.83, 0.15]]), dot(cx, h * 0.22)];
    // A ring on a stick.
    case 'torpedo': { const r = small * 0.27, y = h * 0.13 + r; return [round(cx, y, r), { points: [[cx, y + r], [cx, h - Math.min(h * 0.14, small * 0.2)]] }]; }

    case 'reactor': return [box(0.22, 0.78)];
    case 'antimatter': {
      // One ring in the middle and one in each arm of the plus. In any other box they sit closer.
      const r = small * 0.065, d = Math.min(w, h) / 3, arms: Pt[] = [[0, -1], [1, 0], [0, 1], [-1, 0]];
      return [round(cx, cy, r), ...arms.flatMap(([i, j]): Line[] => [round(cx + i * d, cy + j * d, r), { points: [[cx + i * r * 1.1, cy + j * r * 1.1], [cx + i * (d - r * 1.1), cy + j * (d - r * 1.1)]] }])];
    }
    case 'tank': return [wide([[0.32, 0.2], [0.32, 0.8]]), wide([[0.68, 0.2], [0.68, 0.8]])];
    case 'armouredTank': return [wide([[0.18, 0.18], [0.18, 0.82]]), wide([[0.82, 0.18], [0.82, 0.82]]), diamond(0.24)];
    case 'armour': return [diamond(0.35)];
    case 'reactiveArmour': return [diamond(0.38), box(0.37, 0.63)];
    case 'energyShield': return [box(0.17, 0.83), diamond(0.25)];
    case 'shieldGenerator': return [0.27, 0.73].flatMap((u) => [0.27, 0.73].map((v) => round(u * w, v * h, small * 0.13)));
    case 'engine': return [wide([[0.25, 0.8], [0.25, 0.22], [0.75, 0.22], [0.75, 0.8]])];
    case 'reloader': return turning(cx, cy + small * 0.04, small);
    case 'amplifier': return [0, 1, 2, 3].map((i) => { const t = (i * Math.PI) / 4, x = Math.cos(t) * 0.29, y = Math.sin(t) * 0.29; return even([[0.5 - x, 0.5 - y], [0.5 + x, 0.5 + y]]); });
    // Crosshairs: the lines reach out of the ring.
    case 'aimingUnit': return [round(cx, cy, small * 0.24), { points: [[cx, cy - small * 0.38], [cx, cy + small * 0.38]] }, { points: [[cx - small * 0.38, cy], [cx + small * 0.38, cy]] }];
    case 'rangeExtender': return [wide([[0.24, 0.6], [0.31, 0.78], [0.52, 0.84], [0.71, 0.72], [0.76, 0.5], [0.76, 0.16]], true), wide([[0.62, 0.28], [0.76, 0.14], [0.9, 0.28]])];
  }
}

/** Whether the block's border follows its squares instead of its box. */
export const isShaped = (b: { symbol: SymbolId; w: number; h: number }) => { const s = SHAPES[b.symbol]; return !!s && s.length === b.h && s[0].length === b.w; };
