/** Pictures for the help: ships and single boxes on squares that can be counted. */
import type { Piece } from '../../../core/economy/ideas.ts';
import type { Block, ShipDesign } from '../../../core/ship/design.ts';
import { blockPaths, hullPath } from '../../../paper/index.ts';
import { h } from '../../ui.ts';

type Look = 'hot' | 'plain' | 'faint' | 'none';
type How = { label: string; class?: string; /** How each box looks. */ box?: (b: Block) => Look; hull?: Look };
const line = (d: string, width: number) => (d ? `<path d="${d}" stroke-width="${width}"/>` : '');

/** The frame never changes with what is shown, so nothing jumps from step to step. */
export function onSquares(d: Pick<ShipDesign, 'blocks' | 'hull'>, o: How): HTMLElement {
  // A hull has some room around it already.
  const room = d.hull.length ? 0.1 : 0.6, xs = [...d.hull.flat().map((p) => p[0]), ...d.blocks.flatMap((b) => [b.x, b.x + b.w])], ys = [...d.hull.flat().map((p) => p[1]), ...d.blocks.flatMap((b) => [b.y, b.y + b.h])];
  const x0 = Math.floor(Math.min(...xs) - room), x1 = Math.ceil(Math.max(...xs) + room), y0 = Math.floor(Math.min(...ys) - room), y1 = Math.ceil(Math.max(...ys) + room);
  let grid = '';
  for (let x = x0; x <= x1; x++) grid += `M${x} ${y0}V${y1}`;
  for (let y = y0; y <= y1; y++) grid += `M${x0} ${y}H${x1}`;
  const boxes = d.blocks.map((b) => { const look = o.box?.(b) ?? 'plain', p = blockPaths(b); return look === 'none' ? '' : `<g class="${look}" transform="translate(${b.x} ${b.y})">${line(p.box, 0.08)}${line(p.symbol, 0.1)}${line(p.dots, 0.15)}</g>`; }).join('');
  const hull = o.hull === 'none' ? '' : `<g class="${o.hull ?? 'plain'}">${d.hull.map((l) => line(hullPath(l), 0.13)).join('')}</g>`;
  return h('div', { class: `on-squares ${o.class ?? ''}`, role: 'img', 'aria-label': o.label, html: `<svg viewBox="${x0 - 0.05} ${y0 - 0.05} ${x1 - x0 + 0.1} ${y1 - y0 + 0.1}" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path class="grid" d="${grid}" stroke-width=".025"/>${boxes}${hull}</svg>` });
}
export const oneBox = (b: Pick<Block, 'symbol' | 'w' | 'h'>, label: string) => onSquares({ hull: [], blocks: [{ ...b, x: 0, y: 0 }] }, { label });

/** The boxes of a list side by side, in their true sizes. Loose on purpose: where they go is up to the player. */
export function loose(pieces: readonly Piece[]): { blocks: Block[]; /** The row of the list each box belongs to. */ row: number[] } {
  const area = pieces.reduce((n, p) => n + (p.w + 1) * (p.h + 1) * p.n, 0), wide = Math.max(5, ...pieces.map((p) => p.w), Math.ceil(Math.sqrt(area) * 1.1)), blocks: Block[] = [], row: number[] = [];
  let x = 0, y = 0, tall = 0;
  pieces.forEach((p, i) => { for (let k = 0; k < p.n; k++) {
    if (x && x + p.w > wide) { x = 0; y += tall + 1; tall = 0; }
    blocks.push({ symbol: p.symbol, x, y, w: p.w, h: p.h }); row.push(i);
    x += p.w + 1; tall = Math.max(tall, p.h);
  } });
  return { blocks, row };
}
