/**
 * The live camera. Without one (plain http, no permission, no camera) the phone's own camera app takes the photo instead.
 * The photo is always a picture of the preview, never the browser's own takePhoto: that one may switch to another lens and focus anew,
 * so a page that was sharp on the screen came out blurry.
 */
import { hint, judge } from './judge.ts';

type ZoomRange = { min: number; max: number };
/** Missing from TypeScript's own list. */
type Lens = MediaTrackCapabilities & MediaTrackSettings & { zoom?: number & Partial<ZoomRange> };
/** Fewer pixels than this along the long side are of no use to the scanner. */
const LEAST = 1000;
/** How often the preview is looked at for the best moment. */
const TRIES = 6;

/** What is cut out of a picture when it is magnified around its middle. */
export function middle(w: number, h: number, zoom: number) { const cw = Math.round(w / zoom), ch = Math.round(h / zoom); return { x: Math.round((w - cw) / 2), y: Math.round((h - ch) / 2), w: cw, h: ch }; }
/** How far a picture can be magnified without the camera's help. */
export const cutMost = (w: number, h: number) => Math.max(1.5, Math.min(4, Math.max(w, h) / LEAST));
/** The camera's own zoom, counted from how it starts. Null when it has none worth using. */
export function lensZoom(range: Partial<ZoomRange> | undefined, now: number | undefined): { base: number; most: number } | null {
  const base = now || range?.min || 1, most = Math.min(8, (range?.max ?? 0) / base);
  return most >= 1.5 ? { base, most } : null;
}

export class Camera {
  /** 1 is everything the camera sees. */
  zoom = 1;
  most = 1;
  private stream: MediaStream | null = null;
  private timer = 0;
  private run = 0;
  private best = 0;
  /** Set when the lens can zoom by itself, which keeps every detail. Otherwise the middle of the picture is cut out. */
  private lens: { base: number; most: number } | null = null;
  private moving = false;
  private small = document.createElement('canvas');
  private video: HTMLVideoElement;
  private say: (text: string, good: boolean) => void;
  constructor(video: HTMLVideoElement, say: (text: string, good: boolean) => void) {
    this.video = video; this.say = say;
    // Also when the phone is turned.
    video.addEventListener('resize', () => { video.style.setProperty('--shape', String(video.videoWidth / video.videoHeight || 1)); this.measure(); });
  }

  /** False when there is no live camera. */
  async start(closeup: boolean): Promise<boolean> {
    this.stop();
    const run = this.run, media = navigator.mediaDevices, video = { facingMode: { ideal: 'environment' }, width: { ideal: 3840 }, height: { ideal: 2160 } };
    if (!media?.getUserMedia) return false;
    // Some browsers only let a page zoom when it asked for that. On a computer that would be one more question, for a camera that can't.
    const asks = 'zoom' in media.getSupportedConstraints() && matchMedia('(pointer: coarse)').matches ? [{ ...video, zoom: true }, video] : [video];
    let stream: MediaStream | null = null;
    for (const ask of asks) try { stream = await media.getUserMedia({ audio: false, video: ask }); break; } catch { /* the plainer one next */ }
    if (!stream) return false;
    if (run !== this.run) { stream.getTracks().forEach((t) => t.stop()); return true; }
    this.stream = stream; this.best = 0;
    const track = stream.getVideoTracks()[0];
    this.lens = lensZoom((track.getCapabilities?.() as Lens | undefined)?.zoom, (track.getSettings() as Lens).zoom);
    this.video.srcObject = stream;
    await this.video.play().catch(() => {});
    if (run !== this.run) return true;
    this.measure();
    this.timer = window.setInterval(() => this.look(closeup), 350);
    return true;
  }
  stop() {
    this.run++;
    clearInterval(this.timer);
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null; this.video.srcObject = null;
  }

  setZoom(to: number) {
    this.zoom = Math.max(1, Math.min(this.most, to));
    // Another view may never be as sharp as the one before.
    this.best = 0;
    // Only what will be on the photo stays visible.
    const cut = this.cut, hidden = (1 - 1 / cut) * 50;
    this.video.style.transform = cut > 1 ? `scale(${cut})` : ''; this.video.style.clipPath = cut > 1 ? `inset(${hidden}%)` : '';
    if (this.lens) void this.turnLens();
  }

  /** The sharpest of a few pictures in a row, because a hand is never quite still. */
  async take(): Promise<Blob | null> {
    const v = this.video;
    if (!v.videoWidth || !this.stream) return null;
    let best = document.createElement('canvas'), spare = document.createElement('canvas'), top = -1;
    for (let i = 0; i < TRIES; i++) {
      if (i) await this.next();
      if (!v.videoWidth || !this.stream) break;
      const { x, y, w, h } = middle(v.videoWidth, v.videoHeight, this.cut);
      spare.width = w; spare.height = h;
      spare.getContext('2d')!.drawImage(v, x, y, w, h, 0, 0, w, h);
      const sharp = this.crisp(spare);
      if (sharp > top) { top = sharp; [best, spare] = [spare, best]; }
    }
    return top < 0 ? null : new Promise((ok) => best.toBlob(ok, 'image/jpeg', 0.93));
  }

  private get cut() { return this.lens ? 1 : this.zoom; }
  private measure() {
    const v = this.video;
    if (!v.videoWidth) return;
    this.most = this.lens?.most ?? cutMost(v.videoWidth, v.videoHeight);
    this.setZoom(this.zoom);
  }
  /** One wish at a time. A finger on the slider has more of them than the lens can follow, so only the last one counts. */
  private async turnLens() {
    if (this.moving) return;
    this.moving = true;
    for (let at = 0; at !== this.zoom && this.lens && this.stream;) {
      at = this.zoom;
      try { await this.stream.getVideoTracks()[0].applyConstraints({ advanced: [{ zoom: at * this.lens.base } as MediaTrackConstraintSet] }); } catch {
        // It said it could, but it can't.
        this.lens = null; this.moving = false; this.measure();
        return;
      }
    }
    this.moving = false;
  }
  private next() {
    const v = this.video;
    return new Promise<void>((done) => { setTimeout(done, 200); if (v.requestVideoFrameCallback) v.requestVideoFrameCallback(() => done()); else setTimeout(done, 70); });
  }
  /** How sharp the middle is, at full size: made smaller, a blurry picture looks sharp too. */
  private crisp(c: HTMLCanvasElement) {
    const w = Math.min(900, c.width), h = Math.min(900, c.height), g = this.small.getContext('2d', { willReadFrequently: true })!;
    this.small.width = w; this.small.height = h;
    g.drawImage(c, (c.width - w) / 2, (c.height - h) / 2, w, h, 0, 0, w, h);
    return judge(g.getImageData(0, 0, w, h).data, w, h).sharp;
  }

  private look(closeup: boolean) {
    const v = this.video;
    if (!v.videoWidth) return;
    const from = middle(v.videoWidth, v.videoHeight, this.cut), k = 360 / Math.max(from.w, from.h), w = Math.round(from.w * k), h = Math.round(from.h * k), g = this.small.getContext('2d', { willReadFrequently: true })!;
    if (this.small.width !== w || this.small.height !== h) { this.small.width = w; this.small.height = h; }
    g.drawImage(v, from.x, from.y, from.w, from.h, 0, 0, w, h);
    const seen = judge(g.getImageData(0, 0, w, h).data, w, h);
    this.best = Math.max(this.best * 0.97, seen.sharp);
    const { text, good } = hint(seen, this.best, closeup, this.zoom > 1.05);
    this.say(text, good);
  }
}
