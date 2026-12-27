/** Shows the link and QR code of a ship, and says honestly who can open them. */
import type { ShipDesign } from '../../../core/ship/design.ts';
import { canFly } from '../../../core/ship/problems.ts';
import { shipSvg } from '../../../paper/index.ts';
import { encodeShip, qrSvg, saveShipFile, shipLink } from '../../../share/index.ts';
import type { App, ServerInfo } from '../../types.ts';
import { dialog, h } from '../../ui.ts';
import { linkHome } from './link-home.ts';

export async function shareShip(app: App, design: ShipDesign): Promise<void> {
  if (!canFly(design)) { app.toast('This ship can’t fly yet. Finish it before you share it.'); return; }
  const home = linkHome(location.href, app.server as ServerInfo | null), link = shipLink(await encodeShip(design), home.base), qr = home.reach === 'here' ? null : qrSvg(link);
  const input = h('input', { type: 'text', readonly: true, value: link, 'aria-label': 'Link', onfocus: (e) => (e.target as HTMLInputElement).select() });
  input.style.cssText = 'flex:1 1 160px;min-width:0;min-height:46px;padding:6px 10px;border:var(--pen);border-radius:8px 11px 7px 10px;background:var(--white)';
  const done = h('p', { role: 'status' });
  const copy = h('button', { type: 'button', class: 'button main', onclick: async () => {
    try { await navigator.clipboard.writeText(link); done.textContent = 'Copied.'; }
    // Without https the clipboard is closed to pages; the old way still works in most browsers.
    catch { input.focus(); input.select(); done.textContent = document.execCommand('copy') ? 'Copied.' : 'Press and hold the link to copy it.'; }
  } }, 'Copy link');
  const send = typeof navigator.share === 'function' && h('button', { type: 'button', class: 'button', onclick: () => { navigator.share({ title: design.name, text: `Fight against my ship ${design.name}`, url: link }).catch(() => {}); } }, 'Send');
  const body = h('div', { style: 'display:grid;gap:12px;justify-items:center;text-align:center' },
    h('div', { style: 'color:var(--ink);width:110px;height:110px;display:grid;place-items:center', html: shipSvg(design).replace('<svg ', '<svg style="max-width:100%;height:110px" ') }),
    qr && h('div', { style: 'width:min(230px, 66vw)', html: qr }),
    h('p', { class: `note${home.reach === 'all' ? '' : ' warning'}`, style: 'text-align:left' }, home.words),
    h('div', { style: 'display:flex;flex-wrap:wrap;gap:8px;width:100%;justify-content:center' }, input, copy, send), done,
    h('button', { type: 'button', class: 'button quiet', onclick: () => saveShipFile(design) }, 'Save it as a file instead'));
  await dialog({ title: `Share ${design.name}`, body, choices: [{ value: 'close', label: 'Close' }] });
}
