/** The buttons of the window about the ship in the campaign: what the change costs and the button that builds it, what is in the way, or, once it is built, the way on. */
import { isNothing } from '../../../core/economy/materials.ts';
import { isOutdated, offerBuild, offerRefit, type Plan } from '../../../core/economy/yard.ts';
import type { ShipDesign } from '../../../core/ship/design.ts';
import type { Mods } from '../../../core/ship/modifiers.ts';
import { wayOn } from '../../campaign/waiting.ts';
import { buildShip, meansOf, refitShip, whyNever } from '../../campaign/yard.ts';
import { inWords, tooLittle } from '../../materials.ts';
import { button, priced } from '../../pieces.ts';
import type { App } from '../../types.ts';
import { h } from '../../ui.ts';
import { buildWords } from './advice.ts';

/** `refused` hears the whole reason when the player presses a button that can't do anything. */
export function createDeal(app: App, id: string, refused: (why: string) => void, test: () => void, said: (text: string) => void, keep: () => void) {
  const el = h('div', { class: 'deal' }), { store } = app;
  let shown = '', ready = false;
  return {
    el,
    /** Built exactly as it is now. */
    ready: () => ready,
    update(design: ShipDesign, mods: Mods) {
      const ship = store.ship(id), m = meansOf(store), build = ship?.build ?? null, plan: Plan = { design, mods, build }, key = JSON.stringify([design.blocks, design.hull, mods, build, m, !ship]);
      if (key === shown) return;
      shown = key;
      const had = el.contains(document.activeElement);
      // Another window deleted it. Any change brings it back, and so does this.
      if (!ship) { ready = false; el.replaceChildren(button('Keep this ship', keep, 'main', { title: 'It was deleted in another window' })); return; }
      ready = !!build && !isOutdated(plan);
      if (ready) { const on = wayOn(store.progress()); el.replaceChildren(button('Test flight', test), button(on.label, () => app.go(on.route), 'main')); if (had) el.querySelector<HTMLElement>('.main')!.focus(); return; }
      const o = build ? offerRefit(plan, m) : offerBuild(plan, m), never = whyNever(design, m), why = never ?? o.why;
      el.replaceChildren(why
        ? button(never ? 'Can’t be built yet' : tooLittle(o.price, m.bank) ?? why, () => refused(why), 'main off', { 'aria-disabled': true, title: why })
        : button(priced(buildWords(isNothing(o.price) ? '' : inWords(o.price), isNothing(o.back) ? '' : inWords(o.back), build?.copies ?? 1)), () => { if (!(build ? refitShip : buildShip)(store, id)) refused('That is not possible right now.'); else said('Built and ready to fly. Test it, or go on to a fight.'); }, 'main'));
      if (had) el.querySelector('button')!.focus();
    },
  };
}
