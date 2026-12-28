/** The list of parts. With a field chosen it shows what each part would do on it, and how to change the field; without one, what there is and what size does for it. */
import { FIELD_NAMES } from '../../field-names.ts';
import { blockPrice } from '../../../core/economy/materials.ts';
import { lockOf } from '../../../core/economy/yard.ts';
import { aimingOf, canTurn, directionOf } from '../../../core/ship/aiming.ts';
import { FIELD_TYPES, fieldType, type FieldType } from '../../../core/ship/classes.ts';
import { isEmpty, LIMITS, type Block, type SymbolId } from '../../../core/ship/design.ts';
import { PART_IDS, partInfo, partOf, sizeProblem } from '../../../core/ship/parts.ts';
import { DIRECTION_NAMES, directionButtons } from '../../directions.ts';
import { inWords } from '../../materials.ts';
import { button, tabs } from '../../pieces.ts';
import { SIZE_WORDS, SYMBOL_NAMES } from '../../symbol-words.ts';
import { h, type Child } from '../../ui.ts';
import { addPart, leastSize, setDirection, stepSize } from './blocks.ts';
import type { Desk } from './desk.ts';
import { blockFacts } from './facts.ts';
import { fieldSvg, nameOf } from './field.ts';
import { place } from './place.ts';
import { pullable, wasPulled } from './pull.ts';
import type { Stage } from './stage.ts';

type Entry = { symbol: SymbolId; type: FieldType; /** On the smallest field it works on. */ least: Block };
/** Every symbol once, in the order of the catalogue. */
const LIST: readonly Entry[] = [...new Set(PART_IDS.map((id) => partInfo(id).symbol))].filter((s) => s !== 'empty').map((symbol) => {
  const [w, tall] = leastSize(symbol), least: Block = { symbol, x: 0, y: 0, w, h: tall };
  return { symbol, type: fieldType(least), least };
});
export const directionName = (b: Pick<Block, 'side' | 'slant'>) => DIRECTION_NAMES[directionOf(b)].toLowerCase();
const capital = (t: string) => t[0].toUpperCase() + t.slice(1);

/** How wide and how high the chosen field is, with a button for one more and one less. */
function measures(desk: Desk, i: number): Child {
  const { s, run } = desk, b = s.design.blocks[i];
  return h('div', { class: 'measures' }, ([['Wide', b.w, 1, 0], ['High', b.h, 0, 1]] as const).map(([name, v, dw, dh]) => h('div', { class: 'count', role: 'group', 'aria-label': name }, h('span', null, name),
    h('button', { type: 'button', class: 'icon-button', 'data-k': `${name} less`, 'aria-label': `${name}: one less`, disabled: v <= 1, onclick: () => run(stepSize(s.design, i, -dw, -dh, s.fold)) }, '−'), h('output', null, v),
    h('button', { type: 'button', class: 'icon-button', 'data-k': `${name} more`, 'aria-label': `${name}: one more`, disabled: v >= LIMITS.block, onclick: () => run(stepSize(s.design, i, dw, dh, s.fold)) }, '+'))));
}
/** Where the chosen weapon fires, and whether the ship has the aiming power for it. */
function direction(desk: Desk, i: number): Child {
  const { s, run } = desk, d = s.design, b = d.blocks[i];
  if (!canTurn(b) || sizeProblem(b)) return null;
  const aim = aimingOf(d), short = aim.without.includes(b), more = aim.need - aim.power;
  const say = short ? `It needs ${more} more aiming power to turn. Until then it fires forward.` : b.side || aim.power ? `${aim.need} of ${aim.power} aiming power in use.` : 'Forward is free. To the side takes an aiming unit.';
  const add = () => { const n = Math.ceil(more / 4), alone = addPart(d, 'aimingUnit', { x: b.x + b.w / 2, y: b.y + b.h / 2 }, s.fold, n > 3 ? [2, 2] : [1, n]); if (run(alone)) s.pick({ block: s.design.blocks.findIndex((o) => o.symbol === b.symbol && o.x === b.x && o.y === b.y) }); };
  return [directionButtons(directionOf(b), (to) => run(setDirection(d, i, to, s.fold))),
    h('p', { class: short ? 'hot' : 'soft' }, say), short && button('Add an aiming unit', add, 'wide', { 'data-k': 'aim' })];
}
/** Everything about the chosen field in one place: what stands on it, what it does, its size and its direction. */
/** `good` is the part that would do most there. */
export function chosenField(desk: Desk, i: number, good: Child = null): Child {
  const b = desk.s.design.blocks[i], why = sizeProblem(b);
  return h('section', { class: 'chosen-field' }, h('h3', null, nameOf(b)), !isEmpty(b) && h('p', { class: why ? 'hot' : 'numbers-of' }, why ? `It ${why}, so it does nothing.` : blockFacts(b).join(', ')), good, measures(desk, i), direction(desk, i));
}

export function createParts(desk: Desk, stage: () => Stage) {
  const { s } = desk, kinds = h('div'), list = h('div', { class: 'scroll list' }), el = h('div', { class: 'parts' }, kinds, list);
  let kind: 'all' | FieldType = 'all', shown = '';

  function pick(p: Entry, b: Block, keyboard: boolean) {
    const i = s.block, why = sizeProblem(b), lock = lockOf(b, desk.unlocked());
    if (i !== null) { if (why) desk.say(`${partInfo(partOf(b)).name} ${why}. Pull the edges of the field to change its size.`); else if (lock) desk.say(`${nameOf(b)}. ${lock}.`); else desk.run(place(s.design, i, p.symbol, s.fold)); return; }
    if (lock) { desk.say(`${SYMBOL_NAMES[p.symbol]}. ${lock}.`); return; }
    const on = desk.held() !== p.symbol;
    desk.hold(on ? p.symbol : null);
    // The keyboard goes on to the ship by itself.
    if (on && keyboard) stage().focusField(Math.max(0, s.design.blocks.findIndex((o, k) => isEmpty(o) && 'design' in place(s.design, k, p.symbol, s.fold))));
  }
  /** What to do next, with a button that does it. Without one, how to go on by hand. */
  function advice(): Node {
    const t = desk.coach.tip();
    if (!t) return h('p', { class: 'soft hint' }, desk.coach.step() ? 'Press a field on the ship to see its parts here.' : 'Draw a field: drag across free hull. Then press it to say what stands on it.');
    return h('div', { class: 'note tip' }, h('p', null, t.text), h('div', { class: 'ways' }, button(t.label, () => { if (!desk.run(t.result)) return; s.pick(null); desk.say('Done. Undo takes it back.'); }, '', { 'data-k': 'tip' }), button('Not now', () => desk.coach.putAside(t.id), 'quiet', { 'data-k': 'no tip' })));
  }
  function row(p: Entry, on: Block | null, good: boolean) {
    // A chosen field shows every part at that field's own size.
    const b: Block = on ? { ...p.least, w: on.w, h: on.h } : p.least, u = desk.unlocked(), why = sizeProblem(b), lock = why ? null : lockOf(b, u), off = !!why || !!lock;
    const text = on ? (why ? capital(why) : blockFacts(b).slice(0, 3).join(', ')) : p.symbol === 'engine' || partInfo(partOf(b)).weapon ? SIZE_WORDS[p.symbol] : `${partInfo(partOf(b)).about} ${SIZE_WORDS[p.symbol]}`;
    const out = h('button', { type: 'button', class: `row part ${p.type}${lock ? ' locked' : ''}${why ? ' unfit' : ''}`, 'data-k': p.symbol, 'aria-pressed': false, 'aria-disabled': off ? true : undefined, title: partInfo(partOf(b)).about, onclick: (e) => { if (!wasPulled(out)) pick(p, b, !e.detail); } },
      h('span', { class: 'icon', html: fieldSvg(why ? p.least : b, true) }), h('span', { class: 'what' }, h('b', null, on && !why ? nameOf(b) : SYMBOL_NAMES[p.symbol], good && h('em', null, 'Good here')), h('span', null, text)), (lock || (u && !why)) && h('small', null, lock ?? inWords(blockPrice(b))));
    if (!lockOf(p.least, u)) pullable(out, () => { desk.hold(null); return stage().carry({ symbol: p.symbol }); });
    return out;
  }
  return {
    el,
    update() {
      const i = s.block, on = i === null ? null : s.design.blocks[i], aim = aimingOf(s.design), good = i === null || s.dragging ? null : desk.coach.good(i), key = JSON.stringify([kind, desk.unlocked(), i, on, on && [aim.need, aim.power, aim.without.length], good, i === null && [desk.coach.tip()?.text, desk.coach.step() !== null]]);
      if (key !== shown) {
        const was = shown ? JSON.parse(shown) : null, again = was?.[0] === kind && was[2] === i, top = again ? list.scrollTop : 0, k = (document.activeElement as HTMLElement | null)?.dataset;
        shown = key;
        kinds.replaceChildren(tabs('Kinds of parts', [['all', 'All'], ...FIELD_TYPES.map((t) => [t, FIELD_NAMES[t]] as const)] as const, kind, (v) => { kind = v; this.update(); }));
        // Above everything about the field, so that it is in sight on a phone too.
        const first = LIST.find((p) => p.symbol === good), all = LIST.filter((p) => kind === 'all' || p.type === kind), locked = (p: Entry) => Number(!!lockOf(p.least, desk.unlocked()));
        list.replaceChildren(...[i === null ? advice() : chosenField(desk, i, first && row(first, on, true)) as Node], ...all.filter((p) => p !== first).sort((a, b) => locked(a) - locked(b)).map((p) => row(p, on, false)));
        list.scrollTop = top;
        if (k?.tab) kinds.querySelector<HTMLElement>(`[data-tab="${k.tab}"]`)?.focus({ preventScroll: true });
        else if (k?.k) list.querySelector<HTMLElement>(`[data-k="${CSS.escape(k.k)}"]:not(:disabled)`)?.focus({ preventScroll: true });
      }
      const now = desk.held() ?? (on && !isEmpty(on) ? on.symbol : null);
      for (const r of list.querySelectorAll<HTMLElement>('.part')) r.setAttribute('aria-pressed', String(r.dataset.k === now));
    },
  };
}
