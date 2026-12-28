/** Judges a small preview picture: is it worth taking the photo now? Simple enough for a weak phone, several times a second. */
export type View = { /** 0 to 255. */ light: number; /** Share of the picture that is blue pen. */ ink: number; /** Share that is dark, for pens of any colour. */ dark: number; /** The pen runs off the picture. */ cut: boolean; /** How crisp the edges are. */ sharp: number };

/** Pen lines are thin: this many pixels to either side there is paper again. A desk, a shadow or a yellow lamp is much wider, so it never passes for pen. */
const THIN = 6;
/** Pen this close together, in pixels, belongs to one drawing. */
const NEAR = 5;

export function judge(d: Uint8ClampedArray, w: number, h: number): View {
  let light = 0, dark = 0, sharp = 0;
  for (let i = 0; i < d.length; i += 4) light += d[i + 1];
  light /= w * h;
  const wide = Math.ceil(w / NEAR), pen = new Uint16Array(wide * Math.ceil(h / NEAR)), least = 0.14 * light + 8, blue = (i: number) => d[i + 2] - d[i];
  let ink = 0;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = (y * w + x) * 4, lap = 4 * d[i + 1] - d[i - 3] - d[i + 5] - d[i + 1 - w * 4] - d[i + 1 + w * 4];
    sharp += lap * lap;
    if (d[i + 1] < 0.5 * light) dark++;
    // Bluer than what is on both sides of it, across or up and down.
    const v = blue(i) - least, dx = THIN * 4, dy = dx * w;
    if ((x >= THIN && x < w - THIN && v > blue(i - dx) && v > blue(i + dx)) || (y >= THIN && y < h - THIN && v > blue(i - dy) && v > blue(i + dy))) { ink++; pen[Math.floor(y / NEAR) * wide + Math.floor(x / NEAR)]++; }
  }
  return { light, ink: ink / (w * h), dark: dark / (w * h), cut: runsOff(pen, wide, Math.floor(w / NEAR) - 1, Math.floor(h / NEAR) - 1), sharp: sharp / (w * h) };
}
/** Does the largest drawing go on beyond the picture? Other things on the page or the desk may. `pen` counts pixels in small tiles; `right` and `low` are the last whole ones. */
function runsOff(pen: Uint16Array, wide: number, right: number, low: number): boolean {
  const high = pen.length / wide, seen = new Uint8Array(pen.length);
  let most = 0, cut = false;
  for (let s = 0; s < pen.length; s++) {
    if (!pen[s] || seen[s]) continue;
    const group = [s], edge = [0, 0, 0, 0];
    let size = 0;
    seen[s] = 1;
    for (const t of group) {
      const x = t % wide, y = Math.floor(t / wide);
      size += pen[t];
      if (x === 0) edge[0] += pen[t]; if (x >= right) edge[1] += pen[t]; if (y === 0) edge[2] += pen[t]; if (y >= low) edge[3] += pen[t];
      for (let j = Math.max(0, y - 1); j <= Math.min(high - 1, y + 1); j++) for (let i = Math.max(0, x - 1); i <= Math.min(wide - 1, x + 1); i++) { const n = j * wide + i; if (pen[n] && !seen[n]) { seen[n] = 1; group.push(n); } }
    }
    if (size > most) { most = size; cut = Math.max(...edge) > 3; }
  }
  return cut;
}

/** `best` is the sharpest view so far: every camera and page differs, so "sharp" means close to that. */
export function hint(v: View, best: number, closeup: boolean, zoomed = false): { text: string; good: boolean } {
  if (v.light < 65) return { text: 'Too dark: find more light', good: false };
  if (v.ink < 0.004 && v.dark < 0.006) return { text: closeup ? 'Move to the blurry part' : 'Point at your ship', good: false };
  if (!closeup && v.cut) return { text: `${zoomed ? 'Zoom out' : 'Move back'}: the ship is cut off`, good: false };
  if (v.sharp < best * 0.6) return { text: 'Hold still', good: false };
  return { text: closeup ? 'Good. Keep some clear blocks in view' : 'Good. Take the photo', good: true };
}
