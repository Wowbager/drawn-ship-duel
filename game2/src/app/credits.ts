/** Who made what this game is built on, and their licences word for word, as they ask for. */
import type { App } from './types.ts';
import { dialog, h } from './ui.ts';

export async function credits(app: App) {
  const what = await dialog({
    title: 'Credits', class: 'help-dialog',
    body: [
      h('p', null, 'Inspired by Event Horizon by Pavel Zinchenko. The strength of parts and weapons follows that game. All code, pictures and sounds here are our own, and the two games are not connected.'),
      h('p', null, 'Lettering: VT323 by Peter Hull. Fights are drawn with PixiJS. QR codes come from qrcode-generator by Kazuhiko Arase.'),
    ],
    choices: [{ value: 'close', label: 'Close', look: 'main' }, { value: 'all', label: 'Licences' }],
  });
  if (what !== 'all') return;
  try {
    const { default: text } = await import('virtual:licences');
    await dialog({ title: 'Licences', class: 'licences', body: h('pre', { class: 'scroll can-copy', tabindex: 0 }, text), choices: [{ value: 'close', label: 'Close', look: 'main' }] });
  } catch { app.toast('The licences could not be loaded. Try again in a moment.'); }
}
