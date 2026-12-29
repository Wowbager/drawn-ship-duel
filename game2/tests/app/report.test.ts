/** Bug reports: what is left out of them, and that they fit what the server takes. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { hidden, hider } from '../../src/app/report/hide.ts';
import { browserOf, hiderFor, stateOf } from '../../src/app/report/state.ts';
import { Keeper } from '../../src/app/store/keeper.ts';
import { READY_SHIPS } from '../../src/core/content/index.ts';

const root = resolve(import.meta.dirname, '../..'), read = (f: string) => readFileSync(resolve(root, f), 'utf8');
const known = new Set(READY_SHIPS.map((r) => r.design.name)), device = () => ({ browser: 'Chrome 1' });

test('names and ids of ships become numbers, names the game gave stay', () => {
  const hide = hider([{ id: 'abc-1', names: ['Anna Novak', 'Anna'] }, { id: 'abc-2', names: ['Wasp', 'X', 'C++ (2)'] }], new Set(['Wasp']));
  assert.equal(hide('Anna Novak against Wasp'), 'Ship 1 against Wasp');
  assert.equal(hide('Savannah, Anna’s and Annabel'), 'Savannah, Ship 1’s and Annabel');
  assert.equal(hide(' X '), 'Ship 2'); assert.equal(hide('X marks it'), 'X marks it');
  assert.equal(hide('C++ (2) is here'), 'Ship 2 is here');
  assert.equal(hide('at https://20.0.0.5:8600/assets/a.js:1:2 and #/ship/SECRET'), 'at /assets/a.js:1:2 and #/ship/…');
  assert.deepEqual(hidden({ 'abc-1': ['abc-2', 3, null] }, hide), { 'Ship 1': ['Ship 2', 3, null] });
  assert.equal(hider([])('Nothing to hide'), 'Nothing to hide');
});
test('the game state says nothing about who sent it', async () => {
  const store = await Keeper.open(null), design = { ...READY_SHIPS[0].design, name: 'Ben’s ship' }, s = store.addShip({ place: 'campaign', source: 'drawn', design });
  store.updateShip(s.id, { ...design, name: 'Dedic' }); store.remember('campaign.fleets', { gate1: [s.id] }); store.remember('secret', 'Karel');
  const state = stateOf({ screen: 'editor', ship: s.id, store, server: true, sight: { state: { said: 'Dedic is stuck' } } }, hiderFor(store, known), device), text = JSON.stringify(state);
  for (const no of [s.id, 'Ben’s', 'Dedic', 'Karel']) assert.ok(!text.includes(no), no);
  assert.equal(state.ship, 'Ship 1'); assert.match(text, /"gate1":\["Ship 1"\]/); assert.match(text, /Ship 1 is stuck/);
  assert.equal((state.ships as unknown[]).length, 1); assert.ok(!/"(created|changed)"/.test(text), 'no times');
});
test('a large fleet still fits', async () => {
  const store = await Keeper.open(null);
  for (let i = 0; i < 300; i++) store.addShip({ place: 'quick', source: 'copy', again: true, design: READY_SHIPS[i % READY_SHIPS.length].design });
  const limit = Number(/^STATE = ([\d_]+)/m.exec(read('server/bugs.py'))![1].replaceAll('_', ''));
  const about = { screen: 'quick', store, server: true }, state = stateOf({ ...about, sight: {} }, hiderFor(store, known), device);
  assert.ok(JSON.stringify(state).length <= limit); assert.ok((state.shipsLeftOut as number) > 0); assert.ok((state.ships as unknown[]).length > 5);
  assert.equal(stateOf({ ...about, sight: { state: { much: 'x'.repeat(limit) } } }, hiderFor(store, known), device).here, 'too large');
});
test('only the kind of browser is told', () => {
  assert.deepEqual(browserOf('Mozilla/5.0 (Linux; Android 15; Pixel 9 Pro) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.7499.12 Mobile Safari/537.36'), { browser: 'Chrome 143', system: 'Android' });
  assert.deepEqual(browserOf('Mozilla/5.0 (iPhone; CPU iPhone OS 19_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/19.1 Mobile/15E148 Safari/604.1'), { browser: 'Safari 19', system: 'iPhone' });
  assert.deepEqual(browserOf(''), { browser: 'other', system: 'other' });
});
test('game and server know the same kinds of problems and the same size of pictures', () => {
  const box = read('src/app/report/index.ts'), ids = (t: string, r: RegExp) => [...t.matchAll(r)].map((m) => m[1]);
  assert.deepEqual(ids(/KINDS = \[(.*)\] as const/.exec(box)![1], /\['(\w+)'/g), ids(/^KINDS = \{(.*)\}/m.exec(read('server/bugs.py'))![1], /'(\w+)':/g));
  assert.equal(/MOST = ([\d_]+)/.exec(read('src/app/report/picture.ts'))![1], /^Picture = .*max_length=([\d_]+)/m.exec(read('server/app.py'))![1]);
});
test('every screen can report a bug', () => {
  assert.match(read('src/app/game-frame.ts'), /report: app\.report/);
  // The menu, fights and the page for errors have no bar with it. The first flight is a fight, and drawing takes the same tools as all others.
  for (const f of ['screens/home/index.ts', 'screens/battle/play.ts', 'trouble.ts']) assert.match(read(`src/app/${f}`), /'Report a bug', app\.report/, f);
  assert.match(read('src/app/scanner/main.ts'), /report: \(\) => void openReport/);
});
