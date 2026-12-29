/** The campaign's hangar: every plan and every built ship. */
import { READY_SHIPS } from '../../../core/content/index.ts';
import { missionsWon } from '../../../core/campaign/progress.ts';
import { buildPrice } from '../../../core/economy/materials.ts';
import { emptyFields, whyNotBuild, type Means } from '../../../core/economy/yard.ts';
import { CLASSES, classOf } from '../../../core/ship/classes.ts';
import { adviceFor } from '../../campaign/next.ts';
import { NEW_SHIP, roomFor } from '../../campaign/room.ts';
import { waitingFor, wayOn } from '../../campaign/waiting.ts';
import { howToUnlock, meansOf, nextStep, statusOf } from '../../campaign/yard.ts';
import { inWords, tooLittle } from '../../materials.ts';
import { button } from '../../pieces.ts';
import { classLine, className } from '../../ships/facts.ts';
import { hangar } from '../../ships/hangar.ts';
import { shipFile } from '../../ships/open-file.ts';
import { choosePlan, type Shelf } from '../../ships/plans.ts';
import type { SavedShip } from '../../store/types.ts';
import { tipsOn } from '../../tips-on.ts';
import type { ScreenOf } from '../../types.ts';
import { dialog, h, plural } from '../../ui.ts';
import { aboutShip, shipDeeds } from './about.ts';
import { actions } from './actions.ts';

/** Slow to run dry, cheap, and with two fields to fill. */
const FIRST = 'wasp';
const note = (s: SavedShip) => { const now = statusOf(s), n = s.build?.copies ?? 0; return now === 'plan' ? 'Not built' : now === 'changed' ? 'Plan changed' : n > 1 ? plural(n, 'ship') : className(s.design); };
/** `first`: the player has never built a ship. */
const shelves = (m: Means, first: boolean): Shelf[] => CLASSES.map((c) => ({
  id: c.id, name: `${c.name}s`, shut: howToUnlock(c.id, m.classes),
  ships: READY_SHIPS.filter((r) => classOf(r.design)?.id === c.id).map((r) => {
    const price = buildPrice(r.design), room = emptyFields(r.design), never = m.classes.includes(c.id) ? whyNotBuild(r.design, m) : null, why = m.classes.includes(c.id) ? never ?? tooLittle(price, m.bank)?.concat('.') : null;
    return { ...r, later: !!never, more: [first && r.id === FIRST && h('p', { class: 'hot' }, 'A good first ship'), room > 0 && h('p', { class: 'hot' }, `${plural(room, 'empty field')} to fill`), h('p', null, `Costs ${inWords(price)}`), why && h('small', null, why)] };
  }),
}));

export const create: ScreenOf<'shipyard'> = (game, route) => {
  const { store } = game;
  let ask = async () => {};
  const screen = hangar(game, 'campaign', (choose, app) => {
    const act = actions(app, choose), file = shipFile(app, 'campaign', (s) => choose(s.id));
    async function take() {
      const m = meansOf(store), got = await choosePlan({ title: 'Take a plan', intro: 'Good ships with room left in them. A plan is free. You pay when you build it.', shelves: shelves(m, !store.ships('campaign').some((s) => s.build)), start: m.classes.at(-1)! });
      if (got === 'file') file.open();
      const r = got && got !== 'file' && READY_SHIPS.find((x) => x.id === got.take);
      if (r) { const fresh = !store.ships('campaign').some((s) => s.build); choose(store.addShip({ place: 'campaign', source: 'copy', design: r.design, again: true }).id); /* A new player reads what to do next beside the ship. */ if (!fresh || !tipsOn(store)) app.toast(`The plan of ${r.design.name} is yours. Change it as you like.`); }
    }
    /** The three ways to another ship in one box, for whoever was told that they can have one. */
    ask = async () => {
      const r = roomFor(store);
      if (!r || r.short) return;
      const way = await dialog({ title: NEW_SHIP.label, body: h('p', null, `You have ${store.progress().bank.metal} metal, and ${plural(r.places, 'free place')} in your fleet.`), choices: [
        ...(r.own ? [{ value: 'own' as const, label: `Build ${r.own.design.name} for ${inWords(buildPrice(r.own.design, r.own.mods))}`, look: 'main' as const }] : []),
        { value: 'draw', label: 'Draw a ship' }, { value: 'plan', label: 'Take a ready-made plan', ...(!r.own && { look: 'main' as const }) }, { value: 'no', label: 'Not now' }] });
      if (way === 'own') { choose(r.own!.id); act.build(r.own!); }
      if (way === 'draw') app.go({ screen: 'draw' });
      if (way === 'plan') void take();
    };
    const plans = button('Take a plan', () => void take(), '', { 'aria-haspopup': 'dialog' });
    const draw = button('Draw a ship', () => app.go({ screen: 'draw' }));
    return {
      title: 'Hangar', first: app.server ? draw : plans,
      start: { fresh: !missionsWon(store.progress()) && !store.ships('campaign').some((s) => s.build), build: (s) => (s.build ? 'built' : nextStep(s, meansOf(store))?.offer.why ? 'cannot' : 'can'), draw: () => app.go({ screen: 'draw' }), take: () => void take(), ready: 'Take a ready-made plan' },
      note, flies: (s) => !!s.build, kind: (s) => classLine(s.design), shut: (c) => howToUnlock(c, meansOf(store).classes),
      empty: app.server ? 'You have no ship yet. Draw one, that is the best way to play. Or take a ready-made plan.' : 'You have no ship yet. Take a plan to start with. It is free, and you have the metal to build it.',
      ways: [draw, plans, file.el],
      about: (s) => {
        // Changing the ship and taking a plan have their own buttons in sight already; a second one would only be one more to find.
        const a = adviceFor(store, s), to = a?.go?.to;
        // Said once more beside a ship that is built, where many stop because they think they are done.
        if (!nextStep(s, meansOf(store)) && roomFor(store)?.short === 0) return aboutShip(s, meansOf(store), act, { text: 'You can have more ships.', go: { label: NEW_SHIP.label, run: () => void ask() } });
        return aboutShip(s, meansOf(store), act, a && { text: a.text, ...(a.go && typeof to === 'object' && { go: { label: a.go.label, run: () => app.go({ screen: 'ready', mission: to.mission }) } }) });
      },
      // Building comes first. After that the way on takes its place; a fight that waits can always be gone back to.
      deeds: (s) => { const on = wayOn(store.progress()), step = nextStep(s, meansOf(store)); return shipDeeds(s, meansOf(store), act, (!step || waitingFor()) && button(on.label, () => app.go(on.route), step ? '' : 'main', { 'data-k': 'on' })); },
    };
  });
  // After the router has put the screen on the page, or it would close the box again.
  if (route.fresh) setTimeout(() => { if (screen.el.isConnected) void ask(); }, 60);
  return screen;
};
