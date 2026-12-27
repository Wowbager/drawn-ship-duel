/** Judges a small preview picture: is it worth taking the photo now? Simple enough for a weak phone, several times a second. */
export type View = { /** 0 to 255. */ light: number; /** Share of the picture that is blue pen. */ ink: number; /** Share that is dark, for pens of any colour. */ dark: number; /** The pen runs off the picture. */ cut: boolean; /** How crisp the edges are. */ sharp: number };

export function judge(d: Uint8ClampedArray, w: number, h: number): View {
  let light = 0, ink = 0, dark = 0, sharp = 0, r = 0, b = 0;
  for (let i = 0; i < d.length; i += 4) { r += d[i]; b += d[i + 2]; light += d[i + 1]; }
  const n = w * h, tint = r / (b || 1), edge = [0, 0, 0, 0]; // tint: how yellow the lamp is
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = (y * w + x) * 4, lap = 4 * d[i + 1] - d[i - 3] - d[i + 5] - d[i + 1 - w * 4] - d[i + 1 + w * 4];
    sharp += lap * lap;
    if (d[i + 1] < 0.5 * (light / n)) dark++;
    if (d[i + 2] * tint - d[i] > 0.14 * (light / n) + 8) {
      ink++;
      if (x < 5) edge[0]++; if (x > w - 6) edge[1]++; if (y < 5) edge[2]++; if (y > h - 6) edge[3]++;
    }
  }
  return { light: light / n, ink: ink / n, dark: dark / n, cut: Math.max(...edge) > 7, sharp: sharp / n };
}

/** `best` is the sharpest view so far: every camera and page differs, so "sharp" means close to that. */
export function hint(v: View, best: number, closeup: boolean, zoomed = false): { text: string; good: boolean } {
  if (v.light < 65) return { text: 'Too dark: find more light', good: false };
  if (v.ink < 0.004 && v.dark < 0.006) return { text: closeup ? 'Move to the blurry part' : 'Point at your ship', good: false };
  if (!closeup && v.cut) return { text: `${zoomed ? 'Zoom out' : 'Move back'}: the ship is cut off`, good: false };
  if (v.sharp < best * 0.6) return { text: 'Hold still', good: false };
  return { text: closeup ? 'Good. Keep some clear blocks in view' : 'Good. Take the photo', good: true };
}
