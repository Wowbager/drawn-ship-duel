/** Ships as files on the player's computer. */
import { DesignError, parseDesign, type ShipDesign } from '../core/ship/design.ts';

const MOST = 500_000;
/** Also reads files from the first demo. */
export async function readShipFile(file: Blob): Promise<ShipDesign> {
  if (file.size > MOST) throw new DesignError('This file is too large to be a ship.');
  let data: unknown;
  try { data = JSON.parse(await file.text()); } catch { throw new DesignError('This file is not a ship.'); }
  return parseDesign(data);
}

export const shipFileText = (d: ShipDesign) => JSON.stringify(parseDesign(d), null, 1);
export function saveShipFile(d: ShipDesign): void {
  const url = URL.createObjectURL(new Blob([shipFileText(d)], { type: 'application/json' })), a = document.createElement('a');
  a.href = url; a.download = `${d.name.replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'ship'}.json`;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
