import test from 'node:test';
import assert from 'node:assert/strict';
import { Keeper, readShip, type Row, type Shelf, type Table } from '../../src/app/store/keeper.ts';
import { CLASSIC_SHIPS, READY_SHIPS } from '../../src/core/content/index.ts';
import { newProgress, type Progress } from '../../src/core/campaign/progress.ts';
import { MATERIALS, stock } from '../../src/core/economy/materials.ts';
import { build } from '../../src/core/economy/yard.ts';
import type { ShipDesign } from '../../src/core/ship/design.ts';
import { buildShip, statusOf } from '../../src/app/campaign/yard.ts';

/** A database shared by any number of tabs. */
class Cupboard {
  tables: Record<Table, Map<string, unknown>> = { ships: new Map(), values: new Map() };
  tabs: { f?: (t: Table, id: string) => void; lost?: () => void }[] = [];
  full = false;
  tab(): Shelf {
    const me: Cupboard['tabs'][number] = {}, tell = (t: Table, id: string) => { for (const o of this.tabs) if (o !== me) o.f?.(t, id); };
    this.tabs.push(me);
    const write = async (t: Table, id: string, f: () => void) => { await null; if (this.full) throw new Error('full'); f(); tell(t, id); };
    return {
      all: async (t) => [...this.tables[t].values()].map((v) => structuredClone(v)), get: async (t, id) => structuredClone(this.tables[t].get(id)),
      put: (t, row: Row) => { const v = structuredClone(row); return write(t, row.id, () => this.tables[t].set(row.id, v)); }, remove: (t, id) => write(t, id, () => this.tables[t].delete(id)),
      onElsewhere: (f) => { me.f = f; }, onLost: (f) => { me.lost = f; },
    };
  }
}
const settle = () => new Promise((r) => setTimeout(r, 5));
const [raider, fortress] = CLASSIC_SHIPS.map((s) => s.design);
const named = (name: string): ShipDesign => ({ ...raider, name });
const wins = (...ids: string[]): Progress => ({ ...newProgress(), wins: Object.fromEntries(ids.map((id) => [id, 1])) });
const smaller: ShipDesign = { ...raider, blocks: raider.blocks.slice(1) };

test('ships and progress are there again after a restart', async () => {
  const c = new Cupboard(), a = await Keeper.open(c.tab()), picture = new Blob(['x']);
  const s = a.addShip({ place: 'campaign', source: 'drawn', design: raider, picture, pictureAt: { x: 0, y: 1, w: 2, h: 3 } });
  a.setProgress(wins('dot')); a.setSettings({ introDone: true }); a.remember('quick', { ship: s.id });
  assert.equal(a.ship(s.id)!.design.name, 'Raider');
  await settle();
  const b = await Keeper.open(c.tab());
  assert.deepEqual(b.ship(s.id)!.design, raider);
  assert.equal(b.ship(s.id)!.picture!.size, 1);
  assert.deepEqual(b.ship(s.id)!.pictureAt, { x: 0, y: 1, w: 2, h: 3 });
  assert.deepEqual(b.progress(), wins('dot'));
  assert.deepEqual(b.settings(), { introDone: true, reducedMotion: 'system', worn: true, volume: 0.6 });
  assert.deepEqual(b.recall('quick'), { ship: s.id });
  assert.equal(b.lasting, true);
});
test('the original never changes, whatever happens to the ship', async () => {
  const c = new Cupboard(), a = await Keeper.open(c.tab()), mine = structuredClone(raider), s = a.addShip({ place: 'campaign', source: 'drawn', design: mine });
  mine.blocks.pop();
  a.updateShip(s.id, smaller); a.updateShip(s.id, named('Other'));
  assert.equal(a.ship(s.id)!.design.name, 'Other');
  assert.throws(() => { a.ship(s.id)!.original.blocks.pop(); });
  a.restoreShip({ ...a.removeShip(s.id)!, original: smaller });
  await settle();
  const b = await Keeper.open(c.tab());
  for (const k of [a, b]) assert.deepEqual(k.ship(s.id)!.original, raider);
});
test('the same drawing twice is one ship, but a changed copy leaves room for a new one', async () => {
  const a = await Keeper.open(null), s = a.addShip({ place: 'campaign', source: 'received', design: raider });
  a.updateShip(s.id, smaller);
  assert.equal(a.addShip({ place: 'campaign', source: 'received', design: raider }).id, s.id);
  assert.notEqual(a.addShip({ place: 'campaign', source: 'drawn', design: raider }).id, s.id);
  const copy = a.addShip({ place: 'campaign', source: 'copy', design: fortress });
  assert.equal(a.addShip({ place: 'campaign', source: 'copy', design: fortress }).id, copy.id);
  a.updateShip(copy.id, { ...fortress, blocks: fortress.blocks.slice(1) });
  assert.notEqual(a.addShip({ place: 'campaign', source: 'copy', design: fortress }).id, copy.id);
});
test('newest change first, and undoing a removal', async () => {
  const a = await Keeper.open(null), one = a.addShip({ place: 'campaign', source: 'drawn', design: raider }), two = a.addShip({ place: 'campaign', source: 'drawn', design: fortress });
  assert.deepEqual(a.ships('campaign').map((s) => s.id), [two.id, one.id]);
  a.updateShip(one.id, smaller);
  assert.deepEqual(a.ships('campaign').map((s) => s.id), [one.id, two.id]);
  const gone = a.removeShip(one.id)!;
  assert.equal(a.ships('campaign').length, 1);
  a.restoreShip(gone);
  assert.deepEqual(a.ship(one.id)!.design, smaller);
  assert.equal(a.removeShip('nobody'), undefined);
});
test('unreadable rows are skipped, kept, and never written over', async () => {
  const c = new Cupboard(), future = { id: 'new', source: 'drawn', design: { ...raider, version: 99 }, original: raider };
  c.tables.ships.set('junk', { id: 'junk', design: 4 }); c.tables.ships.set('new', future); c.tables.ships.set('text', 'hello');
  c.tables.values.set('progress', { id: 'progress', value: { stars: 5 } }); c.tables.values.set('settings', { id: 'settings', value: 'x' }); c.tables.values.set('odd', 7);
  const a = await Keeper.open(c.tab());
  assert.deepEqual([a.ships('campaign'), a.progress(), a.settings().introDone], [[], newProgress(), false]);
  a.setProgress(wins('dot')); a.setSettings({ introDone: true }); a.addShip({ place: 'campaign', source: 'drawn', design: raider });
  await settle();
  assert.deepEqual(c.tables.ships.get('new'), future);
  assert.ok(c.tables.ships.has('junk') && c.tables.ships.has('text'));
  assert.ok([...c.tables.values.values()].some((v) => JSON.stringify(v).includes('"stars":5')));
  assert.deepEqual((await Keeper.open(c.tab())).progress(), wins('dot'));
});
test('fields from a newer version survive an edit', async () => {
  const c = new Cupboard();
  c.tables.ships.set('s', { id: 's', source: 'copy', design: raider, original: raider, created: 1, changed: 1, colour: 'green' });
  const a = await Keeper.open(c.tab());
  a.updateShip('s', smaller);
  await settle();
  assert.equal((c.tables.ships.get('s') as { colour: string }).colour, 'green');
});
test('tabs follow each other', async () => {
  const c = new Cupboard(), a = await Keeper.open(c.tab()), b = await Keeper.open(c.tab());
  let calls = 0;
  const stop = b.onChange(() => calls++);
  const s = a.addShip({ place: 'campaign', source: 'drawn', design: raider });
  a.setProgress(wins('dot'));
  await settle();
  assert.equal(b.ships('campaign').length, 1); assert.deepEqual(b.progress(), wins('dot')); assert.equal(calls, 2);
  b.updateShip(s.id, smaller);
  await settle();
  assert.deepEqual(a.ship(s.id)!.design, smaller);
  a.removeShip(s.id);
  await settle();
  assert.equal(b.ship(s.id), undefined);
  stop(); const before = calls; a.setProgress(newProgress()); await settle(); assert.equal(calls, before);
});
test('without a lasting place, or with a full one, the game goes on', async () => {
  const none = await Keeper.open(null);
  assert.equal(none.lasting, false);
  none.addShip({ place: 'campaign', source: 'drawn', design: raider }); assert.equal(none.ships('campaign').length, 1);
  const c = new Cupboard(), a = await Keeper.open(c.tab());
  let told = 0; a.onChange(() => told++);
  c.full = true;
  a.setProgress(wins('dot'));
  await settle();
  assert.equal(a.lasting, false); assert.equal(told, 2); assert.deepEqual(a.progress(), wins('dot'));
});

const rich = { ...newProgress(), bank: stock({ metal: 500, crystal: 50, isotopes: 50 }), found: [...MATERIALS] };
const wasp = READY_SHIPS.find((s) => s.id === 'wasp')!.design;
test('the shipyard and the hangar are kept apart', async () => {
  const a = await Keeper.open(null), s = a.addShip({ place: 'campaign', source: 'drawn', design: raider });
  assert.notEqual(a.addShip({ place: 'quick', source: 'drawn', design: raider }).id, s.id);
  assert.equal(a.ships('campaign').length, 1); assert.equal(a.ships('quick').length, 1);
  a.setProgress(rich); a.setMods(s.id, { id: 'engine' });
  const copy = a.copyShip(s.id, 'quick')!;
  assert.deepEqual([copy.place, copy.build, copy.mods], ['quick', null, { id: 'engine' }]);
  assert.equal(a.copyShip('nobody', 'quick'), undefined);
});
test('ship and bank change together, and both are there after a restart', async () => {
  const c = new Cupboard(), a = await Keeper.open(c.tab()), s = a.addShip({ place: 'campaign', source: 'copy', design: wasp });
  a.setProgress(rich);
  const deal = build(s, { bank: rich.bank, found: MATERIALS, classes: ['scout'] })!;
  assert.ok(deal); a.settle(s.id, deal);
  await settle();
  const b = await Keeper.open(c.tab());
  assert.equal(b.ship(s.id)!.build!.copies, 1);
  assert.deepEqual(b.ship(s.id)!.build!.design, wasp);
  assert.deepEqual(b.progress().bank, deal.bank);
  assert.equal(b.ship(s.id)!.changed, s.changed);
});
test('a new name reaches the built ship, a new drawing does not', async () => {
  const a = await Keeper.open(null), s = a.addShip({ place: 'campaign', source: 'copy', design: wasp });
  a.settle(s.id, { bank: rich.bank, build: { design: wasp, mods: {}, copies: 2 } });
  a.updateShip(s.id, { ...wasp, name: 'Hornet' });
  assert.equal(a.ship(s.id)!.build!.design.name, 'Hornet'); assert.equal(statusOf(a.ship(s.id)!), 'built');
  a.updateShip(s.id, { ...wasp, name: 'Hornet', blocks: wasp.blocks.slice(1) });
  assert.equal(a.ship(s.id)!.build!.design.blocks.length, wasp.blocks.length); assert.equal(statusOf(a.ship(s.id)!), 'changed');
});
test('starting over takes back what was built and won, and leaves the plans', async () => {
  const a = await Keeper.open(null), s = a.addShip({ place: 'campaign', source: 'copy', design: wasp }), q = a.addShip({ place: 'quick', source: 'copy', design: wasp });
  a.setProgress({ ...rich, wins: { dot: 2 } });
  assert.equal(buildShip(a, s.id), true);
  a.startOver();
  assert.equal(a.ship(s.id)!.build, null); assert.deepEqual(a.ship(s.id)!.design, wasp); assert.ok(a.ship(q.id));
  assert.deepEqual(a.progress(), newProgress());
});
test('damaged progress is read as far as it makes sense', async () => {
  const c = new Cupboard();
  c.tables.values.set('progress', { id: 'progress', value: { wins: { dot: 2, nib: 'x' }, bank: { metal: 12.7, crystal: -4, gold: 9 }, found: ['metal', 'gold'] } });
  const p = (await Keeper.open(c.tab())).progress();
  assert.deepEqual(p, { wins: { dot: 2, nib: 0 }, bank: stock({ metal: 12 }), found: ['metal'] });
});
test('ships saved with the two old engine modifiers get the new one', () => {
  const s = { id: 'a', source: 'copy', place: 'campaign', design: READY_SHIPS[0].design, original: READY_SHIPS[0].design, created: 1, changed: 1 };
  for (const old of ['speed', 'turning']) assert.deepEqual(readShip({ ...s, mods: { space: old } })?.mods, { id: 'engine' });
  assert.deepEqual(readShip({ ...s, mods: { id: 'thrift' } })?.mods, { id: 'thrift' });
  // Two modifiers were allowed once: the one that is earned stays.
  const roomy = { ...s, design: { ...s.design, hull: [[[-20, -20], [40, -20], [40, 40], [-20, 40]]] } };
  assert.deepEqual(readShip({ ...roomy, mods: { shape: 'regen', space: 'engine' } })?.mods, { id: 'engine' });
  assert.deepEqual(readShip({ ...s, mods: { space: 'constructor' } })?.mods, {});
});
