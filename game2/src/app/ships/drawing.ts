/** The drawing a ship was made from: the player's own page where there is a photo and nothing was changed since, otherwise the ship drawn by the game. */
import './ships.css';
import { sameDrawing, type ShipDesign } from '../../core/ship/design.ts';
import type { SavedShip } from '../store/types.ts';
import { dialog, h } from '../ui.ts';
import { penned } from './ship-card.ts';

/** Only the part of the page with the ship on it. */
function cropped(s: SavedShip, src: string): HTMLElement {
  const img = h('img', { src, alt: `Your drawing of ${s.design.name}` }), at = s.pictureAt;
  if (!at || !(at.w > 0 && at.h > 0)) return h('div', { class: 'photo whole' }, img);
  const p = s.original.hull.flat(), xs = p.map((v) => v[0]), ys = p.map((v) => v[1]), room = 1.5;
  const x = Math.max(at.x, Math.min(...xs) - room), y = Math.max(at.y, Math.min(...ys) - room), w = Math.min(at.x + at.w, Math.max(...xs) + room) - x, tall = Math.min(at.y + at.h, Math.max(...ys) + room) - y;
  if (w <= 0 || tall <= 0) return h('div', { class: 'photo whole' }, img);
  img.style.cssText = `position:absolute;width:${(at.w / w) * 100}%;height:${(at.h / tall) * 100}%;left:${((at.x - x) / w) * 100}%;top:${((at.y - y) / tall) * 100}%`;
  return h('div', { class: 'photo', style: { '--shape': w / tall } }, img);
}
const look = (d: ShipDesign, body: HTMLElement) => dialog({ title: `The drawing of ${d.name}`, class: 'drawing-look', body, choices: [{ value: 'close', label: 'Close' }] });
export const seeDesign = (d: ShipDesign) => look(d, penned(d));
export async function seeDrawing(s: SavedShip): Promise<void> {
  if (!s.picture || !sameDrawing(s.design, s.original)) { await seeDesign(s.design); return; }
  const url = URL.createObjectURL(s.picture);
  try { await look(s.design, cropped(s, url)); } finally { URL.revokeObjectURL(url); }
}
