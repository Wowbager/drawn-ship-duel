/** How the parts of the app fit together. Every screen is a function that builds its element; the router puts it on the page. */
import type { BattleSetup, BattleState } from '../core/battle/types.ts';
import type { Place, Store } from './store/types.ts';

/** Each route has its own address after the #, except `battle`, which only exists while it is played. */
export type Route =
  | { screen: 'home' }
  | { screen: 'intro' }
  /** The campaign's map, which is its home. */
  | { screen: 'campaign' }
  /** Choosing who flies a mission. */
  | { screen: 'ready'; mission: string }
  | { screen: 'quick'; /** A ship to preselect: a saved id or a ready-made one. */ ship?: string }
  /** The hangar of the campaign: plans and built ships. */
  | { screen: 'shipyard'; /** Ask at once how the next ship is made. */ fresh?: true }
  /** The campaign's materials: what there is and where more comes from. */
  | { screen: 'storage' }
  /** The hangar of quick battles. Nothing there costs anything. */
  | { screen: 'hangar' }
  /** The shipyard, where one ship is changed, of either hangar. */
  | { screen: 'editor'; ship: string; tab?: 'mods' }
  /** `place` is where the finished ship goes. */
  | { screen: 'draw'; place?: Place; /** Begin with how to draw. */ help?: true }
  /** A ship arriving through a link. */
  | { screen: 'receive'; code: string }
  | { screen: 'guide' }
  | { screen: 'battle'; battle: BattleRequest };

/** Everything a mode has to say about a fight. The battle screen knows nothing about campaigns or duels. */
export type BattleRequest = {
  mode: 'campaign' | 'quick' | 'intro' | 'test';
  /** Called again for a rematch, so it should pick a new seed. */
  setup: () => BattleSetup;
  /** The computer flies both sides. */
  watch?: boolean;
  names: [string, string];
  /** Shown at the start. */
  tip?: string;
  /** Runs once when the fight ends; says what to show. */
  ended: (state: BattleState) => { title: string; body?: HTMLElement; /** The best way on. Without it, "Fight again" is. */ next?: { label: string; route: Route }; /** Something even better to do now. It becomes the main button, and the others stay. */ first?: { label: string; route: Route } };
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
  /** What a bug report may add from here, if the player wants that (report/index.ts). Without it there is still the general state of the game. */
  report?: () => Sight;
};
/** `state` is plain JSON; names and ids of ships are taken out later. `scan` is the photo this screen is about. `names` are ships that aren't saved here. `repaint` draws a WebGL picture again, so that it can be copied. */
export type Sight = { state?: Record<string, unknown>; scan?: Blob; names?: readonly string[]; repaint?: () => void };
export type App = { go: (r: Route, how?: { replace?: boolean }) => void; /** The screen this one was opened from, or null. */ from: () => Route | null; store: Store; /** Opens the box for reporting a bug. */ report: () => void; server: ServerInfo | null; /** Settles once we know whether there is a server. */ asked: Promise<unknown>; /** A short message at the bottom, with an optional way to undo. */ toast: (text: string, action?: { label: string; run: () => void }) => /** Takes it away early, once its action no longer fits. */ () => void };
export type ScreenOf<K extends Route['screen']> = (app: App, route: Extract<Route, { screen: K }>) => Screen | Promise<Screen>;

/** From GET /api/info. Null when the game is opened without its server; scanning is then unavailable, everything else works. */
export type ServerInfo = { scanner: true; /** The address other devices can reach, without a trailing slash. */ publicUrl: string; /** The phone will warn about the certificate once. */ selfSigned: boolean; /** Photos and corrections are kept on the server, and players are told so. */ keeps?: boolean; /** Days until a bug report is deleted. 0 or missing: no limit. */ bugDays?: number; /** Where the game is on each network this computer is on. Empty behind a proxy. */ addresses: { local?: string; tailscale?: string } };
