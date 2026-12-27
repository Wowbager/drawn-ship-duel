/** The live preview. It only checks light, sharpness and whether the ship fits, which weak phones can manage. */
export class Camera {
  private stream: MediaStream | null = null;
  private timer = 0;
  private run = 0;
  private best = 0;
  private canvas = document.createElement('canvas');
  private video: HTMLVideoElement;
  private say: (text: string, good: boolean) => void;
  constructor(video: HTMLVideoElement, say: (text: string, good: boolean) => void) { this.video = video; this.say = say; }

  /** Returns false when there is no live camera: plain http, no permission, or no camera. */
  async start(close: boolean): Promise<boolean> {
    this.stop();
    const run = this.run;
    this.say('', false);
    if (!navigator.mediaDevices?.getUserMedia) return false;
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 3840 }, height: { ideal: 2160 } } });
    } catch { return false; }
    if (run !== this.run) { stream.getTracks().forEach((t) => t.stop()); return true; }
    this.stream = stream;
    this.video.srcObject = stream;
    await this.video.play().catch(() => {});
    this.best = 0;
    this.timer = window.setInterval(() => this.look(close), 350);
    return true;
  }

  stop() {
    this.run++;
    clearInterval(this.timer);
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    this.video.srcObject = null;
  }

  async take(): Promise<Blob | null> {
    const v = this.video;
    if (!v.videoWidth) return null;
    // Where the browser allows it, take a real photo: much sharper than a frame of the preview.
    const track = this.stream?.getVideoTracks()[0], Capture = (window as { ImageCapture?: new (t: MediaStreamTrack) => { takePhoto(): Promise<Blob> } }).ImageCapture;
    if (track && Capture) try {
      return await Promise.race([new Capture(track).takePhoto(), new Promise<never>((_, no) => setTimeout(no, 4000))]);
    } catch { /* fall back to the preview */ }
    const c = document.createElement('canvas');
    c.width = v.videoWidth; c.height = v.videoHeight;
    c.getContext('2d')!.drawImage(v, 0, 0);
    return new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.93));
  }

  private look(close: boolean) {
    const v = this.video;
    if (!v.videoWidth) return;
    const k = 360 / Math.max(v.videoWidth, v.videoHeight), w = Math.round(v.videoWidth * k), h = Math.round(v.videoHeight * k);
    this.canvas.width = w; this.canvas.height = h;
    const g = this.canvas.getContext('2d', { willReadFrequently: true })!;
    g.drawImage(v, 0, 0, w, h);
    const r = judge(g.getImageData(0, 0, w, h).data, w, h);
    // Every camera and page differs, so "sharp" means close to the sharpest view so far.
    this.best = Math.max(this.best * 0.97, r.sharp);
    if (r.light < 65) this.say('Too dark: find more light', false);
    else if (r.ink < 0.004 && r.dark < 0.006) this.say(close ? 'Move to the blurry part' : 'Point at your ship', false);
    else if (!close && r.cut) this.say('Move back: the ship is cut off', false);
    else if (r.sharp < this.best * 0.6) this.say('Hold still', false);
    else this.say(close ? 'Good. Keep some clear blocks in view' : 'Good. Take the photo', true);
  }
}

/** Light 0 to 255, share of blue pen and of anything dark, whether pen runs off the picture, and how crisp the edges are. */
export function judge(d: Uint8ClampedArray, w: number, h: number) {
  let light = 0, ink = 0, dark = 0, sharp = 0, r = 0, b = 0;
  for (let i = 0; i < d.length; i += 4) { r += d[i]; b += d[i + 2]; light += d[i + 1]; }
  const n = w * h, tint = r / (b || 1);         // how yellow the lamp is
  const edge = [0, 0, 0, 0];
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = (y * w + x) * 4, lap = 4 * d[i + 1] - d[i - 3] - d[i + 5] - d[i + 1 - w * 4] - d[i + 1 + w * 4];
    sharp += lap * lap;
    if (d[i + 1] < 0.5 * (light / n)) dark++;      // a pen or stylus of any colour
    if (d[i + 2] * tint - d[i] > 0.14 * (light / n) + 8) {
      ink++;
      if (x < 5) edge[0]++; if (x > w - 6) edge[1]++; if (y < 5) edge[2]++; if (y > h - 6) edge[3]++;
    }
  }
  return { light: light / n, ink: ink / n, dark: dark / n, cut: Math.max(...edge) > 7, sharp: sharp / n };
}
