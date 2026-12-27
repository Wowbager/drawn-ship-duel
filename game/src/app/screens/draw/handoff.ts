/** A ship's way from the phone to the computer that shows the code. */
import { ApiError, collect, deliver, isGone, newHandoff, pause, sleep, type Handoff } from './api.ts';
import type { Finished, Flow } from './flow.ts';
import { toText } from './photos.ts';
import type { Parcel } from './work.ts';

/** The computer's side. Goes on for as long as the drawing screen is open, so a second ship from the same phone arrives too. */
export class Waiting {
  code: Handoff | null = null;
  /** Why there is no code yet. */
  trouble = '';
  private listeners = new Set<() => void>();
  private flow: Flow;
  constructor(flow: Flow) { this.flow = flow; void this.run().catch(() => {}); }

  private tell() { for (const f of this.listeners) f(); }
  /** Called at once and whenever the code changes. Returns how to stop. */
  onCode(f: () => void) { this.listeners.add(f); f(); return () => { this.listeners.delete(f); }; }

  /** Tries until there is a code, less and less often. */
  private async make(): Promise<Handoff> {
    const { flow } = this;
    for (let tries = 0; ; tries++) {
      try { return await newHandoff({ stop: flow.gone, patience: Infinity, lost: (is) => flow.lost(is) }); } catch (e) {
        if (flow.gone.aborted) throw e;
        this.code = null; this.trouble = 'The server is busy, so there is no code yet. Trying again soon.';
        this.tell();
        await sleep(Math.max(pause(tries), (e instanceof ApiError ? e.after : 0) * 1000), flow.gone);
      }
    }
  }

  /** Asks again and again whether a phone has delivered. A code that ran out is replaced by a fresh one. */
  private async run() {
    const { flow } = this, stop = flow.gone;
    for (;;) {
      this.code = await this.make();
      this.trouble = '';
      this.tell();
      let seen = 0, away = false;
      for (;;) {
        await sleep(away ? 4000 : 1500, stop);
        try {
          const got = await collect(this.code.id, seen, { stop, patience: 0 });
          if (away) flow.lost(away = false);
          if (got) { seen = got.seen; flow.parcel(got.parcel); }
        } catch (e) {
          if (stop.aborted) return;
          if (isGone(e)) break;
          if (e instanceof ApiError && e.status === 0 && !away) flow.lost(away = true);
        }
      }
    }
  }
}

export type Delivery = 'sending' | 'waiting' | 'done' | 'expired' | 'refused';
/** The phone's side. The ship is safe on the phone already, so this just keeps trying until it is through or the code has run out. */
export async function sendShip(flow: Flow, to: string, f: Finished, say: (d: Delivery) => void, tries = 0): Promise<void> {
  say('sending');
  const parcel: Parcel = { ship: f.design, ...(f.picture && f.at && { picture: { jpeg: await toText(f.picture), at: f.at } }) };
  flow.app.store.remember('draw:sending', { to, ship: f.id });
  try {
    await deliver(to, parcel, { stop: flow.gone, patience: Infinity, lost: (is) => say(is ? 'waiting' : 'sending') });
    say('done');
  } catch (e) {
    if (flow.gone.aborted) return;                     // tried again when the player comes back
    const refused = e instanceof ApiError && (e.status === 400 || e.status === 413);
    say(isGone(e) ? 'expired' : refused ? 'refused' : 'waiting');
    if (!isGone(e) && !refused) { await sleep(pause(tries), flow.gone); return sendShip(flow, to, f, say, tries + 1); }
  }
  flow.app.store.remember('draw:sending', undefined);
}
/** Sends what an earlier visit could not. */
export function sendLeftover(flow: Flow) {
  const left = flow.app.store.recall<{ to: string; ship: string } | null>('draw:sending'), s = left && flow.app.store.ship(left.ship);
  if (left && s) void sendShip(flow, left.to, { id: s.id, design: s.design, picture: s.picture, at: s.pictureAt }, (d) => { if (d === 'done') flow.app.toast(`${s.design.name} is on your computer now.`); }).catch(() => {});
}
