/** Pictures and a few numbers of one ship, for the shipyard and for ships that arrive by link. */
import './ship-card.css';
import type { MetalId } from '../../../core/battle/types.ts';
import { firepower } from '../../../core/campaign/price.ts';
import { cost } from '../../../core/campaign/rules.ts';
import type { ShipDesign } from '../../../core/ship/design.ts';
import { partInfo } from '../../../core/ship/parts.ts';
import { shipStats } from '../../../core/ship/stats.ts';
import { shipSvg } from '../../../paper/index.ts';
import { hull } from '../../pieces.ts';
import { h } from '../../ui.ts';

/** The finished hull. It is painted when it comes into view, because a long list would otherwise hold up the page. */
export function plated(d: ShipDesign, metal: MetalId = 'blue'): HTMLElement {
  const box = h('div', { class: 'plated', role: 'img', 'aria-label': `${d.name}, finished` });
  const seen = new IntersectionObserver((list) => {
    if (!list.some((e) => e.isIntersecting)) return;
    seen.disconnect();
    // Let the page appear first. The painter shares its canvas, so this one is a copy without the empty margin.
    setTimeout(() => {
      const art = hull(d, metal), all = d.hull.flat(), xs = all.map((p) => p[0]), ys = all.map((p) => p[1]), room = 0.7;
      const x = Math.min(...xs) - room, y = Math.min(...ys) - room, w = Math.max(...xs) - x + room, tall = Math.max(...ys) - y + room, c = h('canvas', { width: Math.ceil(w * art.scale), height: Math.ceil(tall * art.scale) });
      c.getContext('2d')!.drawImage(art.canvas, (art.x - x) * art.scale, (art.y - y) * art.scale);
      box.replaceChildren(c);
    }, 0);
  }, { rootMargin: '200px' });
  seen.observe(box);
  return box;
}
export const penned = (d: ShipDesign) => h('div', { class: 'penned', html: shipSvg(d, { label: `${d.name}, as a drawing` }) });

/** Such as "4 heavy rockets, 2 pulsars": what a player wants to know before anything else. */
export function armed(d: ShipDesign): string {
  const count = new Map<string, number>();
  for (const m of shipStats(d).mounts) { const n = partInfo(m.part).name; count.set(n, (count.get(n) ?? 0) + 1); }
  const list = [...count].sort((a, b) => b[1] - a[1]).map(([n, k]) => `${k} × ${n.toLowerCase()}`);
  return list.length ? list.slice(0, 3).join(', ') + (list.length > 3 ? ' and more' : '') : 'No working weapons';
}
export function brief(d: ShipDesign): HTMLElement {
  const s = shipStats(d), rows = [['Fleet cost', cost(d)], ['Firepower', Math.round(firepower(d))], ['Armour', Math.round(s.armour) + (s.shield ? ` + ${Math.round(s.shield)} shield` : '')], ['Speed', s.topSpeed.toFixed(1)]] as const;
  return h('dl', { class: 'brief' }, rows.map(([k, v]) => h('div', null, h('dt', null, k), h('dd', null, v))));
}
