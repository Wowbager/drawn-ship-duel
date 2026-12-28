/** Help: the same button on every screen, and the same kind of box: a few lines about this screen, its lesson where it has one, and all of it to read. */
import type { ScreenName } from './navigation.ts';
import type { App } from './types.ts';
import { dialog, h, type Choice } from './ui.ts';

export type Chapter = 'fly' | 'campaign' | 'ships' | 'draw' | 'parts';
type Page = { lines: readonly string[]; chapter: Chapter };
export const HELP: Record<ScreenName, Page> = {
  home: { chapter: 'campaign', lines: ['Draw a ship on squared paper, or change one you have.', 'Win fights on the map to get materials.', 'Better parts need rarer materials.', 'Losing costs nothing, and every ship you destroyed still brings scrap metal.', 'Blue lamps are yours. Red lamps are enemies.'] },
  campaign: { chapter: 'campaign', lines: ['Press a fight to see who waits there and what it brings.', 'Get ready leads to choosing your ships.', 'Winning opens the next fights.', 'You can have several ships. The map says when you can build another one.'] },
  ready: { chapter: 'campaign', lines: ['Press a ship to send it or keep it home.', 'You fly the first one. The computer flies the others.', 'Different ships together bring more materials.'] },
  shipyard: { chapter: 'ships', lines: ['A plan is free. You pay when you build it.', 'Press the ship in the middle to change it.', 'Taking a ship apart gives everything back.'] },
  storage: { chapter: 'campaign', lines: ['Materials come from fights.', 'What you have not found yet comes from fights further on.'] },
  quick: { chapter: 'fly', lines: ['Choose ships for both sides, then press Fight.', 'Watch lets the computer fly both sides.', 'Nothing here costs anything.'] },
  hangar: { chapter: 'ships', lines: ['These ships are only for quick battles.', 'Press the ship in the middle to change it.', 'Nothing here costs anything.'] },
  editor: { chapter: 'parts', lines: ['Press a field to choose what stands on it.', 'Drag across free hull to draw a new field.', 'Undo takes everything back.'] },
  draw: { chapter: 'draw', lines: ['Draw boxes on squared paper, one symbol in each.', 'Then draw one line around them.', 'A photo of the page becomes a ship.'] },
  receive: { chapter: 'ships', lines: ['Try the ship against one you know.', 'Keep it for the campaign or for quick battles. You can do both.'] },
  guide: { chapter: 'fly', lines: ['Choose a chapter at the top.', 'The button at the top left goes back to where you were.'] },
  intro: { chapter: 'fly', lines: ['Turn, push, and fire with your nose at the enemy.'] },
  battle: { chapter: 'fly', lines: ['Turn, push, and fire with your nose at the enemy.'] },
};
/** The chapter the guide opens with. */
export const openChapter = (app: Pick<App, 'store'>, c: Chapter) => app.store.remember('guide', c);

export async function openHelp(app: App, name: ScreenName, lesson?: { label: string; run: () => void } | null) {
  const page = HELP[name], choices: Choice<'close' | 'lesson' | 'read'>[] = [{ value: 'close', label: 'Close', look: 'main' }, ...(lesson ? [{ value: 'lesson' as const, label: lesson.label }] : []), // On the page with all of it there is nothing more to go to.
    ...(name === 'guide' ? [] : [{ value: 'read' as const, label: 'Read all of it' }])];
  const what = await dialog({ title: 'Help', class: 'help-dialog', body: page.lines.map((t) => h('p', null, t)), choices });
  if (what === 'lesson') lesson!.run();
  if (what === 'read') { openChapter(app, page.chapter); app.go({ screen: 'guide' }); }
}
