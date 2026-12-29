/** Asks whether our own server is behind the page. Without it the game works, only scanning doesn't. */
import type { ServerInfo } from './types.ts';

const tidy = (url: unknown) => (typeof url === 'string' && /^https?:/.test(url) ? url.replace(/\/+$/, '') : undefined);

export async function findServer(): Promise<ServerInfo | null> {
  if (!location.protocol.startsWith('http')) return null;
  try {
    const r = await fetch('api/info', { signal: AbortSignal.timeout(2500), headers: { accept: 'application/json' } });
    if (!r.ok || !r.headers.get('content-type')?.includes('json')) return null;
    const v = await r.json() as ServerInfo;
    return v.scanner === true && typeof v.publicUrl === 'string' ? { scanner: true, publicUrl: v.publicUrl.replace(/\/+$/, ''), selfSigned: v.selfSigned === true, keeps: v.keeps === true, bugDays: Number(v.bugDays) || 0, addresses: { local: tidy(v.addresses?.local), tailscale: tidy(v.addresses?.tailscale) } } : null;
  } catch { return null; }
}
