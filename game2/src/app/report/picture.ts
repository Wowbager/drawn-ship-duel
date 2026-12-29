/**
 * A picture of the page as it is, made without asking the browser to share the screen: the page is copied into an SVG, which the browser then paints.
 * What could say who somebody is stays out: names of ships, anything marked `data-private`, and photos, which have a switch of their own.
 */
import type { Hide } from './hide.ts';

/** Base64 characters the server takes for one picture. */
const MOST = 1_300_000, LONGEST = 1400;
const SVG = 'http://www.w3.org/2000/svg', XHTML = 'http://www.w3.org/1999/xhtml';

export const toBase64 = (b: Blob) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] ?? ''); r.onerror = () => no(r.error); r.readAsDataURL(b); });

/** As a JPEG that is small enough to send. */
async function jpeg(from: CanvasImageSource, w: number, h: number): Promise<Blob> {
  for (let k = 1; k > 0.2; k *= 0.7) {
    const c = document.createElement('canvas'), g = c.getContext('2d')!;
    c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
    g.fillStyle = '#08090a'; g.fillRect(0, 0, c.width, c.height);
    g.drawImage(from, 0, 0, c.width, c.height);
    const b = await new Promise<Blob | null>((done) => c.toBlob(done, 'image/jpeg', 0.8));
    if (b && b.size * 1.34 < MOST) return b;
  }
  throw new Error('The picture could not be made small enough.');
}
/** A photo painted anew: nothing the camera wrote into the file is left. */
export async function photoOnly(photo: Blob): Promise<Blob> {
  const img = await createImageBitmap(photo, { imageOrientation: 'from-image' }), k = Math.min(1, 1600 / Math.max(img.width, img.height));
  try { return await jpeg(img, img.width * k, img.height * k); } finally { img.close(); }
}

const loaded = new Map<string, Promise<string>>();
/** A file of the game's own styles as text, because a picture may load nothing. */
const inside = (url: string) => {
  let one = loaded.get(url);
  if (!one) { one = fetch(url).then(async (r) => { const b = await r.blob(); return `data:${b.type};base64,${await toBase64(b)}`; }); one.catch(() => loaded.delete(url)); loaded.set(url, one); }
  return one;
};
/** The rules that hold right now. Questions about the device are answered here, since a picture would answer them differently. */
function rulesOf(list: CSSRuleList, base: string): string {
  const absolute = (css: string) => css.replace(/url\("?([^")]+)"?\)/g, (all, u: string) => (/^(data:|#)/.test(u) ? all : `url("${new URL(u, base).href}")`));
  return [...list].map((r): string => {
    if (r instanceof CSSImportRule) return r.styleSheet ? rulesOf(r.styleSheet.cssRules, r.styleSheet.href ?? base) : '';
    if (r instanceof CSSMediaRule) return matchMedia(r.conditionText).matches ? rulesOf(r.cssRules, base) : '';
    if (r instanceof CSSKeyframesRule) return '';
    if (r instanceof CSSStyleRule) return `${r.selectorText}{${absolute(r.style.cssText)}${rulesOf(r.cssRules, base)}}`;
    // Declarations between nested rules.
    if ('style' in r && !(r instanceof CSSFontFaceRule)) return absolute((r as unknown as { style: CSSStyleDeclaration }).style.cssText);
    return absolute(r.cssText);
  }).join('\n');
}
async function styles(): Promise<string> {
  const css = [...document.styleSheets].map((s) => { try { return rulesOf(s.cssRules, s.href ?? document.baseURI); } catch { return ''; } }).join('\n');
  const urls = [...new Set([...css.matchAll(/url\("((?!data:|#)[^"]+)"\)/g)].map((m) => m[1]))], data = new Map(await Promise.all(urls.map(async (u) => [u, await inside(u).catch(() => 'data:,')] as const)));
  return css.replace(/url\("((?!data:|#)[^"]+)"\)/g, (_all, u: string) => `url("${data.get(u)}")`);
}

/** Copies the page at once, and gives back how to make the picture of it, which takes a moment and is only done when it is wanted. */
export function takePicture(hide: Hide, repaint?: () => void): () => Promise<Blob> {
  // The picture of a fight only stays in its canvas until the browser has shown it.
  repaint?.();
  const w = innerWidth, h = innerHeight, body = document.body.cloneNode(true) as HTMLElement, real = document.body.querySelectorAll<HTMLElement>('*'), copy = body.querySelectorAll<HTMLElement>('*'), drawn: { to: HTMLElement; canvas: HTMLCanvasElement; fit: string }[] = [], away: Element[] = [];
  real.forEach((el, i) => {
    const to = copy[i];
    if (el.matches('script, noscript, video, dialog.paused')) { away.push(to); return; }
    if (el.matches('[data-private]')) { to.style.visibility = 'hidden'; for (const x of to.querySelectorAll('*')) (x as HTMLElement).style.visibility = 'hidden'; }
    if (el instanceof HTMLCanvasElement) {
      const box = el.getBoundingClientRect();
      if (!box.width || !el.width || !el.height || el.closest('[data-private]')) return;
      const k = Math.min(1, (box.width * 1.5) / el.width, (box.height * 1.5) / el.height), c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(el.width * k)); c.height = Math.max(1, Math.round(el.height * k));
      c.getContext('2d')!.drawImage(el, 0, 0, c.width, c.height);
      drawn.push({ to, canvas: c, fit: getComputedStyle(el).objectFit === 'contain' ? 'contain' : '100% 100%' });
    } else if (el instanceof HTMLImageElement) {
      // Only players' photos come as blobs.
      if (/^blob:/.test(el.src)) { to.removeAttribute('src'); to.style.width = `${el.offsetWidth}px`; to.style.height = `${el.offsetHeight}px`; to.style.background = '#26343a'; to.setAttribute('alt', ''); }
    } else if (el instanceof HTMLInputElement) to.setAttribute('value', el.type === 'range' ? el.value : hide(el.value));
    else if (el instanceof HTMLSelectElement) [...(to as HTMLSelectElement).options].forEach((o, n) => o.toggleAttribute('selected', n === el.selectedIndex));
    else if (el instanceof HTMLDialogElement && el.open) to.style.cssText += ';position:fixed;inset:0;margin:auto;height:fit-content;z-index:30';
    for (const image of el.localName === 'image' ? [to] : []) if (/^blob:/.test(image.getAttribute('href') ?? '')) image.removeAttribute('href');
    const first = to.firstElementChild as HTMLElement | null;
    if (first && (el.scrollTop || el.scrollLeft)) { first.style.marginTop = `${-el.scrollTop}px`; first.style.marginLeft = `${-el.scrollLeft}px`; }
  });
  for (const el of away) el.remove();
  const words = document.createTreeWalker(body, NodeFilter.SHOW_TEXT);
  while (words.nextNode()) words.currentNode.nodeValue = hide(words.currentNode.nodeValue ?? '');
  const page = document.createElement('html');
  for (const a of document.documentElement.attributes) page.setAttribute(a.name, a.value);
  // Things that fade in would still be out of sight.
  page.setAttribute('data-calm', '');
  page.style.cssText += `;display:block;position:relative;width:${w}px;height:${h}px;overflow:hidden;background:none`;
  body.style.marginTop = `${-scrollY}px`;

  return async () => {
    for (const d of drawn) d.to.style.background = `url("${d.canvas.toDataURL('image/webp', 0.85)}") center / ${d.fit} no-repeat`;
    const svg = document.createElementNS(SVG, 'svg'), hold = document.createElementNS(SVG, 'foreignObject'), style = document.createElementNS(XHTML, 'style');
    svg.setAttribute('width', String(w)); svg.setAttribute('height', String(h)); svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
    hold.setAttribute('width', '100%'); hold.setAttribute('height', '100%');
    style.textContent = await styles();
    page.replaceChildren(style, body); hold.append(page); svg.append(hold);
    const img = new Image();
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(svg))}`;
    await img.decode();
    const k = Math.min(2, devicePixelRatio || 1, LONGEST / Math.max(w, h));
    return jpeg(img, w * k, h * k);
  };
}
