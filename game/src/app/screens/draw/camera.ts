/** The live camera. Without one (plain http, no permission, no camera) the phone's own camera app takes the photo instead. */
import { hint, judge } from './judge.ts';

export class Camera {
  private stream: MediaStream | null = null;
  private timer = 0;
  private run = 0;
  private best = 0;
  private canvas = document.createElement('canvas');
  private video: HTMLVideoElement;
  private say: (text: string, good: boolean) => void;
  constructor(video: HTMLVideoElement, say: (text: string, good: boolean) => void) { this.video = video; this.say = say; }

  /** False when there is no live camera. */
  async start(closeup: boolean): Promise<boolean> {
    this.stop();
    const run = this.run;
    if (!navigator.mediaDevices?.getUserMedia) return false;
    let stream: MediaStream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 3840 }, height: { ideal: 2160 } } }); } catch { return false; }
    if (run !== this.run) { stream.getTracks().forEach((t) => t.stop()); return true; }
    this.stream = stream; this.best = 0;
    this.video.srcObject = stream;
    await this.video.play().catch(() => {});
    if (run === this.run) this.timer = window.setInterval(() => this.look(closeup), 350);
    return true;
  }
  stop() {
    this.run++;
    clearInterval(this.timer);
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null; this.video.srcObject = null;
  }

  async take(): Promise<Blob | null> {
    const v = this.video;
    if (!v.videoWidth) return null;
    // Where the browser allows it, take a real photo: much sharper than a frame of the preview.
    const track = this.stream?.getVideoTracks()[0], Capture = (window as { ImageCapture?: new (t: MediaStreamTrack) => { takePhoto(): Promise<Blob> } }).ImageCapture;
    if (track && Capture) try { return await Promise.race([new Capture(track).takePhoto(), new Promise<never>((_, no) => setTimeout(no, 4000))]); } catch { /* fall back to the preview */ }
    const c = document.createElement('canvas');
    c.width = v.videoWidth; c.height = v.videoHeight;
    c.getContext('2d')!.drawImage(v, 0, 0);
    return new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.93));
  }

  private look(closeup: boolean) {
    const v = this.video;
    if (!v.videoWidth) return;
    const k = 360 / Math.max(v.videoWidth, v.videoHeight), w = Math.round(v.videoWidth * k), h = Math.round(v.videoHeight * k), g = this.canvas.getContext('2d', { willReadFrequently: true })!;
    if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; }
    g.drawImage(v, 0, 0, w, h);
    const seen = judge(g.getImageData(0, 0, w, h).data, w, h);
    this.best = Math.max(this.best * 0.97, seen.sharp);
    const { text, good } = hint(seen, this.best, closeup);
    this.say(text, good);
  }
}
