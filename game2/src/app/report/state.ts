/** The game state in a report. Only what is listed here is ever sent; ids and names go through hide.ts. */
import type { Place, SavedShip, Store } from '../store/types.ts';
import type { Sight } from '../types.ts';
import { lastErrors } from './errors.ts';
import { hidden, hider, type Hide } from './hide.ts';

declare const __BUILD__: string | undefined;
const BUILD = typeof __BUILD__ === 'undefined' ? 'development' : __BUILD__;
/** Characters. The server takes 200 000. */
const MOST = 190_000;
/** What the screens remember that may explain a bug. */
const MEMOS = ['campaign.mission', 'campaign.fleets', 'quick', 'battle.count', 'tips'];

const both = (store: Pick<Store, 'ships'>): SavedShip[] => (['campaign', 'quick'] as Place[]).flatMap((p) => store.ships(p));
/** `more` are names of ships that aren't saved here, such as one that just came through a link. */
export const hiderFor = (store: Pick<Store, 'ships'>, known?: ReadonlySet<string>, more: readonly string[] = []): Hide =>
  hider([...both(store).map((s) => ({ id: s.id, names: [s.design.name, s.original.name, ...(s.build ? [s.build.design.name] : [])] })), ...more.map((n) => ({ id: '', names: [n] }))], known);

/** Only the kind of browser and its main version: the full text would tell people apart. */
export function browserOf(agent: string): { browser: string; system: string } {
  const find = (list: [string, RegExp][]) => { for (const [name, r] of list) { const m = r.exec(agent); if (m) return m[1] ? `${name} ${m[1]}` : name; } return 'other'; };
  return {
    browser: find([['Edge', /Edg\w*\/(\d+)/], ['Opera', /OPR\/(\d+)/], ['Samsung', /SamsungBrowser\/(\d+)/], ['Firefox', /(?:Firefox|FxiOS)\/(\d+)/], ['Chrome', /(?:Chrome|CriOS)\/(\d+)/], ['Safari', /Version\/(\d+)[\d.]* .*Safari/]]),
    system: find([['iPhone', /iPhone/], ['iPad', /iPad/], ['Android', /Android/], ['Windows', /Windows/], ['Mac', /Mac OS/], ['Linux', /Linux|CrOS/]]),
  };
}
const device = () => ({ ...browserOf(navigator.userAgent), window: `${innerWidth} x ${innerHeight}`, pixels: Math.round(devicePixelRatio * 100) / 100, touch: matchMedia('(pointer: coarse)').matches, fullScreen: !!document.fullscreenElement });

const shipOf = (s: SavedShip) => ({ id: s.id, place: s.place, source: s.source, design: s.design, mods: s.mods, build: s.build, photo: !!s.picture });
export type About = { screen: string; mission?: string; ship?: string; store: Store; server: boolean; sight: Sight };

export function stateOf(o: About, hide: Hide, now: () => object = device): Record<string, unknown> {
  const { store, sight } = o, ships = both(store).map(shipOf);
  const make = (count: number, here: unknown) => hidden({
    version: BUILD, screen: o.screen, mission: o.mission, ship: o.ship, here, errors: lastErrors(), device: now(), server: o.server, saves: store.lasting, settings: store.settings(), progress: store.progress(),
    remembered: Object.fromEntries(MEMOS.map((k) => [k, store.recall(k)])), ships: ships.slice(0, count), ...(count < ships.length && { shipsLeftOut: ships.length - count }),
  }, hide) as Record<string, unknown>;
  const fits = (s: unknown) => JSON.stringify(s).length <= MOST;
  // The ones changed last matter most.
  for (let count = ships.length; count >= 0; count = count ? Math.floor(count / 2) : -1) { const s = make(count, sight.state); if (fits(s)) return JSON.parse(JSON.stringify(s)); }
  return JSON.parse(JSON.stringify(make(0, 'too large')));
}
