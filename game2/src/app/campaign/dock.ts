/** The bar at the bottom of every campaign screen. Its left end never changes: the map, the hangar and the storage. */
import { command, type Progress } from '../../core/campaign/progress.ts';
import { MATERIAL_INFO, MATERIALS } from '../../core/economy/materials.ts';
import { button, dock, panel } from '../pieces.ts';
import type { App } from '../types.ts';
import { h, type Child } from '../ui.ts';
import { waitFor } from './waiting.ts';

const storage = (p: Progress) => [
  h('ul', null, MATERIALS.map((m) => { const known = p.found.includes(m); return h('li', { class: known ? '' : 'unknown', title: known ? MATERIAL_INFO[m].about : undefined }, MATERIAL_INFO[m].name, h('span', null, known ? p.bank[m] : 'Not found yet')); })),
  h('p', { class: 'soft', style: 'margin-top:12px' }, `Your fleet has ${command(p)} places. A scout takes 1, a frigate 3, a cruiser 10.`),
];
/** `here` is the button that is lit: the shipyard and drawing belong to the hangar. */
export function campaignDock(app: App, here: 'map' | 'hangar' | null, ...acts: Child[]): HTMLElement {
  // The storage may stand open while a screen redraws its dock.
  const go = (to: 'campaign' | 'shipyard') => () => { if (to === 'campaign') waitFor(null); app.go({ screen: to }); };
  let open: HTMLElement | null = null;
  const shut = () => { open?.remove(); open = null; store.setAttribute('aria-expanded', 'false'); removeEventListener('pointerdown', away, true); removeEventListener('keydown', escape, true); removeEventListener('resize', shut); };
  const away = (e: Event) => { if (!store.contains(e.target as Node) && !open?.contains(e.target as Node)) shut(); };
  const escape = (e: KeyboardEvent) => { if (e.key === 'Escape') { shut(); store.focus(); } };
  const store = button('Storage', () => {
    if (open) { shut(); return; }
    open = panel('Storage', { class: 'solid pop' }, storage(app.store.progress()));
    bar.append(open); store.setAttribute('aria-expanded', 'true');
    // Above its button, but never past the edge of the window.
    const at = store.offsetLeft, most = innerWidth - open.offsetWidth - 12;
    open.style.left = `${Math.max(12, Math.min(at, most))}px`;
    addEventListener('pointerdown', away, true); addEventListener('keydown', escape, true); addEventListener('resize', shut);
  }, '', { 'aria-expanded': false });
  const bar = dock(h('nav', { 'aria-label': 'Campaign' }, button('Map', go('campaign'), '', here === 'map' ? { 'aria-current': 'page' } : {}), button('Hangar', go('shipyard'), '', here === 'hangar' ? { 'aria-current': 'page' } : {}), store), acts);
  return bar;
}
