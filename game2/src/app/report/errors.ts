/** Remembers the last errors, only in this page's memory, so that a report can bring them along if the player wants that. */
type Noted = { at: number; what: string };
const MOST = 6, LENGTH = 900, noted: Noted[] = [];

const inWords = (e: unknown): string => (e instanceof Error ? (e.stack?.includes(e.message) ? e.stack : `${e.name}: ${e.message}\n${e.stack ?? ''}`) : String(e));
export function note(...what: unknown[]) {
  noted.push({ at: performance.now(), what: what.map(inWords).join(' ').slice(0, LENGTH) });
  if (noted.length > MOST) noted.shift();
}
/** Newest last. */
export const lastErrors = () => noted.map((n) => ({ secondsAgo: Math.round((performance.now() - n.at) / 1000), what: n.what }));

/** What the game catches itself goes to the console, so that is listened to as well. */
export function listenForErrors() {
  addEventListener('error', (e) => note(e.error ?? e.message));
  addEventListener('unhandledrejection', (e) => note(e.reason));
  const say = console.error;
  console.error = (...what: unknown[]) => { note(...what); say.apply(console, what); };
}
