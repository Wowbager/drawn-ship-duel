/** Whose game this is, what it is built on, and all licences word for word, as they ask for. */
import { mailLink, openPrivacy } from './privacy.ts';
import type { App } from './types.ts';
import { dialog, h } from './ui.ts';

/** Where the source code is: `repository` in package.json, filled in by vite.config.ts. The GPL wants everybody who gets the game to be able to get it. */
declare const __SOURCE__: string | undefined;
const SOURCE = typeof __SOURCE__ === 'undefined' ? '' : __SOURCE__;

export async function credits(app: App) {
  const what = await dialog({
    title: 'About', class: 'help-dialog',
    body: [
      h('p', null, 'Drawn ship duel, © 2026 Ben Dedic. Questions and ideas: ', mailLink()),
      h('p', null, 'Free software under the GNU General Public License, version 3, without any warranty. ', SOURCE ? h('a', { href: SOURCE, target: '_blank', rel: 'noopener' }, 'Source code') : 'Write to me for the source code.'),
      h('p', null, 'Based on Event Horizon by Pavel Zinchenko, also under that licence: the strength of parts and weapons comes from its data. The code, pictures and sounds here are our own, and the two games are not connected.'),
      h('p', null, 'Lettering: VT323 by Peter Hull. Fights are drawn with PixiJS. QR codes come from qrcode-generator by Kazuhiko Arase.'),
    ],
    choices: [{ value: 'close', label: 'Close', look: 'main' }, { value: 'privacy', label: 'Privacy' }, { value: 'all', label: 'Licences' }],
  });
  if (what === 'privacy') { await app.asked; await openPrivacy(app.server); return; }
  if (what !== 'all') return;
  try {
    const { default: text } = await import('virtual:licences');
    await dialog({ title: 'Licences', class: 'licences', body: h('pre', { class: 'scroll can-copy', tabindex: 0 }, text), choices: [{ value: 'close', label: 'Close', look: 'main' }] });
  } catch { app.toast('The licences could not be loaded. Try again in a moment.'); }
}
