/** Pictures for the help: ships and single boxes on squares that can be counted. */
import type { Piece } from '../../../core/economy/ideas.ts';
import type { Block, ShipDesign } from '../../../core/ship/design.ts';
import { blockPaths, hullPath } from '../../../paper/index.ts';
import { h } from '../../ui.ts';
import { across, type Per } from './paper-kind.ts';

type Look = 'hot' | 'plain' | 'faint' | 'none';
type How = { label: string; class?: string; /** How each box looks. */ box?: (b: Block) => Look; hull?: Look; /** Printed squares along one square of the ship. */ per?: Per; /** Words beside the boxes. */ notes?: readonly Note[]; /** Free squares around the boxes. */ room?: number };
type Note = { x: number; y: number; text: string; size: number; anchor?: 'start' | 'middle' | 'end'; look?: Look };
const line = (d: string, width: number) => (d ? `<path d="${d}" stroke-width="${width}"/>` : '');

/** The frame never changes with what is shown, so nothing jumps from step to step. */
export function onSquares(d: Pick<ShipDesign, 'blocks' | 'hull'>, o: How): HTMLElement {
  // A hull has some room around it already.
  const room = o.room ?? (d.hull.length ? 0.1 : 0.6), xs = [...d.hull.flat().map((p) => p[0]), ...d.blocks.flatMap((b) => [b.x, b.x + b.w])], ys = [...d.hull.flat().map((p) => p[1]), ...d.blocks.flatMap((b) => [b.y, b.y + b.h])];
  const x0 = Math.floor(Math.min(...xs) - room), x1 = Math.ceil(Math.max(...xs) + room), y0 = Math.floor(Math.min(...ys) - room), y1 = Math.ceil(Math.max(...ys) + room);
  let grid = '';
  for (let x = x0; x <= x1; x++) grid += `M${x} ${y0}V${y1}`;
  for (let y = y0; y <= y1; y++) grid += `M${x0} ${y}H${x1}`;
  let fine = '';
  if (o.per === 2) { for (let x = x0; x < x1; x++) fine += `M${x + 0.5} ${y0}V${y1}`; for (let y = y0; y < y1; y++) fine += `M${x0} ${y + 0.5}H${x1}`; }
  const notes = (o.notes ?? []).map((n) => `<text class="${n.look ?? 'plain'}" x="${n.x}" y="${n.y}" font-size="${n.size}" text-anchor="${n.anchor ?? 'middle'}">${n.text}</text>`).join('');
  const boxes = d.blocks.map((b) => { const look = o.box?.(b) ?? 'plain', p = blockPaths(b); return look === 'none' ? '' : `<g class="${look}" transform="translate(${b.x} ${b.y})">${line(p.box, 0.08)}${line(p.symbol, 0.1)}${line(p.dots, 0.15)}</g>`; }).join('');
  const hull = o.hull === 'none' ? '' : `<g class="${o.hull ?? 'plain'}">${d.hull.map((l) => line(hullPath(l), 0.13)).join('')}</g>`;
  return h('div', { class: `on-squares ${o.class ?? ''}`, role: 'img', 'aria-label': o.label, html: `<svg viewBox="${x0 - 0.05} ${y0 - 0.05} ${x1 - x0 + 0.1} ${y1 - y0 + 0.1}" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path class="grid" d="${grid}" stroke-width=".03"/>${fine && `<path class="grid fine" d="${fine}" stroke-width=".02"/>`}${boxes}${hull}${notes}</svg>` });
}
/** One box with its size along its sides, counted in squares of the paper, and how many of it to draw. */
export function sizedBox(b: Pick<Block, 'symbol' | 'w' | 'h'>, per: Per, label: string, n?: number) {
  const size = Math.max(0.38, Math.max(b.w, b.h) * 0.17), side = Math.ceil(size * 2.5);
  return onSquares({ hull: [], blocks: [{ ...b, x: 0, y: 0 }] }, { label, per, room: side, notes: [
    { x: b.w / 2, y: -size * 0.3, text: `${b.w * per} wide`, size }, { x: b.w + size * 0.25, y: b.h / 2 + size * 0.3, text: `${b.h * per} high`, size, anchor: 'start' },
    ...(n ? [{ x: -size * 0.35, y: b.h / 2 + size * 0.55, text: `${n} ×`, size: size * 1.7, anchor: 'end' as const, look: 'hot' as const }] : [])] });
}

/** Every kind of box of a list once, in its true size, with how many of it to draw. Loose on purpose: where they go is up to the player. */
export function loose(pieces: readonly Piece[], per: Per, done: readonly number[], label: string): HTMLElement {
  const left = 1.3, room_ = (p: Piece) => left + Math.max(p.w, 1.3) + 0.4, area = pieces.reduce((n, p) => n + room_(p) * (p.h + 1), 0), wide = Math.max(5, ...pieces.map(room_), Math.sqrt(area) * 1.15), blocks: Block[] = [], notes: Note[] = [];
  let x = 0, y = 0, tall = 0;
  pieces.forEach((p, i) => {
    const w = Math.ceil(room_(p));
    if (x && x + w > wide) { x = 0; y += tall + 1; tall = 0; }
    const at = Math.ceil(x + left), look: Look = done.includes(i) ? 'faint' : 'plain';
    blocks.push({ symbol: p.symbol, x: at, y, w: p.w, h: p.h });
    notes.push({ x: at - 0.2, y: y + p.h / 2 + 0.25, text: `${p.n} ×`, size: 0.8, anchor: 'end', look: look === 'faint' ? look : 'hot' }, { x: at + p.w / 2, y: y + p.h + 0.55, text: across(p.w, p.h, per), size: 0.6, look });
    x = at + Math.max(p.w, 1) + 1; tall = Math.max(tall, p.h);
  });
  return onSquares({ blocks, hull: [] }, { label, per, notes, box: (b) => (done.includes(blocks.indexOf(b)) ? 'faint' : 'plain') });
}
