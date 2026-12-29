/** Pictures and a few numbers of one ship, for lists and for ships that arrive by link. */
import type { ShipDesign } from '../../core/ship/design.ts';
import { partInfo } from '../../core/ship/parts.ts';
import { shipStats } from '../../core/ship/stats.ts';
import { shipSvg } from '../../paper/index.ts';
import type { Coat } from '../../view/hull/looks.ts';
import type { HullArt } from '../../view/types.ts';
import { extent, hull } from '../pieces.ts';
import { h } from '../ui.ts';

/** The part of the canvas to show, in pixels: the drawn line with some room. A living hull has limbs that stand far outside of it. */
function shownPart({ scale, x, y, box: [left, top, right, bottom] }: HullArt, d: ShipDesign) {
  const e = extent(d), room = 0.7, x0 = Math.min(left, (e.x - e.w / 2 - room - x) * scale), y0 = Math.min(top, (e.y - e.h / 2 - room - y) * scale);
  return { x: x0, y: y0, w: Math.max(right, (e.x + e.w / 2 + room - x) * scale) - x0, h: Math.max(bottom, (e.y + e.h / 2 + room - y) * scale) - y0 };
}
/** The finished hull. It is painted when it comes into view, because a long list would otherwise hold up the page. */
export function plated(d: ShipDesign, coat: Coat = {}): HTMLElement {
  const box = h('div', { class: 'plated', role: 'img', 'aria-label': `${d.name}, finished` });
  const seen = new IntersectionObserver((list) => {
    if (!list.some((e) => e.isIntersecting)) return;
    seen.disconnect();
    // The painter shares its canvas, so this one is a copy without the empty margin.
    hull(d, coat).soon.then((art) => {
      const p = shownPart(art, d), c = h('canvas', { width: Math.ceil(p.w), height: Math.ceil(p.h) });
      c.getContext('2d')!.drawImage(art.canvas, -p.x, -p.y);
      box.replaceChildren(c);
    }, () => {});
  }, { rootMargin: '200px' });
  seen.observe(box);
  return box;
}
/** Hands back the same picture as long as the ship in a place stays the same, so that nothing blinks when a list is drawn again. Names stand beside these, so they aren't read out. */
export function album() {
  const pages = new Map<string, { design: ShipDesign; coat: string; el: HTMLElement }>();
  return (place: string, design: ShipDesign, coat: Coat = {}): HTMLElement => {
    const key = JSON.stringify(coat), old = pages.get(place);
    if (old?.design === design && old.coat === key) return old.el;
    const el = plated(design, coat);
    el.removeAttribute('role'); el.removeAttribute('aria-label'); el.setAttribute('aria-hidden', 'true');
    pages.set(place, { design, coat: key, el });
    return el;
  };
}
export const penned = (d: ShipDesign) => h('div', { class: 'penned', html: shipSvg(d, { label: `${d.name}, as a drawing` }) });

/** Such as "4 heavy rockets, 2 pulsars": what a player wants to know before anything else. */
export function armed(d: ShipDesign): string {
  const count = new Map<string, number>();
  for (const m of shipStats(d).mounts) { const n = partInfo(m.part).name; count.set(n, (count.get(n) ?? 0) + 1); }
  const list = [...count].sort((a, b) => b[1] - a[1]).map(([n, k]) => `${k} × ${n.toLowerCase()}`);
  return list.length ? list.slice(0, 3).join(', ') + (list.length > 3 ? ' and more' : '') : 'No working weapons';
}
