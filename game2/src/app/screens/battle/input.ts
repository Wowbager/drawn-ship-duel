import { idle, type Controls } from '../../../core/battle/types.ts';
import { Stick } from './stick.ts';

/** Keyboard on a computer; a stick wherever the finger lands and a Fire button on a touch screen; a gamepad if there is one. */
export class Input {
  private keys = new Set<string>();
  private stick: Stick | null = null; private finger = -1;
  private firing = false;
  private knob: HTMLElement;
  private stop = new AbortController();

  constructor(field: HTMLElement, knob: HTMLElement, fire: HTMLElement) {
    this.knob = knob;
    const o = { signal: this.stop.signal };
    addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (/^(Arrow|Space)/.test(e.code) && !document.querySelector('dialog[open]')) e.preventDefault();
      this.keys.add(e.code);
    }, o);
    addEventListener('keyup', (e) => this.keys.delete(e.code), o);
    addEventListener('blur', () => this.clear(), o);

    const place = (s: Stick) => {
      const at = field.getBoundingClientRect();
      knob.style.translate = `${s.x - at.left}px ${s.y - at.top}px`;
      (knob.firstElementChild as HTMLElement).style.translate = `${s.dx}px ${s.dy}px`;
    };
    field.addEventListener('pointerdown', (e) => {
      if (this.stick || e.button) return;
      field.setPointerCapture(e.pointerId);
      this.stick = new Stick(e.clientX, e.clientY); this.finger = e.pointerId;
      place(this.stick); knob.hidden = false;
    }, o);
    field.addEventListener('pointermove', (e) => {
      if (!this.stick || this.finger !== e.pointerId) return;
      this.stick.move(e.clientX, e.clientY); place(this.stick);
    }, o);
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) field.addEventListener(t, (e) => { if (this.stick && this.finger === e.pointerId) this.drop(); }, o);
    fire.addEventListener('pointerdown', (e) => { e.preventDefault(); fire.setPointerCapture(e.pointerId); this.hold(fire, true); }, o);
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) fire.addEventListener(t, () => this.hold(fire, false), o);
    // While one finger is down, browsers make no click of what another one taps. Pause, and the boxes it opens, have to work with a thumb on the stick.
    let tapped: { id: number; button: Element } | null = null;
    const button = (e: PointerEvent) => (e.target as Element).closest?.('button:not(.fire)') ?? null;
    document.addEventListener('pointerdown', (e) => { const b = e.isPrimary ? null : button(e); if (b) tapped = { id: e.pointerId, button: b }; }, o);
    document.addEventListener('pointerup', (e) => {
      if (tapped?.id !== e.pointerId) return;
      const b = tapped.button as HTMLButtonElement, at = document.elementFromPoint(e.clientX, e.clientY);
      tapped = null;
      if (b.contains(at)) b.click();
    }, o);
    document.addEventListener('pointercancel', (e) => { if (tapped?.id === e.pointerId) tapped = null; }, o);
    for (const el of [field, fire]) el.addEventListener('contextmenu', (e) => e.preventDefault(), o);
  }
  private hold(fire: HTMLElement, on: boolean) { this.firing = on; fire.toggleAttribute('data-held', on); }
  private drop() { this.stick = null; this.knob.hidden = true; this.knob.removeAttribute('data-push'); (this.knob.firstElementChild as HTMLElement).style.translate = ''; }

  clear() { this.keys.clear(); this.firing = false; if (this.stick) this.drop(); }
  destroy() { this.stop.abort(); }

  /** `heading` is where the ship looks now. */
  read(heading: number): Controls {
    const on = (...codes: string[]) => codes.some((c) => this.keys.has(c)), c = idle();
    c.turn = Number(on('ArrowRight', 'KeyD')) - Number(on('ArrowLeft', 'KeyA'));
    c.thrust = on('ArrowUp', 'KeyW') ? 1 : 0;
    c.fire = this.firing || on('Space');
    // Side weapons look after themselves: they fire at whatever crosses in front of them.
    c.broadside = true;
    if (this.stick) { Object.assign(c, this.stick.steer(heading)); this.knob.toggleAttribute('data-push', this.stick.pushing); }
    const pad = navigator.getGamepads?.().find((p) => p?.connected);
    if (pad) {
      const [x = 0, y = 0] = pad.axes, len = Math.hypot(x, y);
      if (len > 0.3) { c.course = Math.atan2(x, -y); c.thrust = len > 0.8 ? 1 : 0; }
      if (pad.buttons[0]?.pressed || pad.buttons[7]?.pressed) c.fire = true;
    }
    return c;
  }
}
