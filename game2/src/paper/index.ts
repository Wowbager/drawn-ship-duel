/** Line drawings of ships and symbols, as SVG text. */
import type { ShipDesign } from '../core/ship/design.ts';
import { blockPaths, hullPath, notchRoom } from './pen.ts';
import { symbolIn } from './symbols.ts';
import type { BlockSvg, Frame, ShipSvg, SymbolStrokes } from './types.ts';

export { blockPaths, hullPath, type BlockPaths } from './pen.ts';

const n = (v: number) => String(Math.round(v * 1000) / 1000);
export const escapeText = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const open = (box: number[], label?: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box.map(n).join(' ')}" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" ${label ? `role="img" aria-label="${escapeText(label)}"` : 'aria-hidden="true"'}>`;
const path = (d: string, width: number) => (d ? `<path d="${d}" stroke-width="${n(width)}"/>` : '');

/** Room around a ship for the width of the pen and a notch. */
const ROOM = 1.2;
function bounds(d: ShipDesign) {
  const xs = [...d.hull.flatMap((o) => o.map((p) => p[0])), ...d.blocks.flatMap((b) => [b.x, b.x + b.w])], ys = [...d.hull.flatMap((o) => o.map((p) => p[1])), ...d.blocks.flatMap((b) => [b.y, b.y + b.h])];
  return xs.length ? { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) } : { x0: 0, x1: 1, y0: 0, y1: 1 };
}

export const shipSvg: ShipSvg = (d, o = {}) => {
  const b = bounds(d), w = o.frame?.w ?? b.x1 - b.x0 + ROOM, h = o.frame?.h ?? b.y1 - b.y0 + ROOM;
  const blocks = d.blocks.map((k) => {
    const p = blockPaths(k);
    return `<g transform="translate(${n(k.x)} ${n(k.y)})"${o.faint?.(k) ? ' class="faint" opacity="0.28"' : ''}>${path(p.box, 0.1)}${path(p.symbol, 0.13)}${path(p.dots, 0.17)}</g>`;
  });
  return `${open([(b.x0 + b.x1 - w) / 2, (b.y0 + b.y1 - h) / 2, w, h], o.label)}${blocks.join('')}${d.hull.map((l) => path(hullPath(l), 0.18)).join('')}</svg>`;
};

export const blockSvg: BlockSvg = (b, label) => {
  const p = blockPaths(b), size = Math.max(b.w, b.h), pad = size * 0.06, room = notchRoom(b);
  // Thick enough to see in a small icon, but thin enough to keep long, narrow symbols open.
  const line = Math.min(size * 0.075, Math.max(Math.min(b.w, b.h) * 0.1, size * 0.045));
  return `${open([-pad - room.left, -pad - room.top, b.w + 2 * pad + room.left + room.right, b.h + 2 * pad + room.top], label)}${path(p.box, line * 0.7)}${path(p.symbol, line)}${path(p.dots, line * 1.5)}</svg>`;
};

export const symbolStrokes: SymbolStrokes = (s) => {
  const [w, h] = s === 'antimatter' ? [3, 3] : s === 'shotgun' ? [2, 3] : s === 'torpedo' ? [1, 2] : s === 'rangeExtender' ? [2, 2] : [1, 1];
  return symbolIn(s, w, h).map((l) => l.points.map(([x, y]) => [x / w, y / h]));
};

/** The smallest frame that every one of these ships fits in, so that they are all drawn to one scale. */
export const frameFor = (designs: ShipDesign[]): Frame => {
  const all = designs.map(bounds);
  return { w: Math.max(1, ...all.map((b) => b.x1 - b.x0)) + ROOM, h: Math.max(1, ...all.map((b) => b.y1 - b.y0)) + ROOM };
};
