/** Small helpers every screen uses. Shared looks are in styles/base.css. */
import { shipStats, type ShipStats } from '../core/ship/stats.ts';
import type { ShipDesign } from '../core/ship/design.ts';

export type Child = Node | string | number | null | undefined | false | Child[];
type Handlers = { [K in keyof HTMLElementEventMap as `on${K}`]?: (e: HTMLElementEventMap[K]) => void };
/**
 * `html` is put in unescaped, so only for our own markup such as shipSvg, never for names. `style` may set custom properties.
 * Everything else becomes an attribute; false, null and undefined leave it out, true sets it empty (except aria-*, which get "true" or "false").
 */
export type Props = Handlers & { class?: string; html?: string; style?: string | Record<string, string | number>; [attribute: string]: unknown };

/** Builds an element: h('button', { class: 'button main', onclick: go }, 'Fight'). */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props?: Props | null, ...children: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v === undefined || v === null) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v as EventListener);
    else if (k === 'html') el.innerHTML = String(v);
    else if (k === 'style' && typeof v === 'object') for (const [p, x] of Object.entries(v)) el.style.setProperty(p, String(x));
    else if (k === 'value') (el as HTMLInputElement).value = String(v);
    else if (k.startsWith('aria-')) el.setAttribute(k, String(v));
    else if (v !== false) el.setAttribute(k, v === true ? '' : String(v));
  }
  add(el, children);
  return el;
}
function add(el: HTMLElement, children: Child[]) {
  for (const c of children) if (Array.isArray(c)) add(el, c); else if (c !== null && c !== undefined && c !== false) el.append(c instanceof Node ? c : String(c));
}

/** plural(3, 'ship') is "3 ships". */
export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export type Choice<T extends string> = { value: T; label: string; look?: 'main' | 'quiet' | 'danger' };
/**
 * Asks something and gives back the chosen value, or null when closed with Escape or a click beside it.
 * The box itself gets the focus, not a button, so a held key can't answer by accident. Buttons wait a moment for the same reason.
 */
export function dialog<T extends string>(o: { title: string; body?: Child; choices: Choice<T>[]; /** False: only a button closes it. */ closable?: boolean; class?: string; /** Milliseconds before the buttons answer. */ wait?: number }): Promise<T | null> {
  const before = document.activeElement as HTMLElement | null, opened = performance.now(), ready = () => performance.now() - opened > (o.wait ?? 250);
  const title = h('h2', { id: `dialog-${++dialogs}` }, o.title);
  const box = h('dialog', { class: `dialog ${o.class ?? ''}`, 'aria-labelledby': title.id, tabindex: -1 });
  return new Promise((done) => {
    let answer: T | null = null;
    const close = (v: T | null) => { answer = v; box.close(); };
    box.append(h('div', { class: 'dialog-box' }, title, o.body !== undefined && h('div', { class: 'dialog-body' }, o.body), h('div', { class: 'dialog-choices', style: { '--wait': `${o.wait ?? 0}ms` } },
      o.choices.map((c) => h('button', { type: 'button', class: `button ${c.look ?? ''}`, onclick: () => { if (ready()) close(c.value); } }, c.label)))));
    box.addEventListener('click', (e) => { if (e.target === box && o.closable !== false && ready()) close(null); });
    box.addEventListener('cancel', (e) => { e.preventDefault(); if (o.closable !== false) close(null); });
    // The browser itself closes a box on the second Escape or back gesture, whatever `cancel` says.
    box.addEventListener('keydown', (e) => { if (e.key === 'Escape' && o.closable === false) e.preventDefault(); });
    box.addEventListener('close', () => {
      if (o.closable === false && answer === null && !('forced' in box.dataset)) { box.showModal(); return; }
      box.remove(); if (before?.isConnected) before.focus({ preventScroll: true }); done(answer); });
    document.body.append(box);
    box.showModal();
    box.focus();
  });
}
let dialogs = 0;
/** Closes every open question unanswered, for when the screen below goes away. */
export const closeDialogs = () => { for (const d of document.querySelectorAll<HTMLDialogElement>('dialog.dialog[open]')) { d.dataset.forced = ''; d.close(); } };

const seconds = (n: number, exact: number) => (Number.isFinite(n) ? `${n < exact ? n.toFixed(1) : Math.round(n)} s` : 'Never');
/** The numbers worth comparing, in words for the player. */
export function statRows(s: ShipStats): [label: string, value: string][] {
  return [
    ['Armour', String(Math.round(s.armour))],
    ...(s.shield ? [['Shield', String(Math.round(s.shield))] as [string, string]] : []),
    ['Speed', s.topSpeed.toFixed(1)],
    ['Fires for', s.mounts.length ? seconds(s.fireSeconds, 5) : 'No weapons'],
    ['Refills in', seconds(s.refillSeconds, 10)],
  ];
}
export const statsList = (d: ShipDesign): HTMLElement => h('dl', { class: 'stats' }, statRows(shipStats(d)).map(([k, v]) => h('div', null, h('dt', null, k), h('dd', null, v))));

/** A row of − number + buttons. `set` redraws it with a new number and limits, keeping the focus. */
export function counter(o: { /** For screen readers: what is counted. */ name: string; change: (by: 1 | -1) => void }) {
  const less = h('button', { type: 'button', class: 'icon-button', 'aria-label': `One fewer ${o.name}`, onclick: () => o.change(-1) }, '−');
  const more = h('button', { type: 'button', class: 'icon-button', 'aria-label': `One more ${o.name}`, onclick: () => o.change(1) }, '+');
  const out = h('output', { 'aria-label': o.name }, '0');
  return {
    el: h('div', { class: 'count', role: 'group', 'aria-label': o.name }, less, out, more),
    set(n: number, canAdd: boolean) {
      const had = document.activeElement;
      out.textContent = String(n); less.disabled = n <= 0; more.disabled = !canAdd;
      if (had === less && less.disabled) more.focus(); else if (had === more && more.disabled) less.focus();
    },
  };
}

/** True on phones and tablets: the finger is the main way to point. */
export const usesTouch = () => matchMedia('(pointer: coarse)').matches;
/** True when the player or the system asks for less movement. The router keeps it up to date. */
export const isCalm = () => document.documentElement.hasAttribute('data-calm');
