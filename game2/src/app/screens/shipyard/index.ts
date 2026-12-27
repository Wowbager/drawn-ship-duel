/** The campaign's hangar: every plan and every built ship. */
import { READY_SHIPS } from '../../../core/content/index.ts';
import { buildPrice } from '../../../core/economy/materials.ts';
import { emptyFields, whyNotBuild, type Means } from '../../../core/economy/yard.ts';
import { CLASSES, classOf } from '../../../core/ship/classes.ts';
import { campaignDock } from '../../campaign/dock.ts';
import { waitingFor, wayOn } from '../../campaign/waiting.ts';
import { howToUnlock, meansOf, nextStep, statusOf } from '../../campaign/yard.ts';
import { inWords, tooLittle } from '../../materials.ts';
import { button } from '../../pieces.ts';
import { classLine, className } from '../../ships/facts.ts';
import { hangar } from '../../ships/hangar.ts';
import { shipFile } from '../../ships/open-file.ts';
import { choosePlan, type Shelf } from '../../ships/plans.ts';
import type { SavedShip } from '../../store/types.ts';
import type { ScreenOf } from '../../types.ts';
import { h, plural } from '../../ui.ts';
import { aboutShip, shipDeeds } from './about.ts';
import { actions } from './actions.ts';

const note = (s: SavedShip) => { const now = statusOf(s), n = s.build?.copies ?? 0; return now === 'plan' ? 'Not built' : now === 'changed' ? 'Plan changed' : n > 1 ? plural(n, 'ship') : className(s.design); };
const shelves = (m: Means): Shelf[] => CLASSES.map((c) => ({
  id: c.id, name: `${c.name}s`, shut: howToUnlock(c.id, m.classes),
  ships: READY_SHIPS.filter((r) => classOf(r.design)?.id === c.id).map((r) => {
    const price = buildPrice(r.design), room = emptyFields(r.design), never = m.classes.includes(c.id) ? whyNotBuild(r.design, m) : null, why = m.classes.includes(c.id) ? never ?? tooLittle(price, m.bank)?.concat('.') : null;
    return { ...r, later: !!never, more: [room > 0 && h('p', { class: 'hot' }, `${plural(room, 'empty field')} to fill`), h('p', null, `Costs ${inWords(price)}`), why && h('small', null, why)] };
  }),
}));

export const create: ScreenOf<'shipyard'> = (game) => {
  const { store } = game;
  return hangar(game, 'campaign', (choose, app) => {
    const act = actions(app, choose), file = shipFile(app, 'campaign', (s) => choose(s.id));
    async function take() {
      const m = meansOf(store), got = await choosePlan({ title: 'Take a plan', intro: 'Good ships with room left in them. A plan is free. You pay when you build it.', shelves: shelves(m), start: m.classes.at(-1)! });
      if (got === 'file') file.open();
      const r = got && got !== 'file' && READY_SHIPS.find((x) => x.id === got.take);
      if (r) { choose(store.addShip({ place: 'campaign', source: 'copy', design: r.design, again: true }).id); app.toast(`The plan of ${r.design.name} is yours. Change it as you like.`); }
    }
    return {
      title: 'Hangar', note, flies: (s) => !!s.build, kind: (s) => classLine(s.design), shut: (c) => howToUnlock(c, meansOf(store).classes),
      empty: 'You have no ship yet. Take a plan to start with. It is free, and you have the metal to build it.',
      ways: [button('New ship from a drawing', () => app.go({ screen: 'draw' })), button('Take a plan', () => void take(), '', { 'aria-haspopup': 'dialog' }), file.el],
      about: (s) => aboutShip(s, meansOf(store), act),
      deeds: (s) => shipDeeds(s, meansOf(store), act),
      // The way on is the main thing once the ship is built. Without any ship there is only one thing to do.
      dock: (s) => { const on = wayOn(store.progress()); return campaignDock(app, 'hangar', !s ? button('Take a plan', () => void take(), 'main', { 'aria-haspopup': 'dialog' })
        : (waitingFor() || store.ships('campaign').some((x) => x.build)) && button(on.label, () => app.go(on.route), nextStep(s, meansOf(store)) ? '' : 'main', { 'data-k': 'on' })); },
    };
  });
};
