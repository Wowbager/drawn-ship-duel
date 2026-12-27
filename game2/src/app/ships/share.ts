/** Shows the link and QR code of a ship, and says honestly who can open them. */
import './ships.css';
import type { ShipDesign } from '../../core/ship/design.ts';
import { canFly } from '../../core/ship/problems.ts';
import { encodeShip, qrSvg, saveShipFile, shipLink } from '../../share/index.ts';
import { button } from '../pieces.ts';
import type { App } from '../types.ts';
import { dialog, h } from '../ui.ts';
import { linkHome } from './link-home.ts';

export async function shareShip(app: App, design: ShipDesign): Promise<void> {
  if (!canFly(design)) { app.toast('This ship can’t fly yet. Finish it before you share it.'); return; }
  const home = linkHome(location.href, app.server), link = shipLink(await encodeShip(design), home.base), qr = home.reach === 'here' ? null : qrSvg(link);
  const input = h('input', { type: 'text', readonly: true, value: link, 'aria-label': 'Link', onfocus: () => input.select() }), done = h('p', { role: 'status', class: 'hot' });
  async function copy() {
    try { await navigator.clipboard.writeText(link); done.textContent = 'Copied.'; }
    // Without https the clipboard is closed to pages; the old way still works in most browsers.
    catch { input.focus(); input.select(); done.textContent = document.execCommand('copy') ? 'Copied.' : 'Press and hold the link to copy it.'; }
  }
  const send = () => { navigator.share({ title: design.name, text: `Fight against my ship ${design.name}`, url: link }).catch(() => {}); };
  const body = h('div', { class: 'share' },
    qr && h('div', { class: 'code', role: 'img', 'aria-label': 'QR code of the link', html: qr }),
    h('p', { class: `note${home.reach === 'all' ? '' : ' warning'}` }, home.words),
    h('div', { class: 'link' }, input, button('Copy link', () => void copy(), 'main'), typeof navigator.share === 'function' && button('Send', send)), done,
    button('Save it as a file instead', () => saveShipFile(design)));
  await dialog({ title: `Share ${design.name}`, body, choices: [{ value: 'close', label: 'Close' }] });
}
