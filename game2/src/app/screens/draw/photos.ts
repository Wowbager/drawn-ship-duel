/** Small jobs with pictures: making them smaller, cutting them out, packing them for the way to the computer. */
import type { Picture } from './work.ts';

const toJpeg = (c: HTMLCanvasElement, quality: number) => new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('This browser could not save the picture.'))), 'image/jpeg', quality));

/** Phones take huge photos. The scanner needs about 2400 pixels, and a smaller file arrives sooner. */
export async function shrink(file: Blob): Promise<Blob> {
  try {
    const img = await createImageBitmap(file, { imageOrientation: 'from-image' }), k = Math.min(1, 2400 / Math.max(img.width, img.height));
    if (k === 1 && file.size < 4e6 && file.type === 'image/jpeg') { img.close(); return file; }
    const c = document.createElement('canvas'), g = c.getContext('2d')!;
    c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    // Drawing apps often copy with a see-through background, which a JPEG would turn black.
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
    g.drawImage(img, 0, 0, c.width, c.height);
    img.close();
    return await toJpeg(c, 0.92);
  } catch { return file; }
}

/** The part of the page with the ship, at most 1600 pixels. `cut` is in squares of the page. */
export async function cutOut(page: Blob, columns: number, cut: Picture): Promise<Blob> {
  const img = await createImageBitmap(page), px = img.width / columns, k = Math.min(1, 1600 / (Math.max(cut.w, cut.h) * px)), c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(cut.w * px * k)); c.height = Math.max(1, Math.round(cut.h * px * k));
  c.getContext('2d')!.drawImage(img, cut.x * px, cut.y * px, cut.w * px, cut.h * px, 0, 0, c.width, c.height);
  img.close();
  return toJpeg(c, 0.85);
}

export const toText = (b: Blob) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] ?? ''); r.onerror = () => no(r.error); r.readAsDataURL(b); });
export const fromText = (jpeg: string) => new Blob([Uint8Array.from(atob(jpeg), (c) => c.charCodeAt(0))], { type: 'image/jpeg' });
