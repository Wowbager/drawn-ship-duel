/** What a ship of the campaign costs, what it still needs, and what to do with it: below the bars and at the bottom of the window. */
import { isNothing } from '../../../core/economy/materials.ts';
import { emptyFields, offerBuild, type Means } from '../../../core/economy/yard.ts';
import { neverInShort, nextStep, statusOf, whyNever } from '../../campaign/yard.ts';
import { inWords, tooLittle } from '../../materials.ts';
import { button, priced } from '../../pieces.ts';
import type { SavedShip } from '../../store/types.ts';
import { h, plural, type Child } from '../../ui.ts';
import type { Actions } from './actions.ts';

const lower = (t: string) => t[0].toLowerCase() + t.slice(1);
/** `advice` comes with its button, or is null. */
export function aboutShip(s: SavedShip, m: Means, act: Actions, advice: { text: string; go?: { label: string; run: () => void } } | null = null): Child[] {
  const step = nextStep(s, m), never = step && whyNever(s.design, m), room = emptyFields(s.design), short = step && !never && tooLittle(step.offer.price, m.bank), copy = statusOf(s) === 'built' ? offerBuild(s, m) : null;
  return [
    advice && h('div', { class: 'note advice' }, h('p', null, advice.text), advice.go && button(advice.go.label, advice.go.run, '', { 'data-k': 'advice' })),
    room > 0 && !advice && h('p', { class: 'hot' }, `${plural(room, 'empty field')} to fill`),
    step?.kind === 'refit' && h('p', { class: 'soft' }, 'The plan has changed. It still flies as it was built.'),
    never && h('p', { class: 'note', id: 'why-not' }, never),
    short && h('p', { id: 'why-not' }, `${step.kind === 'build' ? 'It costs' : 'The changes cost'} ${inWords(step.offer.price)}.`),
    step && !never && !isNothing(step.offer.back) && h('p', null, `The changes give back ${inWords(step.offer.back)}.`),
    h('div', { class: 'deeds' },
      copy && button(copy.why ? `No copy: ${lower(tooLittle(copy.price, m.bank) ?? copy.why)}` : `Copy for ${inWords(copy.price)}`, () => act.copy(s), '', { 'data-k': 'copy', disabled: !!copy.why }),
      copy && h('small', null, 'A different ship brings more materials than a copy.'),
      button('More', () => void act.more(s), '', { 'data-k': 'more', 'aria-haspopup': 'dialog' }),
      s.build ? button('Take apart', () => void act.scrap(s), '', { 'data-k': 'scrap' }) : button('Delete', () => act.remove(s), '', { 'data-k': 'scrap' })),
  ];
}

/** Change it, then the way on: building it, or what comes after that. What keeps it from being built stands on the button. */
export function shipDeeds(s: SavedShip, m: Means, act: Actions, on: Child): Child[] {
  const step = nextStep(s, m), change = button('Change this ship', () => act.edit(s), '', { 'data-k': 'edit' });
  if (!step) return [change, on];
  const not = neverInShort(s.design, m) ?? tooLittle(step.offer.price, m.bank), what = step.kind === 'build' ? 'Build' : 'Build the changes';
  return [change, on, button(not ?? (isNothing(step.offer.price) ? what : priced(`${what} for ${inWords(step.offer.price)}`)), () => (step.kind === 'build' ? act.build(s) : act.refit(s)), 'main', { 'data-k': 'build', disabled: !!not, 'aria-describedby': not ? 'why-not' : undefined })];
}
