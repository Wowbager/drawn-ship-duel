/** Step 4: the drawing turns into a ship that floats there with its engines on; then the player names it, picks what it has earned, and keeps it. */
import { locked, offerBuild } from '../../../core/economy/yard.ts';
import { classOf, classPoints } from '../../../core/ship/classes.ts';
import { cleanName, isEmpty, LIMITS, type ShipDesign } from '../../../core/ship/design.ts';
import type { Mods } from '../../../core/ship/modifiers.ts';
import { canFly, problems } from '../../../core/ship/problems.ts';
import { meansOf, whyNever } from '../../campaign/yard.ts';
import { inWords, tooLittle } from '../../materials.ts';
import { button } from '../../pieces.ts';
import { armed } from '../../ships/ship-card.ts';
import type { Place, Store } from '../../store/types.ts';
import type { App } from '../../types.ts';
import { h, plural } from '../../ui.ts';
import { earned } from './earned.ts';
import type { Finished, Flow } from './flow.ts';
import { launch } from './launch.ts';
import type { View } from './types.ts';

/** What it is in the game: class and points, and in the campaign what it takes to build. */
export function facts(d: ShipDesign, mods: Mods, place: Place, store: Pick<Store, 'progress'>): { text: string; look?: string }[] {
  const c = classOf(d), empty = d.blocks.filter(isEmpty).length, out: { text: string; look?: string }[] = [{ text: c ? `${c.name}, ${classPoints(d)} of ${c.points} points` : `Too large for every class, ${classPoints(d)} points` }, { text: armed(d) }];
  if (empty) out.push({ text: `${plural(empty, 'empty field')} to fill` });
  if (place === 'quick') return [...out, ...(c ? [] : [{ text: 'That is fine here. Quick battles take any ship.', look: 'soft' }])];
  const m = meansOf(store), never = whyNever(d, m);
  // Only a part or two stand in the way, so there is a way out that keeps the drawing.
  if (never) return [...out, { text: never, look: 'hot' }, ...(c && m.classes.includes(c.id) && locked(d, m.found).blocks.length ? [{ text: 'The shipyard can put other parts on those fields for now.' }] : [])];
  const price = offerBuild({ design: d, mods, build: null }, m).price, short = tooLittle(price, m.bank);
  return [...out, { text: `Costs ${inWords(price)} to build`, look: 'hot' }, ...(short ? [{ text: `${short}. Fights on the map bring it.`, look: 'soft' }] : [])];
}

export function revealView(flow: Flow, f: Finished, to: App['go']): View {
  const { app } = flow, { store } = app, saved = () => store.ship(f.id), warnings = problems(f.design);
  // Where the drawing screen was told to put it, or where the ship already is.
  const place = saved()?.place ?? flow.place;
  let mods: Mods = saved()?.mods ?? {};
  const show = launch(f, mods);

  const name = h('input', { type: 'text', maxlength: LIMITS.name, autocomplete: 'off', enterkeyhint: 'done', value: f.design.name, onchange: () => save(), onkeydown: (e: KeyboardEvent) => { if (e.key === 'Enter') name.blur(); } });
  const save = () => { const s = saved(), text = cleanName(name.value); if (name.value.trim() && s && s.design.name !== text) store.updateShip(f.id, { ...s.design, name: text }); };
  const go = (route: Parameters<typeof to>[0]) => () => { save(); to(route); };
  const about = h('div', { class: 'facts' }), tell = () => about.replaceChildren(...facts(f.design, mods, place, store).map((l) => h('p', { class: l.look }, l.text)));
  const pick = (m: Mods) => { mods = m; store.setMods(f.id, m); show.repaint(m); tell(); };
  // Too large to be built: offer the one thing it can still do.
  const copy = () => { save(); const c = store.copyShip(f.id, 'quick'); if (c) to({ screen: 'quick', ship: c.id }); };
  const words = h('div', { class: 'column' },
    h('h3', { class: 'ask', 'data-start': true, tabindex: -1 }, f.arrived ? 'Your ship has arrived.' : 'Your ship is ready.'),
    h('label', { class: 'name' }, 'Name', name), about,
    f.guessed && h('p', { class: 'note warning' }, 'The hull follows the boxes, because the drawing was no longer at hand. You can change it in the shipyard.'),
    f.other && h('div', { class: 'note' }, h('p', null, f.even ? 'Both sides were made even, because your boxes are.' : 'This is the outline just as you drew it.'), button(f.even ? 'Use my own lines' : 'Make both sides even', swap)),
    warnings.map((p) => h('p', { class: `note ${p.level}` }, p.text)),
    earned(f.design, place, () => mods, pick),
    h('div', { class: 'ways' }, button(canFly(f.design) ? 'Change it in the shipyard' : 'Fix it in the shipyard', go({ screen: 'editor', ship: f.id })),
      canFly(f.design) && (place === 'quick' ? button('Use it in a battle', go({ screen: 'quick', ship: f.id })) : !classOf(f.design) && button('Fly a copy in a quick battle', copy))));
  tell();
  /** The other outline takes the place of this one, and is shown like a new ship. */
  function swap() {
    save();
    const s = saved();
    if (!s || !f.other) return;
    const name = s.design.name;
    store.updateShip(f.id, { ...f.other, name });
    flow.reveal({ ...f, design: store.ship(f.id)!.design, other: { ...f.design, name }, even: !f.even, again: true });
  }

  return {
    step: 'Ship', picture: show.el, words: [words],
    acts: [button('New photo', () => { save(); if (flow.phone) flow.camera(); else flow.start(); }), button('Keep it', go({ screen: place === 'quick' ? 'hangar' : 'shipyard' }), 'main')],
    leave: () => { save(); show.stop(); },
  };
}
