/** Takes out what could say who sent a report: the names players gave their ships, the ids they are saved under, and the address of the server. */
export type Hide = (text: string) => string;
type Named = { id: string; names: readonly string[] };

const plain = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The first ship becomes "Ship 1" wherever its id or one of its names stands. `known` are names the game gave itself: they say nothing about anybody, and help to find the bug. */
export function hider(ships: readonly Named[], known: ReadonlySet<string> = new Set()): Hide {
  const as = new Map<string, string>();
  ships.forEach((s, i) => { for (const n of [s.id, ...s.names]) if (n && !known.has(n) && !as.has(n)) as.set(n, `Ship ${i + 1}`); });
  // A name of a letter or two would be found inside ordinary sentences, so it only counts when it stands alone.
  const long = [...as.keys()].filter((n) => n.length > 2).sort((a, b) => b.length - a.length);
  const any = long.length ? new RegExp(`(?<![\\p{L}\\p{N}])(?:${long.map(plain).join('|')})(?![\\p{L}\\p{N}])`, 'gu') : null;
  return (text) => {
    const alone = as.get(text.trim());
    if (alone) return alone;
    const t = text.replace(/\b(?:blob:)?(?:https?|file):\/\/[^/\s"')]*/g, '').replace(/#\/ship\/\S+/g, '#/ship/…');
    return any ? t.replace(any, (n) => as.get(n)!) : t;
  };
}
/** The same for everything inside a piece of JSON, keys too. */
export function hidden(v: unknown, hide: Hide): unknown {
  if (typeof v === 'string') return hide(v);
  if (Array.isArray(v)) return v.map((x) => hidden(x, hide));
  if (typeof v === 'object' && v !== null) return Object.fromEntries(Object.entries(v).map(([k, x]) => [hide(k), hidden(x, hide)]));
  return v;
}
