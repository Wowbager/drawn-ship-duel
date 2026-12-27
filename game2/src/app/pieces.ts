/** Parts of a page that several screens share. */
import type { ShipDesign } from '../core/ship/design.ts';
import { shipStats } from '../core/ship/stats.ts';
import { classPoints, countFields, type ShipClass } from '../core/ship/classes.ts';
import type { Mods } from '../core/ship/modifiers.ts';
import { renderHull } from '../view/hull/index.ts';
import type { Coat } from '../view/hull/looks.ts';
import type { HullArt } from '../view/types.ts';
import { tryVolume } from '../sound/index.ts';
import type { Store } from './store/types.ts';
import { h, type Child } from './ui.ts';

const made = new WeakMap<ShipDesign, Map<string, HullArt>>();
/** Finished hulls are slow to paint, so each is painted once and used at any size. `scale` is in pixels per square of the drawing. */
export function hull(d: ShipDesign, coat: Coat = {}, scale = 20): HullArt {
  const all = made.get(d) ?? new Map<string, HullArt>(), key = JSON.stringify([coat.mods, coat.metal, coat.side, scale]);
  made.set(d, all);
  let art = all.get(key);
  if (!art) all.set(key, (art = renderHull(d, coat, { scale })));
  return art;
}
/** The size of a ship and its middle, in squares of the drawing. */
export function extent(d: ShipDesign) {
  const p = d.hull.flat(), xs = p.map((v) => v[0]), ys = p.map((v) => v[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  return { w: x1 - x0, h: y1 - y0, x: (x0 + x1) / 2, y: (y0 + y1) / 2 };
}

type More = { class?: string; [attribute: string]: unknown };
/** A window with a title bar. */
export const panel = (title: string | HTMLElement, more: More, ...children: Child[]) => h('section', { ...more, class: `window ${more.class ?? ''}` }, typeof title === 'string' ? h('h2', null, title) : title, children);
export const button = (label: Child, onclick: () => void, look = '', more: More = {}) => h('button', { type: 'button', ...more, class: `button ${look}`, onclick }, label);
/** A long price goes on a line of its own below, so that the bar at the bottom keeps its height. */
export const priced = (text: string): Child => { const at = text.search(/ for \d/); return text.length > 24 && at > 0 ? h('span', null, text.slice(0, at), h('small', null, text.slice(at))) : text; };
/** The bar at the bottom of a screen: places to go on the left, what can be done here on the right. */
export const dock = (places: HTMLElement | null, ...acts: Child[]) => h('footer', { class: 'dock' }, places, h('div', { class: 'acts' }, acts));

/** Buttons of which one is on. `pick` runs when another one is pressed; the caller draws the row again. */
export const tabs = <T extends string>(name: string, list: readonly (readonly [T, string])[], now: T, pick: (v: T) => void) => h('div', { class: 'tabs', role: 'group', 'aria-label': name }, list.map(([value, label]) =>
  h('button', { type: 'button', 'data-tab': value, 'aria-pressed': value === now, onclick: () => pick(value) }, label)));
/** `share` is from 0 to 1. */
export const seg = (share: number, colour?: string) => h('span', { class: 'seg', 'aria-hidden': true }, h('i', { style: { '--share': share.toFixed(3), ...(colour && { '--k': colour }) } }));
export const gauge = (name: string, share: number, value?: string | number, colour?: string) => h('div', { class: 'gauge' }, h('span', null, name), seg(share, colour), value !== undefined && h('span', null, value));
export const lamps = (level: number, most = 3) => h('span', { class: 'lamps', role: 'img', 'aria-label': `Level ${level} of ${most}` }, Array.from({ length: most }, (_, i) => h('i', { class: i < level ? 'on' : '' })));

/** What an ordinary ship of each class reaches, so that bars can be compared within a class. */
const USUAL: Record<ShipClass['id'], number> = { scout: 1, frigate: 2.6, cruiser: 7 };
/** How a ship flies, as five shares from 0 to 1. Rough on purpose: exact numbers are in the ship's details. */
export function flies(d: ShipDesign, mods: Mods | undefined, c: ShipClass | null): [name: string, share: number][] {
  const s = shipStats(d, mods), of = USUAL[c?.id ?? 'cruiser'], weapons = countFields(d).weapon;
  return ([['Speed', s.topSpeed * 8], ['Turning', s.topTurn * 8], ['Damage', (weapons * 15) / of], ['Strength', ((s.armour + s.shield) * 1.5) / of], ['Energy', (s.energy * 2.4) / of]] as const).map(([name, v]) => [name, classPoints(d) ? Math.min(1, v / 100) : 0]);
}

/** How loud the game is. All the way to the left is off. */
export function volume(store: Pick<Store, 'settings' | 'setSettings'>): HTMLElement {
  const word = h('em'), bar = h('input', { type: 'range', min: 0, max: 10, step: 1, 'aria-label': 'Sound', value: Math.round(store.settings().volume * 10) });
  const show = () => { word.textContent = bar.value === '0' ? 'Off' : bar.value; bar.setAttribute('aria-valuetext', word.textContent); };
  bar.addEventListener('input', () => { store.setSettings({ volume: Number(bar.value) / 10 }); show(); tryVolume(); });
  show();
  return h('label', { class: 'row volume' }, 'Sound', bar, word);
}
