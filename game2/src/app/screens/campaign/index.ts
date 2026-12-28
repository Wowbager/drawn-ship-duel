/** The map: the home of the campaign. Pick a fight here, then get ready for it. */
import './campaign.css';
import { ENEMIES } from '../../../core/content/index.ts';
import { enemiesOf, isEndReached, isFinished, isOpen, isSectorOpen, isWon, limitText, missionById, missionsWon, nextMission, rewardFor, SECTORS, type Mission, type Progress, type SectorId } from '../../../core/campaign/progress.ts';
import { find, fleetFor, isBuilt, type BuiltShip } from '../../campaign/fleet.ts';
import { pickedMission, pickMission } from '../../campaign/picked.ts';
import { NEW_SHIP, roomFor, roomInWords } from '../../campaign/room.ts';
import { aboutMission, left } from '../../campaign/news.ts';
import { Scout } from '../../campaign/scout.ts';
import { waitFor } from '../../campaign/waiting.ts';
import { flightDeck } from '../../flight.ts';
import { feet, placeFrame } from '../../game-frame.ts';
import { inWords } from '../../materials.ts';
import { button, tabs } from '../../pieces.ts';
import type { ScreenOf } from '../../types.ts';
import { h, isCalm, plural } from '../../ui.ts';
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
  const place = h('div', { class: 'place-of-map' }), sectors = h('div', { class: 'sectors' }), another = h('div', { class: 'note warning another' }), about = h('section', { class: 'window about', 'aria-live': 'polite' });
  const built = () => store.ships('campaign').filter(isBuilt);
  let lead: BuiltShip['build'] | undefined;
  const setLead = () => { const all = built(); lead = find(all, fleetFor(store.recall('campaign.fleets'), all, p, picked)[0] ?? '')?.build ?? all[0]?.build; };

  /** The ship the player would fly travels to the fight that is looked at and circles it. */
  const scout = new Scout(), deck = flightDeck((t, w, tall) => {
    const b = deck.el.getBoundingClientRect(), mark = (id: string) => { const m = missionById(id), a = m && map?.mark(m)?.getBoundingClientRect(); return a ? { x: a.left + a.width / 2 - b.left, y: a.top + a.height / 2 - b.top } : null; };
    const upright = w <= 760, area = place.getBoundingClientRect();
    return scout.parts({ w, h: tall, t, calm: isCalm(), mark, upright, end: upright ? area.bottom - b.top : area.right - b.left, shown: deck.shown });
  });

  function choose(m: Mission) {
    const moved = m.sector !== picked.sector;
    picked = m; pickMission(store, m);
    if (moved) drawMap(); else map.choose(m);
    drawAbout();
    // Trails belong to the sector they were flown in. A picture that stands still has to be drawn again anyway.
    if (moved || isCalm()) deck.clear();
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
  /** Many never find out by themselves that they can have more than one ship, so the map says it as soon as it is true. */
  function drawRoom() {
    const r = roomFor(store);
    another.hidden = !r || r.short > 0;
    if (r) another.replaceChildren(h('p', null, roomInWords(r)), button(NEW_SHIP.label, () => app.go(NEW_SHIP.route)));
  }
  function drawAbout() {
    setLead(); scout.send(lead ?? null, picked); drawRoom();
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
      !any && h('p', { class: 'hot gap' }, 'You have no ship yet. Build one in the hangar first. You have the metal for it.')), feet(
      any ? button('Get ready', () => app.go({ screen: 'ready', mission: m.id }), 'main', { disabled: !open }) : button('Go to the hangar', () => app.go({ screen: 'shipyard' }), 'main')));
  }

  drawMap(); drawAbout();
  const seen = () => JSON.stringify([store.progress(), store.ships('campaign').map((s) => [s.id, s.build])]);
  let was = seen();
  const stop = store.onChange(() => { if (seen() === was) return; was = seen(); p = store.progress(); if (!isOpen(p, picked)) { picked = pickedMission(store, p); pickMission(store, picked); } drawMap(); drawAbout(); });
  return {
    title: 'Map', leave() { stop(); deck.stop(); },
    el: placeFrame(app, 'campaign', 'campaign', { title: 'Map' }, h('div', { class: 'grid', 'aria-hidden': true }), place, deck.el, h('div', { class: 'above' }, sectors, another), about),
  };
};
