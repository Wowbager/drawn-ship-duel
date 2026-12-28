/** What stands after the # in the address bar, for every screen that has one. */
import type { Route } from './types.ts';

const text = (v: string) => { try { return decodeURIComponent(v); } catch { return ''; } };

/** Null for an address the game doesn't know. */
export function parseAddress(hash: string): Route | null {
  const [path, query = ''] = hash.replace(/^#?\/?/, '').split(/\?(.*)/s), [name, ...rest] = path.split('/'), more = rest.join('/'), ask = new URLSearchParams(query);
  if (name === 'edit') { const ship = text(more); return ship ? { screen: 'editor', ship, ...(ask.get('tab') === 'mods' && { tab: 'mods' as const }) } : null; }
  if (name === 'ship') { const code = text(more); return code ? { screen: 'receive', code } : null; }
  if (name === 'ready') { const mission = text(more); return mission ? { screen: 'ready', mission } : { screen: 'campaign' }; }
  if (more) return null;
  switch (name) {
    case '': return { screen: 'home' };
    case 'quick': { const ship = ask.get('ship'); return ship ? { screen: 'quick', ship } : { screen: 'quick' }; }
    case 'draw': return { screen: 'draw', ...(ask.get('for') === 'quick' && { place: 'quick' as const }), ...(ask.has('help') && { help: true as const }) };
    case 'shipyard': return { screen: 'shipyard', ...(ask.has('new') && { fresh: true as const }) };
    case 'intro': case 'campaign': case 'storage': case 'hangar': case 'guide': return { screen: name };
    default: return null;
  }
}

/** A fight has no address of its own: it can't be shared or reloaded. */
export const BATTLE = '#/battle';
export function addressOf(r: Route): string {
  switch (r.screen) {
    case 'home': return '#/';
    case 'editor': return `#/edit/${encodeURIComponent(r.ship)}${r.tab ? `?tab=${r.tab}` : ''}`;
    case 'ready': return `#/ready/${encodeURIComponent(r.mission)}`;
    case 'receive': return `#/ship/${encodeURIComponent(r.code)}`;
    case 'quick': return r.ship ? `#/quick?ship=${encodeURIComponent(r.ship)}` : '#/quick';
    case 'draw': { const ask = [r.place === 'quick' && 'for=quick', r.help && 'help'].filter(Boolean).join('&'); return ask ? `#/draw?${ask}` : '#/draw'; }
    case 'shipyard': return r.fresh ? '#/shipyard?new' : '#/shipyard';
    case 'battle': return BATTLE;
    default: return `#/${r.screen}`;
  }
}
