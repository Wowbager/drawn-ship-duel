/**
 * A hangar: the list of ships, the chosen one large in the middle, and what there is to know about it.
 * The campaign's and the quick battle's look and work the same; what differs, they bring along.
 */
import './hangar.css';
import { CLASSES, classOf, type ClassId } from '../../core/ship/classes.ts';
import { flightDeck } from '../flight.ts';
import { lessonHead } from '../frame.ts';
import { feet, placeFrame } from '../game-frame.ts';
import { button, extent, tabs } from '../pieces.ts';
import type { Place, SavedShip } from '../store/types.ts';
import type { App, Screen } from '../types.ts';
import { h, type Child } from '../ui.ts';
import { bars, gifts } from './facts.ts';
import { keepingFocus } from './focus.ts';
import { remembered, type Filter } from './last-ship.ts';
import { album } from './ship-card.ts';
import { HangarTour, type TourId, type TourSeen } from './tour.ts';
import { TOURED, welcome, WELCOMED } from './welcome.ts';

export type Room = {
  title: string;
  /** The word at the end of a line in the list. */
  note: (s: SavedShip) => string;
  /** A ship that can't fly is faint, with cold engines. */
  flies: (s: SavedShip) => boolean;
  /** The line under the name. */
  kind: (s: SavedShip) => string;
  /** Below the bars: what is to be done, and the rarer buttons. */
  about: (s: SavedShip) => Child[];
  /** The main buttons, always in sight at the bottom of the window about the ship. The way on is the last one. */
  deeds: (s: SavedShip) => Child[];
  /** Ways to get a new ship. */
  ways: Child[];
  /** The one of them that is the way on while there is no ship. */
  first: HTMLElement;
  /** For a player without ships. */
  empty: string;
  /** For the first visit. `fresh`: the player has not built or won anything yet. */
  start: { fresh: boolean; build: (s: SavedShip) => TourSeen['build']; draw: () => void; take: () => void; /** The button that takes a ready-made ship. */ ready: string };
  /** How to get to a class that is still closed. */
  shut?: (c: ClassId) => string | null;
};

/** A ship whose plan has grown into another class still flies as it was built, so it stands in both. */
const isOf = (s: SavedShip, f: Filter) => f === 'all' || classOf(s.design)?.id === f || (!!s.build && classOf(s.build.design)?.id === f);

export function hangar(app: App, place: Place, make: (choose: (id: string) => void, app: App) => Room): Screen {
  // Each new message takes the place of the last: what was said before no longer fits, and on a phone it covers the buttons.
  let away = () => {};
  const own: App = Object.assign(Object.create(app) as App, { toast: (...say: Parameters<App['toast']>) => { away(); return (away = app.toast(...say)); } });
  const { store } = app, memo = remembered(store, place), picture = album(), all = () => [...store.ships(place)].sort((a, b) => b.created - a.created);
  let ships = all(), { ship: chosen, filter } = memo.start();
  const now = () => ships.find((s) => s.id === chosen);
  const classes = h('div'), list = h('div', { class: 'scroll list' }), ways = h('div', { class: 'ways' }), space = h('button', { type: 'button', class: 'space', onclick: () => { if (chosen) app.go({ screen: 'editor', ship: chosen }); } }, h('i'), h('span', null, 'Change')), about = h('section', { class: 'window about', 'aria-live': 'polite' });

  const deck = flightDeck((t) => {
    const s = now();
    if (!s) return [];
    const a = deck.el.getBoundingClientRect(), b = space.getBoundingClientRect(), e = extent(s.design), awake = room.flies(s);
    // A little above the middle, with room below for the trail.
    return [{ key: s.id, design: s.design, coat: { mods: s.mods }, x: b.left - a.left + b.width / 2 + Math.sin(t * 0.5) * 3, y: b.top - a.top + b.height * 0.48 + Math.sin(t * 0.9) * 5, angle: 0, zoom: Math.min(60, (b.width * 0.92) / (e.w + 1), (b.height * 0.74) / (e.h + 1)), push: awake ? 0.4 : 0, alpha: awake ? 1 : 0.45, drift: [0, 110] }];
  });

  function choose(id: string) {
    const s = store.ship(id);
    if (!s) return;
    chosen = id; ships = all();
    if (!isOf(s, filter)) filter = 'all';
    memo.keep(chosen, filter); show(); deck.clear();
    list.querySelector(`[data-k="${CSS.escape(id)}"]`)?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  const row = (s: SavedShip) => h('button', { type: 'button', class: 'row', 'data-k': s.id, 'aria-pressed': s.id === chosen, onclick: () => { picked++; choose(s.id); } }, picture(s.id, s.design, { mods: s.mods }), h('span', null, s.design.name), h('em', null, room.note(s)));

  function drawList() {
    const shut = filter === 'all' ? null : room.shut?.(filter) ?? null, shown = ships.filter((s) => isOf(s, filter)), at = [list.scrollTop, list.scrollLeft];
    classes.replaceChildren(tabs<Filter>('Class', [['all', 'All'], ...CLASSES.map((c) => [c.id, `${c.name}s`] as const)], filter, (f) => { filter = f; const of = ships.filter((s) => isOf(s, f)); if (of.length && !of.some((s) => s.id === chosen)) { chosen = of[0].id; deck.clear(); } memo.keep(chosen, filter); show(); classes.querySelector<HTMLElement>(`[data-tab=${f}]`)?.focus(); }));
    for (const b of classes.querySelectorAll<HTMLElement>('[data-tab]')) b.classList.toggle('shut', !!room.shut?.(b.dataset.tab as ClassId));
    list.replaceChildren(...(store.lasting ? [] : [h('p', { class: 'note warning' }, 'This browser doesn’t let the game save anything. Ships are gone when you close the page.')]), ...(shut ? [h('p', { class: 'note' }, shut)] : []),
      ...shown.map(row), ...(shown.length || shut ? [] : [h('p', { class: 'none soft' }, ships.length ? 'You have no ship of this class.' : room.empty)]));
    [list.scrollTop, list.scrollLeft] = at;
  }
  /** The first look around: what it is about is lit, and the box that names it stands beside the ship. */
  let tour: HangarTour | null = null, picked = 0, /** It begins as soon as there is a ship to show. */ due = false;
  const TOUR_AT = 'hangar:tour', words = h('p', { role: 'status' }), head = h('div'), next = button('Next', () => { tour?.next(); guide(); }, 'main'), coach = h('section', { class: 'hangar-tour', 'aria-label': 'A look around the hangar', hidden: true }, head, words, feet(next));
  const seen = (): TourSeen => { const s = now(); return { picked, build: s ? room.start.build(s) : null }; };
  const lights: Record<TourId, () => Element | null> = { list: () => list, ship: () => space, bars: () => about.querySelector('.bars'), build: () => about.querySelector('[data-k=build]'), on: () => about.querySelector('[data-k=on], [data-k=fly]') };
  function endTour() { tour = null; store.remember(TOURED, true); store.remember(TOUR_AT, null); guide(); }
  function guide() {
    if (due && now()) { due = false; tour = new HangarTour(seen(), store.recall<number>(TOUR_AT) ?? 0); }
    if (tour && now()) tour.see(seen());
    const step = (now() && tour?.step) || null;
    if (tour && now() && !step) { endTour(); return; }
    for (const e of el.querySelectorAll('.lit')) e.classList.remove('lit');
    el.classList.toggle('touring', !!step); coach.hidden = !step;
    if (!step || !tour) return;
    // Changing the ship is another screen, and the look around goes on after it.
    store.remember(TOUR_AT, tour.index);
    if (words.textContent !== step.text) words.textContent = step.text;
    coach.dataset.step = step.id;
    next.textContent = step.next; next.parentElement!.hidden = !step.next;
    head.replaceChildren(lessonHead({ at: tour.index, of: tour.of, skip: endTour }));
    const light = lights[step.id]();
    light?.classList.add('lit'); light?.scrollIntoView({ block: 'nearest' });
  }
  async function greet() {
    const way = await welcome(app, { photos: !!app.server, ready: room.start.ready });
    if (!el.isConnected) return;
    if (way === 'draw') room.start.draw(); else if (way === 'take') room.start.take();
  }

  function show() {
    if (!now()) { chosen = ships[0]?.id; }
    const s = now();
    keepingFocus(el, () => {
      drawList();
      about.hidden = !s;
      if (s) about.replaceChildren(h('h2', null, s.design.name), h('div', { class: 'scroll' }, h('p', null, room.kind(s)), bars(s.design, s.mods), gifts(s.design, s.mods, () => app.go({ screen: 'editor', ship: s.id, tab: 'mods' })), room.about(s)), feet(room.deeds(s)));
      space.hidden = !s; if (s) space.setAttribute('aria-label', `Change ${s.design.name} in the shipyard`);
      room.first.classList.toggle('main', !s);
    }, 'edit');
    deck.refresh(); guide();
  }

  const room = make(choose, own);
  ways.append(...room.ways.flat().filter((c): c is Node => c instanceof Node));
  const el = placeFrame(app, place === 'campaign' ? 'shipyard' : 'hangar', place, { title: room.title, class: 'hangar', lesson: () => ({ label: ships.length ? 'Show me around' : 'My first ship', run: () => { if (ships.length) { store.remember(TOUR_AT, null); due = true; guide(); } else void greet(); } }) }, deck.el, h('section', { class: 'window ships' }, h('h2', null, 'Your ships'), classes, list, ways), space, about, coach);
  // A double click must not press what has just taken the button's place: the next ship's Delete, or the way out of here.
  let pressed: { at: number; what: string | undefined } = { at: 0, what: '' };
  el.addEventListener('click', (e) => {
    const b = (e.target as Element).closest<HTMLElement>('.about button'), what = b?.dataset.k ? `${chosen} ${b.dataset.k}` : b?.textContent ?? '', at = performance.now();
    if (!b || !e.detail) return;
    if (at - pressed.at < 450 && what !== pressed.what) { e.stopPropagation(); e.preventDefault(); return; }
    pressed = { at, what };
  }, true);
  if (store.recall(TOURED) !== true && (room.start.fresh || typeof store.recall(TOUR_AT) === 'number')) due = true;
  show();
  // After the router has put the screen on the page, or it would close the box again. Without a server the game knows that only after a moment.
  if (!ships.length && store.recall(WELCOMED) !== true) void app.asked.then(() => setTimeout(() => { if (el.isConnected && !ships.length && !document.querySelector('dialog[open]')) void greet(); }, 60));
  requestAnimationFrame(() => list.querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }));

  let progress = JSON.stringify(store.progress()), lasting = store.lasting;
  const stop = store.onChange(() => {
    // Ships never change in place, so a changed one is another object.
    const next = all(), p = JSON.stringify(store.progress());
    if (p === progress && lasting === store.lasting && next.length === ships.length && next.every((s, i) => s === ships[i])) return;
    progress = p; lasting = store.lasting; ships = next; show();
  });
  const sight = () => { const s = ships.find((x) => x.id === chosen); return { state: { chosen: s?.id }, ...(s?.picture && { scan: s.picture }) }; };
  return { el, title: room.title, report: sight, leave() { if (tour?.step?.id === 'on') endTour(); stop(); deck.stop(); } };
}
