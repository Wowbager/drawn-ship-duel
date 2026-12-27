/** A ship that arrived through a link: what it is, where to keep it, and a fight to try it out. */
import './receive.css';
import type { BattleSetup } from '../../../core/battle/types.ts';
import { classOf } from '../../../core/ship/classes.ts';
import { DesignError, sameDrawing, type ShipDesign } from '../../../core/ship/design.ts';
import { problems } from '../../../core/ship/problems.ts';
import { decodeShip } from '../../../share/index.ts';
import { flightDeck } from '../../flight.ts';
import { facts, verdict } from '../../outcome.ts';
import { button, dock, extent, panel } from '../../pieces.ts';
import { allShips } from '../../quick/ships.ts';
import { seeDesign } from '../../ships/drawing.ts';
import { bars, className } from '../../ships/facts.ts';
import { remembered } from '../../ships/last-ship.ts';
import { armed } from '../../ships/ship-card.ts';
import type { Place } from '../../store/types.ts';
import type { ScreenOf } from '../../types.ts';
import { h } from '../../ui.ts';

export const create: ScreenOf<'receive'> = async (app, route) => {
  const menu = () => button('Menu', () => app.go({ screen: 'home' }));
  let d: ShipDesign;
  try { d = await decodeShip(route.code); }
  catch (e) {
    return { title: 'Broken link', el: h('main', { class: 'deck' }, h('div', { class: 'room' }, h('h1', { class: 'sr-only' }, 'Broken link'), panel('This link doesn’t work', {}, h('div', { class: 'scroll' },
      h('p', null, e instanceof DesignError ? e.message : 'This ship could not be opened.'), h('p', { class: 'soft' }, 'Some apps cut long links in two. Copying the whole link, or the QR code, usually helps.')))),
      dock(null, button('Play without it', () => app.go({ screen: 'home' }), 'main'))) };
  }
  const { store } = app, wrong = problems(d).find((p) => p.level === 'error'), others = allShips(store).filter((s) => !s.grounded), size = classOf(d);
  const other = h('select', null, others.map((s) => h('option', { value: s.key }, `${s.design.name}, ${s.points} points`)));
  // A ship they know makes the fairest test, so their last one comes first.
  other.value = store.recall<string>('receive-other') ?? '';
  if (other.selectedIndex < 0) other.value = 'wasp';
  if (other.selectedIndex < 0) other.selectedIndex = 0;

  const fight = (flying: boolean) => {
    const o = others.find((s) => s.key === other.value) ?? others[0], mine = flying ? d : o.design, theirs = flying ? o.design : d;
    store.remember('receive-other', o.key);
    const setup = (): BattleSetup => ({ teams: [[{ design: mine, metal: 'plain', ...(!flying && o.mods && { mods: o.mods }) }], [{ design: theirs, metal: 'rust', ...(flying && o.mods && { mods: o.mods }) }]], goal: { kind: 'lastStanding' }, seed: (Math.random() * 2 ** 31) | 0, skill: ['hard', 'normal'] });
    app.go({ screen: 'battle', battle: { mode: 'quick', names: [`${mine.name} (you)`, theirs.name], setup, back: route, ...(!flying && o.tip && { tip: o.tip }), ended: (state) => ({ title: verdict(state, ['', '']), body: facts(state) }) } });
  };
  const screen = (place: Place) => ({ screen: place === 'quick' ? 'hangar' : 'shipyard' }) as const;
  /** Where to keep it, or where it is already. */
  function keep(place: Place, label: string, look = '') {
    const have = store.ships(place).find((s) => s.source === 'received' && sameDrawing(s.original, d));
    if (have) return button(place === 'quick' ? 'See it in quick battle' : 'See it in the campaign', () => { remembered(store, place).keep(have.id, 'all'); app.go(screen(place)); }, look);
    return button(label, () => { store.addShip({ place, source: 'received', design: d }); app.toast(place === 'quick' ? `${d.name} is one of your ships now.` : `${d.name} is a plan in your hangar now.`); app.go(screen(place)); }, look);
  }

  const space = h('div', { class: 'space' });
  const deck = flightDeck((t) => {
    const a = deck.el.getBoundingClientRect(), b = space.getBoundingClientRect(), e = extent(d);
    return [{ key: 'gift', design: d, x: b.left - a.left + b.width / 2 + Math.sin(t * 0.5) * 3, y: b.top - a.top + b.height * 0.47 + Math.sin(t * 0.9) * 5, angle: 0, zoom: Math.min(60, (b.width * 0.8) / (e.w + 1), (b.height * 0.72) / (e.h + 1)), push: wrong ? 0 : 0.4, alpha: wrong ? 0.45 : 1, drift: [0, 110] }];
  });
  return {
    title: d.name, leave: () => deck.stop(),
    el: h('main', { class: 'deck' }, h('div', { class: 'room' }, deck.el, h('h1', { class: 'sr-only' }, d.name),
      panel(d.name, { class: 'about' }, h('div', { class: 'scroll' },
        h('p', null, 'Someone sent you this ship.', h('br'), h('small', null, `${className(d)}. ${armed(d)}.`)),
        bars(d),
        wrong && h('p', { class: 'note error' }, `It can’t fly yet. ${wrong.text} Keep it to finish it yourself.`),
        h('p', { class: 'soft' }, `${wrong ? '' : 'In quick battle it can fly at once. '}${size ? `In the campaign it is a plan for a ${size.name.toLowerCase()} that you have to build first.` : 'It is too large for every class, so it can’t be built in the campaign.'}`),
        !wrong && h('div', { class: 'try' }, h('h3', null, 'Try it out'), h('label', null, 'The other ship', other), button('Fly against it', () => fight(false)), button('Fly it', () => fight(true))),
        button('See the drawing', () => void seeDesign(d)))),
      space), dock(h('nav', null, menu()), keep('campaign', 'Keep it as a plan'), keep('quick', 'Keep it for quick battle', 'main'))),
  };
};
