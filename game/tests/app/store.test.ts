import test from 'node:test';
import assert from 'node:assert/strict';
import { Keeper, type Row, type Shelf, type Table } from '../../src/app/store/keeper.ts';
import { READY_SHIPS } from '../../src/core/content/index.ts';
import type { ShipDesign } from '../../src/core/ship/design.ts';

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
const [raider, fortress] = READY_SHIPS.map((s) => s.design);
const named = (name: string): ShipDesign => ({ ...raider, name });
const smaller: ShipDesign = { ...raider, blocks: raider.blocks.slice(1) };

test('ships and progress are there again after a restart', async () => {
  const c = new Cupboard(), a = await Keeper.open(c.tab()), picture = new Blob(['x']);
  const s = a.addShip({ source: 'drawn', design: raider, picture, pictureAt: { x: 0, y: 1, w: 2, h: 3 } });
  a.setWon(['dot', 'dot']); a.setSettings({ introDone: true }); a.remember('quick', { ship: s.id });
  assert.equal(a.ship(s.id)!.design.name, 'Raider');
  await settle();
  const b = await Keeper.open(c.tab());
  assert.deepEqual(b.ship(s.id)!.design, raider);
  assert.equal(b.ship(s.id)!.picture!.size, 1);
  assert.deepEqual(b.ship(s.id)!.pictureAt, { x: 0, y: 1, w: 2, h: 3 });
  assert.deepEqual(b.won(), ['dot']);
  assert.deepEqual(b.settings(), { introDone: true, reducedMotion: 'system' });
  assert.deepEqual(b.recall('quick'), { ship: s.id });
  assert.equal(b.lasting, true);
});
test('the original never changes, whatever happens to the ship', async () => {
  const c = new Cupboard(), a = await Keeper.open(c.tab()), mine = structuredClone(raider), s = a.addShip({ source: 'drawn', design: mine });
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
  const a = await Keeper.open(null), s = a.addShip({ source: 'received', design: raider });
  a.updateShip(s.id, smaller);
  assert.equal(a.addShip({ source: 'received', design: raider }).id, s.id);
  assert.notEqual(a.addShip({ source: 'drawn', design: raider }).id, s.id);
  const copy = a.addShip({ source: 'copy', design: fortress });
  assert.equal(a.addShip({ source: 'copy', design: fortress }).id, copy.id);
  a.updateShip(copy.id, { ...fortress, blocks: fortress.blocks.slice(1) });
  assert.notEqual(a.addShip({ source: 'copy', design: fortress }).id, copy.id);
});
test('newest change first, and undoing a removal', async () => {
  const a = await Keeper.open(null), one = a.addShip({ source: 'drawn', design: raider }), two = a.addShip({ source: 'drawn', design: fortress });
  assert.deepEqual(a.ships().map((s) => s.id), [two.id, one.id]);
  a.updateShip(one.id, smaller);
  assert.deepEqual(a.ships().map((s) => s.id), [one.id, two.id]);
  const gone = a.removeShip(one.id)!;
  assert.equal(a.ships().length, 1);
  a.restoreShip(gone);
  assert.deepEqual(a.ship(one.id)!.design, smaller);
  assert.equal(a.removeShip('nobody'), undefined);
});
test('unreadable rows are skipped, kept, and never written over', async () => {
  const c = new Cupboard(), future = { id: 'new', source: 'drawn', design: { ...raider, version: 99 }, original: raider };
  c.tables.ships.set('junk', { id: 'junk', design: 4 }); c.tables.ships.set('new', future); c.tables.ships.set('text', 'hello');
  c.tables.values.set('won', { id: 'won', value: { stars: 5 } }); c.tables.values.set('settings', { id: 'settings', value: 'x' }); c.tables.values.set('odd', 7);
  const a = await Keeper.open(c.tab());
  assert.deepEqual([a.ships(), a.won(), a.settings().introDone], [[], [], false]);
  a.setWon(['dot']); a.setSettings({ introDone: true }); a.addShip({ source: 'drawn', design: raider });
  await settle();
  assert.deepEqual(c.tables.ships.get('new'), future);
  assert.ok(c.tables.ships.has('junk') && c.tables.ships.has('text'));
  assert.ok([...c.tables.values.values()].some((v) => JSON.stringify(v).includes('"stars":5')));
  assert.deepEqual((await Keeper.open(c.tab())).won(), ['dot']);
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
  const s = a.addShip({ source: 'drawn', design: raider });
  a.setWon(['dot']);
  await settle();
  assert.equal(b.ships().length, 1); assert.deepEqual(b.won(), ['dot']); assert.equal(calls, 2);
  b.updateShip(s.id, smaller);
  await settle();
  assert.deepEqual(a.ship(s.id)!.design, smaller);
  a.removeShip(s.id);
  await settle();
  assert.equal(b.ship(s.id), undefined);
  stop(); const before = calls; a.setWon([]); await settle(); assert.equal(calls, before);
});
test('without a lasting place, or with a full one, the game goes on', async () => {
  const none = await Keeper.open(null);
  assert.equal(none.lasting, false);
  none.addShip({ source: 'drawn', design: raider }); assert.equal(none.ships().length, 1);
  const c = new Cupboard(), a = await Keeper.open(c.tab());
  let told = 0; a.onChange(() => told++);
  c.full = true;
  a.setWon(['dot']);
  await settle();
  assert.equal(a.lasting, false); assert.equal(told, 2); assert.deepEqual(a.won(), ['dot']);
});
