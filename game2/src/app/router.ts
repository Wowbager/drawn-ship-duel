/** Puts one screen at a time on the page and keeps the browser's back button honest. */
import { addressOf, BATTLE, parseAddress } from './address.ts';
import { troubleScreen } from './trouble.ts';
import type { App, Route, Screen, ScreenOf } from './types.ts';
import { closeDialogs } from './ui.ts';

export type Loader = (name: Route['screen']) => Promise<{ create: ScreenOf<Route['screen']> }>;
/** Kept with every entry in the browser's history: its place in the row, the address before it, and for a fight where leaving it goes. */
type Entry = { i: number; prev: string | null; back?: string };

const GAME = 'Drawn ship duel';

export class Router {
  private host: HTMLElement; private app: App; private load: Loader; private before: (r: Route) => Promise<void>;
  private screen: Screen | null = null;
  private entry: Entry = { i: 0, prev: null };
  private address = '';
  private route: Route = { screen: 'home' };
  /** Counts attempts to show something, so that a slow screen can't appear after a newer one. */
  private turn = 0;
  private asking = false;
  /** Set while we move through the history ourselves. */
  private quietMove: (() => void) | null = null;
  private sure = false;
  private scrolls = new Map<number, number>();

  constructor(host: HTMLElement, app: App, load: Loader, before: (r: Route) => Promise<void>) { this.host = host; this.app = app; this.load = load; this.before = before; }

  start() {
    history.scrollRestoration = 'manual';
    this.entry = this.known(history.state) ?? { i: 0, prev: null };
    addEventListener('popstate', () => this.popped());
    return this.arrive({ first: true });
  }

  /** Every change made by the game itself. */
  async go(route: Route, how: { replace?: boolean } = {}) {
    const to = addressOf(route), battle = route.screen === 'battle';
    if (!(await this.allowed())) return;
    // Going "on" to where we came from is going back, so the history doesn't pile up.
    if (how.replace && !battle && this.entry.prev === to) { this.sure = true; history.back(); return; }
    const same = how.replace || to === this.address;
    this.scrolls.set(this.entry.i, scrollY);
    this.entry = { i: this.entry.i + (same ? 0 : 1), prev: same ? this.entry.prev : this.address, ...(battle && { back: addressOf(route.battle.back) }) };
    history[same ? 'replaceState' : 'pushState'](this.entry, '', to);
    this.address = to;
    await this.show(route);
  }
  /** The screen before this one in the history. A fight has no address, so after one this is null. */
  from(): Route | null { return this.entry.prev === null ? null : parseAddress(this.entry.prev); }

  /** What is on the page now, for a bug report. */
  now(): { route: Route; screen: Screen | null } { return { route: this.route, screen: this.screen }; }

  private known(state: unknown): Entry | null { const s = state as Entry | null; return s && typeof s.i === 'number' ? s : null; }

  /** True when the screen on show lets go. */
  private async allowed(): Promise<boolean> {
    if (this.sure) { this.sure = false; return true; }
    if (this.asking) return false;
    this.asking = true;
    try { return (await this.screen?.mayLeave?.()) ?? true; } finally { this.asking = false; }
  }

  private async popped() {
    if (this.quietMove) { this.quietMove(); return; }
    let next = this.known(history.state);
    // A typed address or a plain link: the browser made a new entry without our notes.
    const made = !next;
    if (!next) { next = { i: this.entry.i + 1, prev: this.address }; history.replaceState(next, '', location.hash || '#/'); }
    const by = next.i - this.entry.i, target = location.hash;
    if (!this.sure && this.screen?.mayLeave && by) {
      // The browser has moved already. Step back to where the player still is, then ask.
      await this.move(-by);
      if (!(await this.allowed())) return;
      if (made) { this.sure = true; await this.go(parseAddress(target) ?? { screen: 'home' }); return; }
      await this.move(by);
    }
    this.sure = false;
    this.scrolls.set(this.entry.i, scrollY);
    this.entry = next;
    await this.arrive({ scroll: made ? 0 : this.scrolls.get(next.i) });
  }
  private move(by: number) { return new Promise<void>((done) => { this.quietMove = () => { this.quietMove = null; done(); }; history.go(by); }); }

  /** Shows whatever the address bar says. */
  private async arrive(how: { first?: boolean; scroll?: number }) {
    let route = parseAddress(location.hash);
    if (!route) {
      // A fight that was reloaded or stepped forward into is over; its mode is the best place to be.
      const back = location.hash === BATTLE ? this.entry.back : undefined;
      route = (back && parseAddress(back)) || { screen: 'home' };
      this.entry = { i: this.entry.i, prev: this.entry.prev };
      history.replaceState(this.entry, '', addressOf(route));
    } else history.replaceState(this.entry, '', location.hash || '#/');
    this.address = location.hash || '#/';
    await this.show(route, how);
  }

  private async show(route: Route, how: { first?: boolean; scroll?: number } = {}) {
    const turn = ++this.turn, old = this.screen, late = () => turn !== this.turn;
    this.host.setAttribute('aria-busy', 'true');
    let next: Screen | null = null;
    const leave = () => { if (this.screen !== old || !old) return; this.screen = null; try { old.leave?.(); } catch (e) { console.error(e); } };
    try {
      const [module] = await Promise.all([this.load(route.screen), this.before(route)]);
      if (late()) return;
      leave();
      closeDialogs();
      next = await module.create(this.app, route as never);
    } catch (e) {
      console.error(e);
      if (late()) return;
      leave();
      next = troubleScreen(this.app, e, () => void this.show(route));
    }
    if (late()) { next.leave?.(); return; }
    this.screen = next; this.route = route;
    next.el.classList.add('screen', `screen-${route.screen}`);
    this.host.replaceChildren(next.el);
    this.host.removeAttribute('aria-busy');
    // The ship was put in the fleet. Kept in the address, it would come back on every later visit.
    if (route.screen === 'quick' && route.ship) { this.address = addressOf({ screen: 'quick' }); history.replaceState(this.entry, '', this.address); }
    // The question about the next ship was asked. It shouldn't come back when the page is reloaded.
    if (route.screen === 'shipyard' && route.fresh) { this.address = addressOf({ screen: 'shipyard' }); history.replaceState(this.entry, '', this.address); }
    document.title = next.title === GAME ? GAME : `${next.title} · ${GAME}`;
    scrollTo(0, how.scroll ?? 0);
    if (how.first) return;
    // So that screen readers and the Tab key start at the top of the new screen.
    const start = next.el.querySelector<HTMLElement>('[data-start], h1') ?? next.el;
    if (!next.el.contains(document.activeElement) || document.activeElement === document.body) { if (!start.hasAttribute('tabindex')) start.tabIndex = -1; start.focus({ preventScroll: true }); }
  }
}
