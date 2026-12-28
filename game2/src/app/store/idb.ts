/** The browser database behind the store, and a word to other tabs after every change. */
import type { Row, Shelf, Table } from './keeper.ts';

const NAME = 'drawn-ship-duel-2';
/** One step per version, each from the one before. Never change a step that has been released; add one. */
const STEPS: ((db: IDBDatabase, change: IDBTransaction) => void)[] = [
  (db) => { db.createObjectStore('ships', { keyPath: 'id' }); db.createObjectStore('values', { keyPath: 'id' }); },
];

const answer = <T>(r: IDBRequest<T>) => new Promise<T>((yes, no) => { r.onsuccess = () => yes(r.result); r.onerror = () => no(r.error); });

export async function openIdb(name = NAME): Promise<Shelf> {
  const lost = new Set<() => void>(), elsewhere = new Set<(t: Table, id: string) => void>();
  const db = await new Promise<IDBDatabase>((yes, no) => {
    const r = indexedDB.open(name, STEPS.length);
    // Another tab holding an old version open must not keep the game from starting.
    let late = false;
    const slow = setTimeout(() => { late = true; no(new Error('The database did not open in time.')); }, 4000);
    r.onupgradeneeded = (e) => { for (const step of STEPS.slice(e.oldVersion)) step(r.result, r.transaction!); };
    // Nobody waits for it any more, and left open it would hold up the next version in another tab.
    r.onsuccess = () => { clearTimeout(slow); if (late) r.result.close(); else yes(r.result); };
    r.onerror = () => { clearTimeout(slow); no(r.error); };
  });
  db.onversionchange = () => { db.close(); for (const f of lost) f(); };
  db.onclose = () => { for (const f of lost) f(); };

  const tabs = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(name);
  if (tabs) tabs.onmessage = ({ data }) => { if (data && (data.table === 'ships' || data.table === 'values') && typeof data.id === 'string') for (const f of elsewhere) f(data.table, data.id); };

  const change = (table: Table, id: string, f: (s: IDBObjectStore) => void) => new Promise<void>((yes, no) => {
    const t = db.transaction(table, 'readwrite');
    f(t.objectStore(table));
    t.oncomplete = () => { tabs?.postMessage({ table, id }); yes(); };
    t.onabort = t.onerror = () => no(t.error);
  });
  let asked = false;
  return {
    all: (table) => answer(db.transaction(table).objectStore(table).getAll()),
    get: (table, id) => answer(db.transaction(table).objectStore(table).get(id)),
    put(table, row: Row) {
      // Once there is something to lose, ask the browser not to throw it away when space runs short.
      if (table === 'ships' && !asked) { asked = true; void navigator.storage?.persist?.().catch(() => false); }
      return change(table, row.id, (s) => s.put(row));
    },
    remove: (table, id) => change(table, id, (s) => s.delete(id)),
    onElsewhere: (f) => { elsewhere.add(f); }, onLost: (f) => { lost.add(f); },
  };
}
