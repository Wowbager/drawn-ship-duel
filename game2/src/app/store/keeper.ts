/** What the player owns, in memory, with every change passed on to a slower lasting place. Knows nothing about IndexedDB, so tests bring their own shelf. */
import { parseDesign, sameDrawing, type ShipDesign } from '../../core/ship/design.ts';
import { newProgress, type Progress } from '../../core/campaign/progress.ts';
import { MATERIALS, stock } from '../../core/economy/materials.ts';
import type { Build, Deal } from '../../core/economy/yard.ts';
import { levels, MOD_IDS, MODIFIERS, type ModId, type Mods } from '../../core/ship/modifiers.ts';
import type { Place, SavedShip, Settings, ShipSource, Store } from './types.ts';

export type Table = 'ships' | 'values';
export type Row = { id: string; [field: string]: unknown };
/** The lasting place. `put` and `remove` resolve once it is really written. */
export interface Shelf {
  all(table: Table): Promise<unknown[]>;
  get(table: Table, id: string): Promise<unknown>;
  put(table: Table, row: Row): Promise<void>;
  remove(table: Table, id: string): Promise<void>;
  /** Another tab changed a row. */
  onElsewhere(f: (table: Table, id: string) => void): void;
  /** The lasting place went away, for example because a newer version opened in another tab. */
  onLost(f: () => void): void;
}

const SOURCES: ShipSource[] = ['drawn', 'copy', 'received'];
const DEFAULTS: Settings = { introDone: false, reducedMotion: 'system', worn: true, volume: 0.6 };
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const time = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

function freeze<T>(v: T): T {
  if (typeof v === 'object' && v !== null && !Object.isFrozen(v) && !(v instanceof Blob)) { Object.freeze(v); Object.values(v).forEach(freeze); }
  return v;
}
/** Null for anything this version can't read. Such rows stay on the shelf untouched. */
export function readShip(row: unknown): SavedShip | null {
  if (!isObject(row) || typeof row.id !== 'string' || !row.id || !SOURCES.includes(row.source as ShipSource)) return null;
  try {
    const design = freeze(parseDesign(row.design)), at = row.pictureAt, placed = isObject(at) && [at.x, at.y, at.w, at.h].every((n) => Number.isFinite(n));
    return {
      id: row.id, source: row.source as ShipSource, place: row.place === 'quick' ? 'quick' : 'campaign', mods: readMods(row.mods, design), build: readBuild(row.build), design, original: freeze(parseDesign(row.original)),
      ...(row.picture instanceof Blob && { picture: row.picture }), ...(placed && { pictureAt: { x: at.x, y: at.y, w: at.w, h: at.h } as SavedShip['pictureAt'] }),
      created: time(row.created), changed: time(row.changed),
    };
  } catch { return null; }
}
const readSettings = (v: unknown): Settings => ({ introDone: isObject(v) && v.introDone === true, reducedMotion: isObject(v) && v.reducedMotion === 'on' ? 'on' : 'system', worn: !(isObject(v) && v.worn === false),
  volume: isObject(v) && typeof v.volume === 'number' && v.volume >= 0 && v.volume <= 1 ? v.volume : DEFAULTS.volume });
/** Two modifiers for engines became one. */
const RENAMED: Record<string, ModId> = { speed: 'engine', turning: 'engine' };
/** Ships had two modifiers once. Of those the one the ship earns more levels for stays. */
function readMods(v: unknown, d: ShipDesign): Mods {
  if (!isObject(v)) return {};
  const known = [v.id, v.shape, v.space].flatMap((was): ModId[] => { const id = typeof was !== 'string' ? null : Object.hasOwn(RENAMED, was) ? RENAMED[was] : (was as ModId); return id && MOD_IDS.includes(id) ? [id] : []; });
  if (!known.length) return {};
  return { id: known.reduce((a, b) => (levels(d)[MODIFIERS[b].source] > levels(d)[MODIFIERS[a].source] ? b : a)) };
}
const whole = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
const readStock = (v: Record<string, unknown>) => stock(Object.fromEntries(MATERIALS.map((m) => [m, whole(v[m])])));
/** A build that can't be read costs the copies, but never the plan. */
function readBuild(v: unknown): Build | null {
  if (!isObject(v) || !Number.isInteger(v.copies) || (v.copies as number) <= 0) return null;
  try { const design = freeze(parseDesign(v.design)); return { design, mods: readMods(v.mods, design), copies: v.copies as number, ...(isObject(v.paid) && { paid: readStock(v.paid) }) }; } catch { return null; }
}
/** Null when nothing usable is there. */
const readProgress = (v: unknown): Progress | null => (isObject(v) && isObject(v.wins) && isObject(v.bank) ? {
  wins: Object.fromEntries(Object.entries(v.wins).map(([k, n]) => [k, whole(n)])), bank: readStock(v.bank),
  // What is in the bank was found, whatever the list says.
  found: MATERIALS.filter((m) => newProgress().found.includes(m) || whole((v.bank as Record<string, unknown>)[m]) > 0 || (Array.isArray(v.found) && v.found.includes(m))),
} : null);

const newId = (now: number) => crypto.randomUUID?.() ?? `s${now}-${Math.random().toString(36).slice(2)}`;

export class Keeper implements Store {
  lasting: boolean;
  private shelf: Shelf | null;
  private book = new Map<string, SavedShip>();
  /** Rows as they are on the shelf, so that fields this version doesn't know survive an edit. */
  private rows = new Map<string, Row>();
  /** As first seen, also of removed ships, so that nothing handed back can change them. */
  private originals = new Map<string, ShipDesign>();
  private values = new Map<string, unknown>();
  private sorted: SavedShip[] | null = null;
  private listeners = new Set<() => void>();
  private lastTime = 0;

  private constructor(shelf: Shelf | null) { this.shelf = shelf; this.lasting = !!shelf; }

  static async open(shelf: Shelf | null): Promise<Keeper> {
    const k = new Keeper(shelf);
    if (!shelf) return k;
    const [ships, values] = await Promise.all([shelf.all('ships'), shelf.all('values')]);
    for (const row of ships) k.take(row);
    for (const row of values) if (isObject(row) && typeof row.id === 'string') k.values.set(row.id, row.value);
    shelf.onElsewhere(async (table, id) => {
      try {
        const row = await shelf.get(table, id);
        if (table === 'ships') { k.book.delete(id); k.rows.delete(id); k.take(row); } else if (isObject(row)) k.values.set(id, row.value); else k.values.delete(id);
        k.changed();
      } catch { /* the next start reads it again */ }
    });
    shelf.onLost(() => k.lose());
    return k;
  }

  ships(place: Place) { return (this.sorted ??= [...this.book.values()].sort((a, b) => b.changed - a.changed || b.created - a.created)).filter((s) => s.place === place); }
  ship(id: string) { return this.book.get(id); }

  addShip(s: { place: Place; source: ShipSource; design: ShipDesign; picture?: Blob; pictureAt?: SavedShip['pictureAt']; again?: boolean }): SavedShip {
    const design = freeze(parseDesign(s.design));
    // Opening a link or delivering a scan twice must not make two ships. A second copy of a ready-made ship is wanted once the first has been changed.
    const twin = s.again ? undefined : [...this.book.values()].find((o) => o.place === s.place && o.source === s.source && sameDrawing(o.original, design) && (s.source !== 'copy' || sameDrawing(o.design, design)));
    if (twin) {
      if (!s.picture || twin.picture) return twin;
      return this.write({ ...twin, picture: s.picture, ...(s.pictureAt && { pictureAt: { ...s.pictureAt } }) });
    }
    const now = this.now();
    return this.write({ id: newId(now), source: s.source, place: s.place, mods: {}, build: null, design, original: design, ...(s.picture && { picture: s.picture }), ...(s.pictureAt && { pictureAt: { ...s.pictureAt } }), created: now, changed: now });
  }
  updateShip(id: string, design: ShipDesign) {
    const s = this.book.get(id);
    if (!s) return;
    const next = freeze(parseDesign(design));
    // A new name is not a change to the ship, so what was built takes it at once.
    const build = s.build && s.build.design.name !== next.name ? { ...s.build, design: freeze({ ...s.build.design, name: next.name }) } : s.build;
    this.write({ ...s, design: next, build, changed: this.now() });
  }
  setMods(id: string, mods: Mods) { const s = this.book.get(id); if (s) this.write({ ...s, mods: readMods(mods, s.design), changed: this.now() }); }
  copyShip(id: string, to: Place) {
    const s = this.book.get(id);
    if (!s) return undefined;
    const now = this.now();
    // Cheaper to build means nothing where building is free.
    return this.write({ ...s, id: newId(now), place: to, build: null, mods: to === 'quick' && s.mods.id === 'light' ? {} : s.mods, created: now, changed: now });
  }
  settle(id: string, deal: Deal) {
    const s = this.book.get(id);
    if (!s) return;
    // The time of the last change stays: building isn't drawing, and the list shouldn't jump about.
    this.write({ ...s, build: deal.build });
    this.setProgress({ ...this.progress(), bank: deal.bank });
  }
  removeShip(id: string) {
    const s = this.book.get(id);
    if (!s) return undefined;
    this.book.delete(id);
    this.save((shelf) => shelf.remove('ships', id));
    this.changed();
    return s;
  }
  restoreShip(s: SavedShip) { this.write(s); }

  progress() { return readProgress(this.values.get('progress')) ?? newProgress(); }
  setProgress(p: Progress) { this.setValue('progress', p, (v) => readProgress(v) !== null); }
  startOver() { for (const s of this.ships('campaign')) if (s.build) this.write({ ...s, build: null }); this.setProgress(newProgress()); }
  settings() { return readSettings(this.values.get('settings')); }
  setSettings(s: Partial<Settings>) { const old = this.values.get('settings'); this.setValue('settings', { ...DEFAULTS, ...(isObject(old) && old), ...s }, isObject); }
  recall<T>(key: string) { return structuredClone(this.values.get(`recall:${key}`)) as T | undefined; }
  remember(key: string, value: unknown) { this.setValue(`recall:${key}`, value === undefined ? null : JSON.parse(JSON.stringify(value)), () => true); }

  onChange(f: () => void) { this.listeners.add(f); return () => { this.listeners.delete(f); }; }

  private take(row: unknown) {
    const s = readShip(row);
    if (!s) { if (row !== undefined) console.warn('A saved ship could not be read. It was left as it is.'); return; }
    this.book.set(s.id, s); this.rows.set(s.id, row as Row); this.originals.set(s.id, s.original); this.sorted = null;
  }
  private write(s: SavedShip): SavedShip {
    const old = this.rows.get(s.id), original = this.originals.get(s.id) ?? s.original, row: Row = { ...old, ...s, original: old?.original ?? original };
    const kept = Object.freeze({ ...s, original });
    this.originals.set(s.id, original);
    this.book.set(s.id, kept); this.rows.set(s.id, row);
    this.save((shelf) => shelf.put('ships', row));
    this.changed();
    return kept;
  }
  private setValue(id: string, value: unknown, readable: (v: unknown) => boolean) {
    const old = this.values.get(id);
    // Something we can't read may matter to a newer version, so it is moved aside instead of written over.
    if (old !== undefined && !readable(old)) this.save((shelf) => shelf.put('values', { id: `unread:${id}:${this.now()}`, value: old }));
    this.values.set(id, value);
    this.save((shelf) => shelf.put('values', { id, value }));
    this.changed();
  }
  private save(f: (shelf: Shelf) => Promise<void>) { if (this.shelf) f(this.shelf).catch((e) => { console.warn('Could not save:', e); this.lose(); }); }
  private lose() { if (this.lasting) { this.lasting = false; this.changed(); } }
  private changed() { this.sorted = null; for (const f of [...this.listeners]) f(); }
  /** Never the same twice, so that "newest first" is always clear. */
  private now() { return (this.lastTime = Math.max(Date.now(), this.lastTime + 1)); }
}
