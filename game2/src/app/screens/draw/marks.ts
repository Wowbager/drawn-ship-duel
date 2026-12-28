/** Boxes as they are drawn over the page, in squares of the page. */
import type { Box } from '../../../core/ship/design.ts';
import { arrowOf, type Mark } from './work.ts';

export const rect = (b: Box, cls: string) => `<rect class="${cls}" x="${b.x + 0.06}" y="${b.y + 0.06}" width="${b.w - 0.12}" height="${b.h - 0.12}"/>`;
/** Which way a weapon fires: an arrow over the edge it fires across. `size` is its width in squares, `out` how far it stands outside. */
export function arrow(m: Mark, size: number, out = 0): string {
  const at = arrowOf(m);
  if (!at) return '';
  const s = size / 2, lean = (at.turn * Math.PI) / 180, x = at.x + Math.sin(lean) * out, y = at.y - Math.cos(lean) * out;
  return `<path class="fires" transform="translate(${x} ${y}) rotate(${at.turn})" d="M0 ${-s}L${s} ${s}H${-s}Z"/>${out ? `<circle class="turn" data-turn="1" cx="${x}" cy="${y}" r="${size * 0.95}"/>` : ''}`;
}
