/** Which address a ship link should point to, and who can open it there. */
import type { ServerInfo } from '../../types.ts';

export type LinkHome = { base: string; reach: 'all' | 'network' | 'here'; words: string };

/** This computer, a home network, or the whole internet. */
export function reachOf(address: string): LinkHome['reach'] {
  let u: URL;
  try { u = new URL(address); } catch { return 'here'; }
  const host = u.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (!/^https?:$/.test(u.protocol) || host === 'localhost' || host.endsWith('.localhost') || /^127\./.test(host) || host === '::1' || host === '0.0.0.0') return 'here';
  const ip = /^\d+(\.\d+){3}$/.test(host);
  if ((ip && /^(10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.)/.test(host)) || /^(fe[89ab]|f[cd])[0-9a-f]*:/.test(host) || /\.(local|lan|home|internal|home\.arpa)$/.test(host) || !/[.:]/.test(host)) return 'network';
  return 'all';
}
export function linkHome(page: string, server: Pick<ServerInfo, 'publicUrl' | 'selfSigned'> | null): LinkHome {
  const here = reachOf(page), other = server ? reachOf(server.publicUrl) : 'here', base = here === 'here' && server && other !== 'here' ? server.publicUrl : page, reach = base === page ? here : other;
  const warn = server?.selfSigned && base.startsWith('https') && reach === 'network' ? ' Their browser will warn them once, because the game uses its own certificate.' : '';
  const words = {
    all: 'Anyone with this link can open the ship.',
    network: 'Only people in the same network, such as your home Wi-Fi, can open this link, and only while the game is running on this computer.',
    here: 'The game runs only on this computer, so this link works only here. To give the ship to someone else, save it as a file. They can open it in their shipyard.',
  }[reach];
  return { base, reach, words: words + warn };
}
