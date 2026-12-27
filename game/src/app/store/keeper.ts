/** What the player owns, in memory, with every change passed on to a slower lasting place. Knows nothing about IndexedDB, so tests bring their own shelf. */
import { parseDesign, sameDrawing, type ShipDesign } from '../../core/ship/design.ts';
import type { SavedShip, Settings, ShipSource, Store } from './types.ts';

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
const DEFAULTS: Settings = { introDone: false, reducedMotion: 'system' };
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
    const at = row.pictureAt, placed = isObject(at) && [at.x, at.y, at.w, at.h].every((n) => Number.isFinite(n));
    return {
      id: row.id, source: row.source as ShipSource, design: freeze(parseDesign(row.design)), original: freeze(parseDesign(row.original)),
      ...(row.picture instanceof Blob && { picture: row.picture }), ...(placed && { pictureAt: { x: at.x, y: at.y, w: at.w, h: at.h } as SavedShip['pictureAt'] }),
      created: time(row.created), changed: time(row.changed),
    };
  } catch { return null; }
}
const readSettings = (v: unknown): Settings => ({ introDone: isObject(v) && v.introDone === true, reducedMotion: isObject(v) && v.reducedMotion === 'on' ? 'on' : 'system' });
const readWon = (v: unknown): string[] | null => (Array.isArray(v) && v.every((x) => typeof x === 'string') ? [...new Set(v)] : null);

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

  ships() { return (this.sorted ??= [...this.book.values()].sort((a, b) => b.changed - a.changed || b.created - a.created)); }
  ship(id: string) { return this.book.get(id); }

  addShip(s: { source: ShipSource; design: ShipDesign; picture?: Blob; pictureAt?: SavedShip['pictureAt']; again?: boolean }): SavedShip {
    const design = freeze(parseDesign(s.design));
    // Opening a link or delivering a scan twice must not make two ships. A second copy of a ready-made ship is wanted once the first has been changed.
    const twin = s.again ? undefined : [...this.book.values()].find((o) => o.source === s.source && sameDrawing(o.original, design) && (s.source !== 'copy' || sameDrawing(o.design, design)));
    if (twin) {
      if (!s.picture || twin.picture) return twin;
      return this.write({ ...twin, picture: s.picture, ...(s.pictureAt && { pictureAt: { ...s.pictureAt } }) });
    }
    const now = this.now();
    return this.write({ id: crypto.randomUUID?.() ?? `s${now}-${Math.random().toString(36).slice(2)}`, source: s.source, design, original: design, ...(s.picture && { picture: s.picture }), ...(s.pictureAt && { pictureAt: { ...s.pictureAt } }), created: now, changed: now });
  }
  updateShip(id: string, design: ShipDesign) {
    const s = this.book.get(id);
    if (s) this.write({ ...s, design: freeze(parseDesign(design)), changed: this.now() });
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

  won() { return readWon(this.values.get('won')) ?? []; }
  setWon(ids: string[]) { this.setValue('won', [...new Set(ids)], (v) => readWon(v) !== null); }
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
