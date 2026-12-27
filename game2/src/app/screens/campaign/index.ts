/** The map: the home of the campaign. Pick a fight here, then get ready for it. */
import './campaign.css';
import { ENEMIES } from '../../../core/content/index.ts';
import { enemiesOf, isEndReached, isFinished, isOpen, isSectorOpen, isWon, limitText, missionsWon, nextMission, rewardFor, SECTORS, type Mission, type Progress, type SectorId } from '../../../core/campaign/progress.ts';
import { campaignDock } from '../../campaign/dock.ts';
import { find, fleetFor, isBuilt, type BuiltShip } from '../../campaign/fleet.ts';
import { pickedMission, pickMission } from '../../campaign/picked.ts';
import { aboutMission, left } from '../../campaign/news.ts';
import { waitFor } from '../../campaign/waiting.ts';
import { flightDeck } from '../../flight.ts';
import { inWords } from '../../materials.ts';
import { button, extent, tabs } from '../../pieces.ts';
import type { ScreenOf } from '../../types.ts';
import { h, plural } from '../../ui.ts';
import { before, missionsIn, SECTOR_IDS, starMap, type StarMap } from './map.ts';

/** Such as "3 Nib and one Dot". */
export function crowd(p: Progress, m: Mission): string {
  const ids = enemiesOf(p, m), kinds = [...new Set(ids)].map((id) => { const n = ids.filter((k) => k === id).length; return n > 1 ? `${n} ${ENEMIES[id].design.name}` : `one ${ENEMIES[id].design.name}`; });
  return kinds.length > 1 ? `${kinds.slice(0, -1).join(', ')} and ${kinds.at(-1)}` : kinds[0];
}

export const create: ScreenOf<'campaign'> = (app) => {
  const { store } = app;
  waitFor(null);
  let p = store.progress(), picked = pickedMission(store, p), map: StarMap;
  pickMission(store, picked);
  const place = h('div', { class: 'place-of-map' }), sectors = h('div', { class: 'sectors' }), about = h('section', { class: 'window about', 'aria-live': 'polite' }), foot = h('div', { class: 'foot' });
  const built = () => store.ships('campaign').filter(isBuilt);
  let lead: BuiltShip['build'] | undefined;
  const setLead = () => { const all = built(); lead = find(all, fleetFor(store.recall('campaign.fleets'), all, p, picked)[0] ?? '')?.build ?? all[0]?.build; };

  /** The ship the player would fly circles the fight that is looked at. */
  const deck = flightDeck((t) => {
    const mark = map?.mark(picked), ship = lead;
    if (!mark || !ship) return [];
    const a = mark.getBoundingClientRect(), b = deck.el.getBoundingClientRect(), turn = t * 0.55 + 3.6, e = extent(ship.design), r = Math.min(66, b.width * 0.12);
    return [{ key: 'scout', design: ship.design, coat: { mods: ship.mods }, x: a.left + a.width / 2 - b.left + Math.cos(turn) * r, y: a.top + a.height / 2 - b.top + Math.sin(turn) * r, angle: turn + Math.PI, zoom: Math.min(6, (b.width < 760 ? 32 : 44) / Math.max(e.w, e.h)), push: 0.9 }];
  });

  function choose(m: Mission) {
    const moved = m.sector !== picked.sector;
    picked = m; pickMission(store, m);
    if (moved) drawMap(); else map.choose(m);
    drawAbout(); deck.clear();
  }
  /** Where to look first in a sector. */
  function startIn(s: SectorId): Mission { const next = nextMission(p), all = missionsIn(s); return next.sector === s ? next : all.find((m) => isOpen(p, m) && !isWon(p, m.id)) ?? (isSectorOpen(p, s) ? all[all.length - 1] : all[0]); }
  function drawMap() {
    const s = picked.sector, all = missionsIn(s);
    sectors.replaceChildren(SECTOR_IDS.length < 2 ? h('h2', null, SECTORS[s].name) : tabs('Sectors', SECTOR_IDS.map((id) => [id, SECTORS[id].name] as const), s, (to) => { choose(startIn(to)); sectors.querySelector<HTMLElement>(`[data-tab=${to}]`)?.focus(); }),
      h('p', { class: 'soft' }, isSectorOpen(p, s) ? `${SECTORS[s].about} ${missionsWon(p, s)} of ${all.length} won.` : `Win ${before(all[0])} to get here.`));
    map = starMap(p, s, choose);
    place.replaceChildren(map.el);
    map.choose(picked);
  }
  function drawAbout() {
    setLead();
    const m = picked, open = isOpen(p, m), limit = limitText(m), r = rewardFor(p, m, []), any = built().length > 0;
    about.replaceChildren(h('h2', null, m.name), h('div', { class: 'scroll' },
      !open && h('p', { class: 'hot' }, `Win ${before(m)} first.`),
      h('p', null, aboutMission(p, m)),
      h('p', { class: 'gap' }, `Enemies: ${crowd(p, m)}.`),
      h('p', { class: 'hot' }, `Reward: ${inWords(r.stock)}`),
      r.command > 0 && h('p', { class: 'hot' }, `${plural(r.command, 'more place', 'more places')} in your fleet`),
      r.unlocks && h('p', { class: 'hot' }, `You learn to build ${r.unlocks}s`),
      limit && h('p', { class: 'gap' }, limit),
      isEndReached(p) && h('p', { class: 'gap' }, isFinished(p) ? 'The whole map is yours. New patrols still come by.' : `The map is yours. ${left(p)}`),
      !any && h('p', { class: 'hot gap' }, 'You have no ship yet. Build one in the hangar first. You have the metal for it.')));
    foot.replaceChildren(campaignDock(app, 'map', button('Menu', () => app.go({ screen: 'home' })),
      any ? button('Get ready', () => app.go({ screen: 'ready', mission: m.id }), 'main', { disabled: !open }) : button('Build a ship', () => app.go({ screen: 'shipyard' }), 'main')));
  }

  drawMap(); drawAbout();
  const seen = () => JSON.stringify([store.progress(), built().map((s) => [s.id, s.build])]);
  let was = seen();
  const stop = store.onChange(() => { if (seen() === was) return; was = seen(); p = store.progress(); if (!isOpen(p, picked)) { picked = pickedMission(store, p); pickMission(store, picked); } drawMap(); drawAbout(); });
  return {
    title: 'Map', leave() { stop(); deck.stop(); },
    el: h('main', { class: 'deck' }, h('div', { class: 'room' }, h('h1', { class: 'sr-only' }, 'Map'), h('div', { class: 'grid', 'aria-hidden': true }), place, deck.el, sectors, about), foot),
  };
};
