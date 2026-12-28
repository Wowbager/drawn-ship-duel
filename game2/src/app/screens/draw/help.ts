/** Help with drawing, on four pages: a first ship step by step, what can be drawn, a list of boxes for a ship, and the rules. */
import { button, tabs } from '../../pieces.ts';
import type { Child } from '../../ui.ts';
import type { Flow } from './flow.ts';
import { lessonDone, onward, stepsView } from './steps.ts';
import { listsView } from './lists.ts';
import type { Tab } from './means.ts';
import { partsView } from './parts.ts';
import { rulesView } from './lesson.ts';
import type { View } from './types.ts';

const NAMES: readonly (readonly [Tab, string])[] = [['steps', 'Step by step'], ['parts', 'Parts'], ['lists', 'Lists'], ['rules', 'Rules']];
const PAGES: Record<Tab, (flow: Flow) => Pick<View, 'picture' | 'title' | 'words'> & { acts?: HTMLElement[] }> = { steps: stepsView, parts: partsView, lists: listsView, rules: rulesView };

export function helpView(flow: Flow, tab: Tab): View {
  const page = PAGES[tab](flow), bar: Child = tabs('Help with drawing', NAMES, tab, (t) => flow.help(t));
  return { step: 'Photo', aside: true, title: page.title, picture: page.picture, words: [bar, ...page.words], acts: page.acts ?? (flow.aside ? [] : [button(onward(flow), () => lessonDone(flow), 'main')]),
    ...(flow.aside && { up: flow.aside }) };
}
