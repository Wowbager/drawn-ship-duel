/** Getting ready: who flies this fight. Both fleets already face each other behind the windows. */
import './ready.css';
import '../../campaign/news.css';
import { ENEMIES } from '../../../core/content/index.ts';
import { enemiesOf, limitText, metalOf, missionById, MIXED, mostPoints, mostShips, rewardFor, whyNotFly } from '../../../core/campaign/progress.ts';
import { add, count, designs, entrants, fleetFor, isBuilt, lead, remove, shortWhyNot, used, whyNotAdd, wishFor, type BuiltShip, type Fleet } from '../../campaign/fleet.ts';
import { missionFight } from '../../campaign/mission-fight.ts';
import { aboutMission, news } from '../../campaign/news.ts';
import { pickedMission, pickMission } from '../../campaign/picked.ts';
import { NEW_SHIP, roomFor } from '../../campaign/room.ts';
import { statusOf } from '../../campaign/yard.ts';
import { waitFor } from '../../campaign/waiting.ts';
import { facing, flightDeck } from '../../flight.ts';
import { feet, placeFrame } from '../../game-frame.ts';
import { inWords } from '../../materials.ts';
import { button } from '../../pieces.ts';
import { album } from '../../ships/ship-card.ts';
import type { ScreenOf } from '../../types.ts';
import { counter, h } from '../../ui.ts';

export const create: ScreenOf<'ready'> = (app, route) => {
  const { store } = app, m = missionById(route.mission) ?? pickedMission(store, store.progress());
  waitFor(m); pickMission(store, m);
  let p = store.progress(), ships = store.ships('campaign').filter(isBuilt), fleet = fleetFor(store.recall('campaign.fleets'), ships, p, m);
  const title = h('h2'), list = h('div', { class: 'scroll' }), reward = h('p', { class: 'hot' }), note = h('p', { class: 'why hot', role: 'status' }), space = h('div', { class: 'space' });
  /** Stands beside the ships, because that is where another one is missing. */
  const more = button(NEW_SHIP.label, () => app.go(NEW_SHIP.route), '', { 'data-k': 'more-ships' }), another = feet(more);
  const fight = button('Fight', () => go(), 'main'), picture = album();
  // The enemies don't change while the fleet is chosen.
  const foes = () => enemiesOf(p, m).map((id) => ({ design: ENEMIES[id].design, coat: { metal: metalOf(id), mods: ENEMIES[id].mods } }));
  let against = foes();
  const deck = flightDeck((t, w, tall) => {
    const a = deck.el.getBoundingClientRect(), b = space.getBoundingClientRect(), side = entrants(fleet, ships).map((e) => ({ design: e.design, coat: { mods: e.mods } }));
    return facing(side, against, { x: b.left - a.left, y: b.top - a.top, w: Math.min(w, b.width), h: Math.min(tall, b.height) }, t);
  });

  function change(f: Fleet) { fleet = f; store.remember('campaign.fleets', wishFor(store.recall('campaign.fleets'), f, ships, m)); show(); }
  const alone = mostShips(m) === 1;
  /** Pressing a ship sends it or keeps it home; where only one may fly, it takes the other's place. With several copies there is a counter beside it. */
  function row(s: BuiltShip) {
    const n = count(fleet, s.id), from = alone && !count(fleet, s.id) ? [] : fleet, why = whyNotAdd(from, ships, s.id, p, m), first = fleet[0] === s.id, d = s.build.design;
    const tally = s.build.copies > 1 && !alone ? counter({ name: d.name, change: (by) => change(by > 0 ? add(fleet, ships, s.id, p, m) : remove(fleet, s.id)) }) : null;
    tally?.set(n, !why);
    tally?.el.querySelectorAll('button').forEach((b, i) => { b.dataset.k = `${i ? 'more' : 'less'} ${s.id}`; });
    const word = first ? 'You fly this' : n ? 'Flies' : why ? shortWhyNot(from, ships, s.id, p, m) : 'Stays';
    return h('div', { class: 'pick' },
      h('button', { type: 'button', class: 'row', 'data-k': s.id, 'aria-pressed': n > 0, 'aria-disabled': !n && !!why, title: !n && why ? why : undefined, onclick: () => { if (n) change(fleet.filter((k) => k !== s.id)); else if (!why) change(add(from, ships, s.id, p, m)); else note.textContent = title.textContent = why; } },
        picture(s.id, d, { mods: s.build.mods }), h('span', null, d.name, statusOf(s) === 'changed' && h('small', { style: 'display:block' }, 'Flies as it was built')), h('em', null, word)),
      n > 0 && !first && button('Fly it', () => change(lead(fleet, fleet.indexOf(s.id))), 'side', { 'data-k': `lead ${s.id}`, 'aria-label': `Fly ${d.name} yourself` }), tally?.el);
  }
  /** Ships that may not come at all stand last. */
  const barred = (s: BuiltShip) => Number(!!whyNotAdd([], ships, s.id, p, m));
  function show() {
    const none = !fleet.length && ships.length > 0 && ships.every(barred);
    const k = (document.activeElement as HTMLElement | null)?.dataset.k, at = list.scrollTop, why = whyNotFly(p, m, designs(fleet, ships)), r = rewardFor(p, m, designs(fleet, ships)), extra = Math.round((r.bonus - 1) * 100);
    title.textContent = why ? `Who flies? ${none ? 'None of them may' : why}` : alone ? 'Who flies? One ship only' : `Who flies? ${used(fleet, ships)} of ${mostPoints(p, m)} places used`;
    list.replaceChildren(...[...ships].sort((a, b) => barred(a) - barred(b)).map(row));
    list.scrollTop = at;
    // A button that is gone or off now hands the focus to its ship.
    const rowButton = (key: string) => list.querySelector<HTMLElement>(`[data-k="${CSS.escape(key)}"]:not(:disabled)`);
    if (k) (rowButton(k) ?? rowButton(k.replace(/^(more|less|lead) /, '')))?.focus({ preventScroll: true });
    reward.textContent = `Reward: ${inWords(r.stock)}`;
    note.textContent = none ? `None of your ships may fly here. ${limitText(m) ?? ''} Build one in the hangar.` : why ?? (alone ? '' : extra ? `Your mixed fleet brings ${extra}% more.` : `Each different ship you add brings ${Math.round(MIXED.each * 100)}% more.`);
    fight.disabled = !!why;
    another.hidden = alone || roomFor(store)?.short !== 0;
    deck.refresh();
  }
  function go() {
    if (fight.disabled) return;
    fight.disabled = true;
    const places = used(fleet, ships);
    app.go({ screen: 'battle', battle: missionFight(store, m, entrants(fleet, ships), (r) => news(r, store.progress(), places, roomFor(store))) });
  }

  show();
  const seen = () => JSON.stringify([store.progress(), store.ships('campaign').map((s) => [s.id, s.build])]);
  let was = seen();
  const stop = store.onChange(() => { if (seen() === was) return; was = seen(); p = store.progress(); ships = store.ships('campaign').filter(isBuilt); fleet = fleetFor(store.recall('campaign.fleets'), ships, p, m); against = foes(); show(); });
  const n = enemiesOf(p, m).length, limit = limitText(m);
  return {
    title: `Get ready for ${m.name}`, leave() { stop(); deck.stop(); },
    el: placeFrame(app, 'ready', 'campaign', { title: m.name }, deck.el, space,
        h('section', { class: 'window who' }, title, ships.length ? list : h('p', null, 'You have no ship to fly. Build one in the hangar first.'), another),
        h('section', { class: 'window foes' }, h('h2', null, `Enemies: ${n === 1 ? 'one ship' : `${n} ships`}`), h('div', { class: 'scroll' }, h('p', null, aboutMission(p, m)), limit && h('p', { class: 'gap' }, limit), h('div', { class: 'gap' }, reward, note)), feet(fight))),
  };
};
