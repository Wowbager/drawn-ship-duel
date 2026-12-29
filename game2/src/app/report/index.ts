/**
 * Report a bug: the same small box from every screen. First the player's own words, which are enough; then what they may add, all of it off until they switch it on
 * and shown before it is sent; what kind of problem it is comes last. Nothing says who sent it. The server's side is server/bugs.py.
 */
import './report.css';
import { privacyButton } from '../privacy.ts';
import type { App, ServerInfo, Sight } from '../types.ts';
import { dialog, h, usesTouch, type Child } from '../ui.ts';
import { photoOnly, takePicture, toBase64 } from './picture.ts';
import { hiderFor, stateOf } from './state.ts';

/** The names are those of server/bugs.py. */
export const KINDS = [['broken', 'Doesn’t work'], ['looks', 'Looks wrong'], ['scan', 'Scan is wrong'], ['slow', 'Too slow'], ['unclear', 'Confusing']] as const;
type Kind = (typeof KINDS)[number][0];
const LONGEST = 2000;
/** What was typed stays until it is sent, however the box was closed. */
let draft: { text: string; kind: Kind | null } = { text: '', kind: null };

export type Where = { app: Pick<App, 'store' | 'toast'>; screen: string; mission?: string; ship?: string; server: ServerInfo | null; /** Names the game gave its own ships. */ known?: ReadonlySet<string>; sight?: Sight };

export async function openReport(o: Where): Promise<void> {
  if (document.querySelector('dialog.report[open]')) return;
  const sight = o.sight ?? {}, hide = hiderFor(o.app.store, o.known, sight.names);
  // Before the box covers it. The picture itself is only made when it is switched on.
  let develop: (() => Promise<Blob>) | null = null;
  try { develop = takePicture(hide, sight.repaint); } catch (e) { console.warn('No picture of this page:', e); }

  const say = h('p', { class: 'note error', role: 'alert', hidden: true }), tell = (t: string) => { say.textContent = t; say.hidden = !t; };
  const text = h('textarea', { rows: 3, maxlength: LONGEST, 'aria-label': 'What went wrong?', placeholder: 'A few words are enough', oninput: () => { draft.text = text.value; tell(''); } });
  text.value = draft.text;

  const urls: string[] = [], added: Record<string, unknown> = {};
  /** A switch for one thing to add. It is on only once the thing is there and can be looked at. */
  function extra(key: 'screenshot' | 'state' | 'scan', name: string, make: () => Promise<{ send: unknown; show: Child }>) {
    const word = h('em', null, 'Off'), shown = h('div', { class: 'added', hidden: true });
    const row = h('button', { type: 'button', class: 'row', role: 'switch', 'aria-checked': false, onclick: async () => {
      if (row.disabled) return;
      const on = !(key in added);
      delete added[key]; shown.hidden = true; tell('');
      if (on) {
        row.disabled = true; word.textContent = 'One moment';
        try { const { send, show } = await make(); added[key] = send; shown.replaceChildren(...[show].flat().filter((c): c is Node => c instanceof Node)); shown.hidden = false; }
        catch (e) { console.warn(e); tell(`${name} can’t be added here. Your words are enough.`); }
        row.disabled = false;
      }
      word.textContent = key in added ? 'On' : 'Off'; row.setAttribute('aria-checked', String(key in added));
    } }, name, word);
    return [row, shown];
  }
  const picture = async (b: Blob, alt: string) => { const url = URL.createObjectURL(b); urls.push(url); return { send: await toBase64(b), show: h('a', { href: url, target: '_blank', title: 'Look at it in full size' }, h('img', { src: url, alt })) }; };
  const extras = [
    develop && extra('screenshot', 'Screenshot', async () => picture(await develop(), 'What the screenshot shows')),
    extra('state', 'Game state', async () => {
      const state = stateOf({ screen: o.screen, mission: o.mission, ship: o.ship, store: o.app.store, server: !!o.server, sight }, hide);
      return { send: state, show: h('details', null, h('summary', null, 'See what is in it'), h('pre', { class: 'scroll can-copy', tabindex: 0 }, JSON.stringify(state, null, 1))) };
    }),
    sight.scan && extra('scan', 'Photo of your drawing', async () => picture(await photoOnly(sight.scan!), 'The photo of your drawing')),
  ];
  const kinds = h('div', { class: 'tabs', role: 'group', 'aria-label': 'What kind of problem?' });
  const showKinds = () => kinds.replaceChildren(...KINDS.map(([k, label]) => h('button', { type: 'button', 'aria-pressed': draft.kind === k, onclick: (e) => { draft.kind = draft.kind === k ? null : k; for (const b of kinds.children) b.setAttribute('aria-pressed', String(b === e.currentTarget && draft.kind === k)); } }, label)));
  showKinds();

  async function send(): Promise<boolean> {
    const words = text.value.trim();
    if (!words) { tell('Write a few words about what went wrong.'); text.focus(); return false; }
    tell('');
    try {
      const r = await fetch('api/bugs', { method: 'POST', headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(40_000), credentials: 'omit', body: JSON.stringify({ text: hide(words), ...(draft.kind && { kind: draft.kind }), ...added }) });
      if (r.ok) return true;
      const why = r.headers.get('content-type')?.includes('json') ? await r.json().then((v) => v?.detail, () => null) : null;
      tell(typeof why === 'string' ? why : 'The report could not be sent. Please try again later.');
    } catch { tell('No connection to the server. What you wrote stays here, so you can try again later.'); }
    say.scrollIntoView({ block: 'nearest' });
    return false;
  }
  const asked = dialog({
    title: 'Report a bug', class: 'report',
    body: [h('label', null, h('span', null, 'What went wrong?'), text), h('div', { class: 'extras' }, h('p', { class: 'soft' }, 'Add more if you like. No names are sent. ', privacyButton(o.server)), extras), h('div', null, h('p', { class: 'soft' }, 'What kind of problem?'), kinds), say],
    choices: [{ value: 'send', label: 'Send', look: 'main', first: send }, { value: 'close', label: 'Close' }],
  });
  // On a phone the keyboard would cover the box before anybody has read it.
  if (!usesTouch()) text.focus();
  const done = await asked;
  for (const u of urls) URL.revokeObjectURL(u);
  if (done === 'send') { draft = { text: '', kind: null }; o.app.toast('Thank you. Your report was sent.'); }
}
