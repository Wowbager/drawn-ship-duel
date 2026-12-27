import './style.css';
import type { BattleSetup } from '../../../core/battle/types.ts';
import { DesignError, sameDrawing, type ShipDesign } from '../../../core/ship/design.ts';
import { problems } from '../../../core/ship/problems.ts';
import { decodeShip } from '../../../share/index.ts';
import { hangar } from '../../hangar.ts';
import { facts, verdict } from '../../outcome.ts';
import { topBar } from '../../pieces.ts';
import type { ScreenOf } from '../../types.ts';
import { h } from '../../ui.ts';
import { armed, brief, penned, plated } from '../shipyard/ship-card.ts';

export const create: ScreenOf<'receive'> = async (app, route) => {
  let d: ShipDesign;
  try { d = await decodeShip(route.code); }
  catch (e) {
    return { title: 'Broken link', el: h('main', null, h('div', { class: 'sheet' }, topBar('This link doesn’t work'),
      h('p', { class: 'note error' }, e instanceof DesignError ? e.message : 'This ship could not be opened.'), h('p', { class: 'soft' }, 'Some apps cut long links in two. Copying the whole link, or the QR code, usually helps.'),
      h('div', { class: 'acts' }, h('button', { type: 'button', class: 'button main', onclick: () => app.go({ screen: 'home' }) }, 'Play without it')))) };
  }
  const wrong = problems(d).find((p) => p.level === 'error'), others = hangar(app.store).filter((s) => !s.grounded), kept = () => app.store.ships().find((s) => s.source === 'received' && sameDrawing(s.original, d));
  const other = h('select', { 'aria-label': 'The other ship' }, others.map((s) => h('option', { value: s.key }, s.design.name)));
  // A ship they know makes the fairest test, so their last one comes first.
  other.value = app.store.recall<string>('receive-other') ?? '';
  if (other.selectedIndex < 0) other.value = 'raider';

  const fight = (flying: boolean) => {
    const o = others.find((s) => s.key === other.value) ?? others[0], mine = flying ? d : o.design, theirs = flying ? o.design : d;
    app.store.remember('receive-other', o.key);
    const setup = (): BattleSetup => ({ teams: [[{ design: mine, metal: 'blue' }], [{ design: theirs, metal: 'rust' }]], goal: { kind: 'lastStanding' }, seed: (Math.random() * 2 ** 31) | 0 });
    app.go({ screen: 'battle', battle: { mode: 'quick', names: [`${mine.name} (you)`, theirs.name], setup, back: route, ...(!flying && o.tip && { tip: o.tip }), ended: (state) => ({ title: verdict(state, ['', '']), body: facts(state) }) } });
  };
  const keep = () => { app.store.addShip({ source: 'received', design: d }); app.toast(`${d.name} is in your shipyard now.`); app.go({ screen: 'shipyard' }); };
  const had = kept();
  return {
    title: d.name,
    el: h('main', null, h('div', { class: 'sheet' }, topBar(d.name),
      h('p', { class: 'lead' }, 'Someone sent you this ship.'),
      h('div', { class: 'pictures' }, penned(d), plated(d)),
      h('p', { class: 'arms' }, armed(d)), brief(d),
      wrong && h('p', { class: 'note error' }, `It can’t fly yet. ${wrong.text} Keep it to finish it yourself.`),
      h('div', { class: 'acts' }, had ? [h('span', { class: 'soft' }, 'You already have this ship.'), h('button', { type: 'button', class: 'button main', onclick: () => app.go({ screen: 'shipyard' }) }, 'To the shipyard')] : h('button', { type: 'button', class: 'button main', onclick: keep }, 'Keep it')),
      !wrong && h('section', { class: 'card try' }, h('h2', null, 'Try it out'), h('label', null, 'The other ship: ', other), h('div', { class: 'acts' }, h('button', { type: 'button', class: 'button', onclick: () => fight(false) }, 'Fly against it'), h('button', { type: 'button', class: 'button', onclick: () => fight(true) }, 'Fly it'))))),
  };
};
