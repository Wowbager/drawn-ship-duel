/** The rules of docs/navigation.md that can be checked without a page. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { relative, resolve } from 'node:path';
import { cameFrom, PLACES, SCREENS, spotOf, type ScreenName } from '../../src/app/navigation.ts';
import type { Place } from '../../src/app/store/types.ts';

const app = resolve(import.meta.dirname, '../../src/app'), names = Object.keys(SCREENS) as ScreenName[], games = Object.keys(PLACES) as Place[];
const files = readdirSync(app, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.ts')).map((f) => ({ name: f.replaceAll('\\', '/'), text: readFileSync(resolve(app, f), 'utf8') }));
const of = (folder: string) => files.filter((f) => f.name.startsWith(folder)).map((f) => f.text).join('\n');

test('every screen is entered, and nothing is entered that is no screen', () => {
  const folders = readdirSync(resolve(app, 'screens')).filter((f) => existsSync(resolve(app, 'screens', f, 'index.ts')));
  assert.deepEqual([...names].sort(), folders.sort());
});
test('every place lights a button of its own bar, and going back always ends at the menu', () => {
  for (const name of names) for (const game of games) {
    const e = SCREENS[name];
    if (e.kind !== 'place' || !e.in[game]) continue;
    assert.ok(PLACES[game].some((p) => p.screen === e.in[game]!.lit), `${name} lights nothing in ${game}`);
    let at: ScreenName = name, steps = 0;
    while (at !== 'home') { at = spotOf(at, game).up; assert.ok(++steps < 5, `${name} never gets home`); }
  }
});
test('everything in a bar lights itself, under the same name everywhere', () => {
  for (const game of games) for (const p of PLACES[game]) { assert.equal(spotOf(p.screen, game).lit, p.screen); assert.equal(SCREENS[p.screen].name, p.name); }
  for (const game of games) assert.equal(new Set(PLACES[game].map((p) => p.name)).size, PLACES[game].length);
});
test('in the campaign only the map leads to the menu', () => {
  const out = names.filter((n) => { const e = SCREENS[n]; return e.kind === 'place' && e.in.campaign?.up === 'home'; });
  assert.deepEqual(out, ['campaign']);
});
test('a task leads back to where it was opened, or to the menu', () => {
  assert.deepEqual(cameFrom({ screen: 'ready', mission: 'gate1' }), { screen: 'ready', mission: 'gate1' });
  assert.deepEqual(cameFrom(null), { screen: 'home' });
});
test('every screen stands in the frame that fits its kind', () => {
  // The menu, and fights, which fill the whole screen. The hangars get theirs from ships/hangar.ts, drawing from its own frame.
  const alone: ScreenName[] = ['home', 'intro', 'battle'];
  for (const name of names.filter((n) => !alone.includes(n))) {
    const text = of(`screens/${name}/`) + (/ships\/hangar\.ts/.test(of(`screens/${name}/`)) ? of('ships/hangar.ts') : '');
    assert.match(text, SCREENS[name].kind === 'place' ? /placeFrame\(/ : name === 'draw' ? /topBar\(/ : /taskFrame\(/, name);
  }
});
test('only the frame makes the bars', () => {
  for (const f of files.filter((f) => f.name !== 'frame.ts')) {
    assert.doesNotMatch(f.text, /h\('footer'/, `${f.name} makes a bar at the bottom of its own`);
    assert.doesNotMatch(f.text, /class: [`'](?:top|places|back-to)[`' ]/, `${f.name} makes a bar of its own`);
    if (f.name !== 'game-frame.ts') assert.doesNotMatch(f.text, /placesBar\(/, `${f.name} calls placesBar; use placeFrame`);
    // Something put into a bar after it was made would get around all of this.
    assert.doesNotMatch(f.text, /querySelector[^;]*\.places/, `${f.name} reaches into the bar with the places`);
  }
});
test('lessons share their head', () => {
  for (const f of ['screens/intro/index.ts', 'screens/editor/coach.ts', 'screens/draw/steps.ts']) assert.match(of(f), /lessonHead\(/, relative(app, f));
});
