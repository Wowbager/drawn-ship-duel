import { idle, type Controls } from '../sim/world.ts';

/** Keyboard on a computer; a drag-anywhere stick and a fire button on a touch screen. */
export class Input {
  private keys = new Set<string>();
  private stick: { id: number; x: number; y: number; dx: number; dy: number } | null = null;
  private firing = false;

  constructor(field: HTMLElement, knob: HTMLElement, fire: HTMLElement) {
    addEventListener('keydown', (e) => {
      if (/^(Arrow|Space)/.test(e.code) && !(e.target as HTMLElement).closest?.('button')) e.preventDefault();
      this.keys.add(e.code);
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.clear());

    field.addEventListener('pointerdown', (e) => {
      if (this.stick) return;
      field.setPointerCapture(e.pointerId);
      this.stick = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 };
      knob.style.translate = `${e.clientX}px ${e.clientY}px`; knob.hidden = false;
    });
    field.addEventListener('pointermove', (e) => {
      if (this.stick?.id !== e.pointerId) return;
      this.stick.dx = e.clientX - this.stick.x; this.stick.dy = e.clientY - this.stick.y;
      const len = Math.hypot(this.stick.dx, this.stick.dy), k = Math.min(1, 42 / (len || 1));
      (knob.firstElementChild as HTMLElement).style.translate = `${this.stick.dx * k}px ${this.stick.dy * k}px`;
    });
    const drop = (e: PointerEvent) => {
      if (this.stick?.id !== e.pointerId) return;
      this.stick = null; knob.hidden = true; (knob.firstElementChild as HTMLElement).style.translate = '';
    };
    field.addEventListener('pointerup', drop); field.addEventListener('pointercancel', drop);
    fire.addEventListener('pointerdown', (e) => { e.preventDefault(); fire.setPointerCapture(e.pointerId); this.firing = true; });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) fire.addEventListener(t, () => { this.firing = false; });
    for (const el of [field, fire]) el.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  clear() { this.keys.clear(); this.firing = false; }

  read(): Controls {
    const on = (...codes: string[]) => codes.some((c) => this.keys.has(c));
    const c = idle();
    c.turn = Number(on('ArrowRight', 'KeyD')) - Number(on('ArrowLeft', 'KeyA'));
    c.thrust = on('ArrowUp', 'KeyW') ? 1 : 0;
    c.fire = this.firing || on('Space');
    // Side guns look after themselves: they shoot at whatever crosses their barrels.
    c.broadside = true;
    const len = this.stick ? Math.hypot(this.stick.dx, this.stick.dy) : 0;
    if (this.stick && len > 12) {
      c.course = Math.atan2(this.stick.dx, -this.stick.dy);
      // A short drag only turns the ship; a long one also fires the engines.
      c.thrust = len > 38 ? 1 : 0;
    }
    return c;
  }
}
