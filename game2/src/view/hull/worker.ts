/** The background half of painters.ts: paints hulls while the page goes on. */
import { doJob, type HullJob, type HullPicture } from './job.ts';

/** `null` says that it has started. */
export type Answer = null | { picture: HullPicture } | { error: string };
const page = self as unknown as { postMessage(a: Answer, give?: Transferable[]): void; onmessage: ((e: MessageEvent<HullJob>) => void) | null };

page.onmessage = ({ data }) => {
  try {
    const picture = doJob(data), give: Transferable[] = [picture.data.buffer];
    if (picture.paper) give.push(picture.paper.hull.edge.buffer as ArrayBuffer);
    page.postMessage({ picture }, give);
  } catch (e) { page.postMessage({ error: String(e) }); }
};
page.postMessage(null);
