/** Boxes as they are drawn over the page, in squares of the page. */
import type { Box } from '../../../core/ship/design.ts';
import { arrowOf, squares, type Mark } from './work.ts';

export const rect = (b: Box, cls: string) => `<rect class="${cls}" x="${b.x + 0.06}" y="${b.y + 0.06}" width="${b.w - 0.12}" height="${b.h - 0.12}"/>`;
/** Also the outline of a block that isn't a plain box. */
export function shaped(m: Mark, cls: string): string {
  const has = squares(m);
  if (has.length === m.w * m.h) return rect(m, cls);
  const on = (x: number, y: number) => has.some(([p, q]) => p === x && q === y);
  const edge = has.map(([x, y]) => (on(x, y - 1) ? '' : `M${x} ${y}h1`) + (on(x, y + 1) ? '' : `M${x} ${y + 1}h1`) + (on(x - 1, y) ? '' : `M${x} ${y}v1`) + (on(x + 1, y) ? '' : `M${x + 1} ${y}v1`)).join('');
  return `<g class="${cls}"><path class="area" d="${has.map(([x, y]) => `M${x} ${y}h1v1h-1z`).join('')}"/><path class="edge" d="${edge}"/></g>`;
}
/** Which way a weapon fires: an arrow over the edge it fires across. `size` is its width in squares, `out` how far it stands outside. */
export function arrow(m: Mark, size: number, out = 0): string {
  const at = arrowOf(m);
  if (!at) return '';
  const s = size / 2, lean = (at.turn * Math.PI) / 180, x = at.x + Math.sin(lean) * out, y = at.y - Math.cos(lean) * out;
  return `<path class="fires" transform="translate(${x} ${y}) rotate(${at.turn})" d="M0 ${-s}L${s} ${s}H${-s}Z"/>${out ? `<circle class="turn" data-turn="1" cx="${x}" cy="${y}" r="${size * 0.95}"/>` : ''}`;
}
