/** What a drawing made here has to be built with, and how a phone gets to know it: the code on the computer carries it, behind the # that no server ever sees. */
import { classesOf } from '../../../core/campaign/progress.ts';
import { drawable, type Drawable } from '../../../core/economy/ideas.ts';
import { MATERIALS, type Stock } from '../../../core/economy/materials.ts';
import type { Means } from '../../../core/economy/yard.ts';
import { CLASSES, FIELD_TYPES, fieldType, type ClassId, type FieldType } from '../../../core/ship/classes.ts';
import { SYMBOLS } from '../../../core/ship/design.ts';
import type { Flow } from './flow.ts';
import { PAPERS, type Paper } from './paper-kind.ts';

export const TABS = ['steps', 'parts', 'lists', 'rules'] as const;
export type Tab = (typeof TABS)[number];
/** What the code told a phone. `means` is null when everything is free there, or when the code didn't say. */
export type Given = { to: string | null; means: Means | null; /** The page of the help to begin with. */ open?: Tab; /** The list that was chosen on the computer. */ pick?: { classId: ClassId; sheetId: string }; /** The paper the player draws on. */ paper?: Paper };

/** Null where everything can be drawn: quick battles, and a phone that wasn't told. */
export function meansFor(flow: Pick<Flow, 'place' | 'scanner' | 'app'> & { given?: Given | null }): Means | null {
  if (flow.scanner) return flow.given?.means ?? null;
  if (flow.place !== 'campaign') return null;
  const p = flow.app.store.progress();
  return { bank: p.bank, found: p.found, classes: classesOf(p) };
}
/** All symbols, split into what can be drawn now, by the kind of field, and what comes later. */
export function drawables(m: Means | null): { now: [FieldType, Drawable[]][]; later: Drawable[] } {
  const all = SYMBOLS.filter((s) => s !== 'empty').map((s) => drawable(s, m));
  return { now: FIELD_TYPES.map((t): [FieldType, Drawable[]] => [t, all.filter((d) => !d.no && fieldType(d) === t)]).filter(([, l]) => l.length > 0), later: all.filter((d) => d.no) };
}

/** Everything after the # of the scanner page. */
export function writeLink(g: Given & { to: string }): string {
  const m = g.means, means = m ? [MATERIALS.map((k) => Math.max(0, Math.floor(m.bank[k]))).join('-'), MATERIALS.map((k) => (m.found.includes(k) ? 1 : 0)).join(''), CLASSES.map((c) => (m.classes.includes(c.id) ? 1 : 0)).join('')] : ['', '', ''];
  return [g.to, ...means, g.open ?? '', g.pick ? `${g.pick.classId}-${g.pick.sheetId}` : '', g.paper ?? ''].join('.').replace(/\.+$/, '');
}
/** Anything odd in it is left out: the scanner itself must always work. */
export function readLink(text: string): Given {
  const [to, bank = '', found = '', classes = '', open = '', pick = '', paper = ''] = text.split('.'), n = bank.split('-').map(Number);
  const good = /^\d{1,9}(-\d{1,9})*$/.test(bank) && n.length === MATERIALS.length && /^[01]+$/.test(found) && found.length === MATERIALS.length && /^1[01]{2}$/.test(classes);
  const at = pick.indexOf('-'), classId = CLASSES.find((c) => c.id === pick.slice(0, at))?.id;
  return {
    to: to || null,
    means: good ? { bank: Object.fromEntries(MATERIALS.map((m, i) => [m, n[i]])) as Stock, found: MATERIALS.filter((_, i) => found[i] === '1'), classes: CLASSES.filter((_, i) => classes[i] === '1').map((c) => c.id) } : null,
    ...((TABS as readonly string[]).includes(open) && { open: open as Tab }), ...(classId && { pick: { classId, sheetId: pick.slice(at + 1) } }), ...((PAPERS as readonly string[]).includes(paper) && { paper: paper as Paper }),
  };
}
