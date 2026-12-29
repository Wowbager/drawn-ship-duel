import './styles/base.css';
import { CLASSIC_SHIPS, ENEMIES, READY_SHIPS } from '../core/content/index.ts';
import { hangGlass } from './glass/index.ts';
import { keepFull } from './full-screen.ts';
import { listenForErrors } from './report/errors.ts';
import { openReport } from './report/index.ts';
import { Router, type Loader } from './router.ts';
import { findServer } from './server.ts';
import { openStore } from './store/index.ts';
import { setVolume, startSound } from '../sound/index.ts';
import { makeToast } from './toasts.ts';
import type { App } from './types.ts';

/** Every folder in screens/ is a screen of its own, fetched when it is first opened. */
const SCREENS = import.meta.glob('./screens/*/index.ts');
const load: Loader = (name) => {
  const get = SCREENS[`./screens/${name}/index.ts`];
  return get ? (get() as ReturnType<Loader>) : Promise.reject(new Error(`There is no screen called ${name}.`));
};

const KNOWN = new Set([...READY_SHIPS, ...CLASSIC_SHIPS, ...Object.values(ENEMIES)].map((s) => s.design.name));

async function start() {
  listenForErrors();
  const asked = findServer(), store = await openStore(), toast = makeToast();
  const app: App = { go: (r, how) => void router.go(r, how), from: () => router.from(), store, server: null, asked, toast, report };
  function report() {
    const { route, screen } = router.now();
    void openReport({ app, screen: route.screen, server: app.server, known: KNOWN, sight: screen?.report?.(), ...(route.screen === 'ready' && { mission: route.mission }), ...(route.screen === 'editor' && { ship: route.ship }) });
  }
  let answered = 0;
  void asked.then((s) => { app.server = s; answered = performance.now(); });

  const system = matchMedia('(prefers-reduced-motion: reduce)');
  const motion = () => {
    const s = store.settings(), root = document.documentElement;
    root.toggleAttribute('data-calm', system.matches || s.reducedMotion === 'on'); root.toggleAttribute('data-worn', s.worn);
  };
  let loud = store.settings().volume;
  startSound(loud);
  let lasting = store.lasting;
  store.onChange(() => {
    motion();
    if (store.settings().volume !== loud) setVolume(loud = store.settings().volume);
    if (lasting && !store.lasting) toast('Changes can no longer be saved here. Reload the page to try again.');
    lasting = store.lasting;
  });
  system.addEventListener('change', motion);
  motion();
  hangGlass(store);
  keepFull(store);

  const router = new Router(document.getElementById('screen')!, app, load, async (r) => {
    if (r.screen !== 'draw') return;
    // Only drawing needs the server from the start. It may have been switched on after the page was opened, so ask again if the answer is old.
    await asked;
    if (!app.server && performance.now() - answered > 5000) app.server = await findServer();
  });
  await router.start();
}
void start();
