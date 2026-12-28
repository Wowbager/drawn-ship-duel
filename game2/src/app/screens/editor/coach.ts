/** Help on the workbench: the short lesson of a first visit above the ship, and one tip at a time for later. What they say is worked out in lesson.ts and tips.ts. */
import { missionsWon } from '../../../core/campaign/progress.ts';
import { isOutdated, offerBuild, offerRefit } from '../../../core/economy/yard.ts';
import { isEmpty, type Block, type SymbolId } from '../../../core/ship/design.ts';
import { meansOf } from '../../campaign/yard.ts';
import { feet, lessonHead } from '../../frame.ts';
import { button } from '../../pieces.ts';
import { tipsOn } from '../../tips-on.ts';
import type { App } from '../../types.ts';
import { h } from '../../ui.ts';
import { YardLesson, type Seen } from './lesson.ts';
import type { Session } from './session.ts';
import { goodOn, tipFor, type Bench, type Tip, type TipId } from './tips.ts';

const LEARNED = 'learned.yard';
/** Someone who has built or won before has found their way already. */
export const isNew = (store: App['store']) => store.recall(LEARNED) !== true && !missionsWon(store.progress()) && !store.ships('campaign').some((s) => s.build);

export function createCoach(app: Pick<App, 'store'>, s: Session, o: { id: string; campaign: boolean; /** The lesson began, went on or ended. */ changed: () => void }) {
  const { store } = app, words = h('p', { role: 'status' }), head = h('div'), on = button('Next', () => { lesson?.next(); show(); o.changed(); }, 'main');
  const el = h('section', { class: 'coach', 'aria-label': 'How the shipyard works', hidden: true }, head, words, feet(on)), aside = new Set<TipId>();
  let lesson: YardLesson | null = null, tip: Tip | null = null, tipKey: unknown[] = [];

  const plan = () => ({ design: s.settled, mods: s.mods, build: store.ship(o.id)?.build ?? null });
  const bench = (): Bench => ({ ...plan(), fold: s.fold, means: o.campaign ? meansOf(store) : null });
  function seen(): Seen {
    const p = plan(), m = meansOf(store), b = s.block === null ? null : s.design.blocks[s.block], ready = o.campaign && !!p.build && !isOutdated(p);
    return { picked: b ? (isEmpty(b) ? 'empty' : 'part') : null, empty: s.settled.blocks.filter(isEmpty).length, ready, can: o.campaign && !(p.build ? offerRefit(p, m) : offerBuild(p, m)).why };
  }
  function show() {
    const step = lesson?.step ?? null;
    if (lesson && !step) { lesson = null; store.remember(LEARNED, true); }
    const had = el.contains(document.activeElement);
    el.hidden = !step;
    if (!step || !lesson) return;
    if (words.textContent !== step.text) words.textContent = step.text;
    on.hidden = !step.next; if (step.next) on.textContent = step.next;
    on.parentElement!.hidden = on.hidden;
    head.replaceChildren(lessonHead({ at: lesson.index, of: lesson.steps.length, skip: end }));
    if (had && !el.contains(document.activeElement)) (on.hidden ? head.querySelector('button')! : on).focus({ preventScroll: true });
  }
  function end() { lesson = null; store.remember(LEARNED, true); show(); o.changed(); }
  const same = (a: unknown[], b: unknown[]) => a.length === b.length && a.every((v, i) => v === b[i]);

  return {
    el,
    /** Which step of the lesson is on, or null. */
    step: () => lesson?.step?.id ?? null,
    start() { s.pick(null); lesson = new YardLesson(seen(), o.campaign); show(); o.changed(); },
    update() { if (lesson) { lesson.see(seen()); show(); } },
    /** The tip for the ship as it is. Working it out takes a moment, so it is only done again when something has changed. */
    tip(): Tip | null {
      if (lesson || !tipsOn(store)) return null;
      const key = [s.settled, s.mods, s.fold, aside.size, o.campaign && JSON.stringify(meansOf(store)), store.ship(o.id)?.build];
      if (!same(key, tipKey)) { tipKey = key; tip = tipFor(bench(), aside); }
      return tip;
    },
    /** Not now: the next kind of tip may come up instead. */
    putAside(id: TipId) { aside.add(id); o.changed(); },
    /** The part that does most good on this empty field. */
    good: (i: number): SymbolId | null => (lesson || tipsOn(store) ? goodOn(bench(), i) : null),
    /** Fields to point at: the ones the tip would change, or the empty ones when the lesson is about them. */
    glow(): Block[] {
      if (s.dragging || s.picked) return [];
      if (lesson) return lesson.step?.id === 'field' || lesson.step?.id === 'put' ? s.settled.blocks.filter(isEmpty) : [];
      const t = this.tip();
      return t ? s.settled.blocks.filter((b) => !t.result.design.blocks.includes(b)) : [];
    },
  };
}
export type Coach = ReturnType<typeof createCoach>;
