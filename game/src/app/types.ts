/** How the parts of the app fit together. Every screen is a function that builds its element; the router puts it on the page. */
import type { BattleSetup, BattleState } from '../core/battle/types.ts';
import type { Store } from './store/types.ts';

/** Each route has its own address after the #, except `battle`, which only exists while it is played. */
export type Route =
  | { screen: 'home' }
  | { screen: 'intro' }
  | { screen: 'campaign' }
  | { screen: 'quick'; /** A ship to preselect: a saved id or a ready-made one. */ ship?: string }
  | { screen: 'shipyard' }
  | { screen: 'editor'; ship: string }
  | { screen: 'draw' }
  /** A ship arriving through a link. */
  | { screen: 'receive'; code: string }
  | { screen: 'guide' }
  | { screen: 'battle'; battle: BattleRequest };

/** Everything a mode has to say about a fight. The battle screen knows nothing about campaigns or duels. */
export type BattleRequest = {
  mode: 'campaign' | 'quick' | 'intro';
  /** Called again for a rematch, so it should pick a new seed. */
  setup: () => BattleSetup;
  /** The computer flies both sides. */
  watch?: boolean;
  names: [string, string];
  /** Shown at the start. */
  tip?: string;
  /** Runs once when the fight ends; says what to show. */
  ended: (state: BattleState) => { title: string; body?: HTMLElement; /** The best way on. Without it, "Fight again" is. */ next?: { label: string; route: Route } };
  /** Where leaving the fight goes. */
  back: Route;
  /** Called after every step; lets the intro follow along and show its own hints. */
  watchStep?: (state: BattleState, say: (text: string | null) => void) => void;
};

export type Screen = {
  el: HTMLElement;
  /** Shown in the browser tab. */
  title: string;
  /** Called when the screen goes away: stop cameras, timers and listeners. */
  leave?: () => void;
  /** Return false to stay, for example after asking about unsaved changes. */
  mayLeave?: () => boolean | Promise<boolean>;
};
export type App = { go: (r: Route, how?: { replace?: boolean }) => void; back: (fallback: Route) => void; store: Store; server: ServerInfo | null; /** A short message at the bottom, with an optional way to undo. */ toast: (text: string, action?: { label: string; run: () => void }) => /** Takes it away early, once its action no longer fits. */ () => void };
export type ScreenOf<K extends Route['screen']> = (app: App, route: Extract<Route, { screen: K }>) => Screen | Promise<Screen>;

/** From GET /api/info. Null when the game is opened without its server; scanning is then unavailable, everything else works. */
export type ServerInfo = { scanner: true; /** The address other devices can reach, without a trailing slash. */ publicUrl: string; /** The phone will warn about the certificate once. */ selfSigned: boolean };
