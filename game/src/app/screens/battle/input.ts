import { idle, type Controls } from '../../../core/battle/types.ts';

/** A drag this long starts to turn the ship, and this long also pushes. In pixels. */
const TURN = 12, PUSH = 38, KNOB = 42;

/** Keyboard on a computer; a stick wherever the finger lands and a Fire button on a touch screen; a gamepad if there is one. */
export class Input {
  private keys = new Set<string>();
  private stick: { id: number; x: number; y: number; dx: number; dy: number } | null = null;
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

    field.addEventListener('pointerdown', (e) => {
      if (this.stick || e.button) return;
      field.setPointerCapture(e.pointerId);
      this.stick = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 };
      const at = field.getBoundingClientRect();
      knob.style.translate = `${e.clientX - at.left}px ${e.clientY - at.top}px`; knob.hidden = false;
    }, o);
    field.addEventListener('pointermove', (e) => {
      const s = this.stick;
      if (s?.id !== e.pointerId) return;
      s.dx = e.clientX - s.x; s.dy = e.clientY - s.y;
      const k = Math.min(1, KNOB / (Math.hypot(s.dx, s.dy) || 1));
      (knob.firstElementChild as HTMLElement).style.translate = `${s.dx * k}px ${s.dy * k}px`;
    }, o);
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) field.addEventListener(t, (e) => { if (this.stick?.id === e.pointerId) this.drop(); }, o);
    fire.addEventListener('pointerdown', (e) => { e.preventDefault(); fire.setPointerCapture(e.pointerId); this.hold(fire, true); }, o);
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) fire.addEventListener(t, () => this.hold(fire, false), o);
    for (const el of [field, fire]) el.addEventListener('contextmenu', (e) => e.preventDefault(), o);
  }
  private hold(fire: HTMLElement, on: boolean) { this.firing = on; fire.toggleAttribute('data-held', on); }
  private drop() { this.stick = null; this.knob.hidden = true; (this.knob.firstElementChild as HTMLElement).style.translate = ''; }

  clear() { this.keys.clear(); this.firing = false; if (this.stick) this.drop(); }
  destroy() { this.stop.abort(); }

  read(): Controls {
    const on = (...codes: string[]) => codes.some((c) => this.keys.has(c)), c = idle();
    c.turn = Number(on('ArrowRight', 'KeyD')) - Number(on('ArrowLeft', 'KeyA'));
    c.thrust = on('ArrowUp', 'KeyW') ? 1 : 0;
    c.fire = this.firing || on('Space');
    // Side weapons look after themselves: they fire at whatever crosses in front of them.
    c.broadside = true;
    const steer = (dx: number, dy: number, push: boolean) => { c.course = Math.atan2(dx, -dy); c.thrust = push ? 1 : 0; };
    if (this.stick) { const { dx, dy } = this.stick, len = Math.hypot(dx, dy); if (len > TURN) steer(dx, dy, len > PUSH); }
    const pad = navigator.getGamepads?.().find((p) => p?.connected);
    if (pad) {
      const [x = 0, y = 0] = pad.axes, len = Math.hypot(x, y);
      if (len > 0.3) steer(x, y, len > 0.8);
      if (pad.buttons[0]?.pressed || pad.buttons[7]?.pressed) c.fire = true;
    }
    return c;
  }
}
