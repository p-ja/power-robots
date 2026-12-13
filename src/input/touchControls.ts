import { roleForPoint, TOUCH, type TouchState } from './touch';

/**
 * On-screen touch controls: a stick wherever the left thumb lands, drag on the right half to look,
 * buttons for jump, punch, grab/throw, the top view and music. Hidden until the first touch, so mouse and keyboard play as before.
 */
export class TouchControls {
  private readonly ring = el('touch-stick-ring');
  private readonly knob = el('touch-stick-knob');

  constructor(
    canvas: HTMLCanvasElement,
    private readonly touch: TouchState,
    onToggleView: () => void,
    onToggleMusic: () => void,
  ) {
    const jump = el('touch-jump', '⤒');
    const grab = el('touch-grab', '✋');
    const attack = el('touch-attack', '✊');
    const view = el('touch-view', 'V');
    const music = el('touch-music', '♪');
    const layer = el('touch-layer');
    layer.append(this.ring, this.knob, jump, grab, attack, view, music);
    document.body.append(layer);
    this.ring.style.width = this.ring.style.height = `${TOUCH.stickRadius * 2}px`;

    const isTouch = (e: PointerEvent) => e.pointerType === 'touch';
    const enterTouchMode = () => document.body.classList.add('touch-mode');

    canvas.addEventListener('pointerdown', (e) => {
      if (!isTouch(e)) return;
      enterTouchMode();
      this.touch.down(e.pointerId, e.clientX, e.clientY, roleForPoint(e.clientX, window.innerWidth));
    });
    jump.addEventListener('pointerdown', (e) => {
      enterTouchMode();
      this.touch.down(e.pointerId, e.clientX, e.clientY, 'jump');
    });
    grab.addEventListener('pointerdown', (e) => {
      enterTouchMode();
      this.touch.down(e.pointerId, e.clientX, e.clientY, 'grab');
    });
    attack.addEventListener('pointerdown', (e) => {
      enterTouchMode();
      this.touch.down(e.pointerId, e.clientX, e.clientY, 'attack');
    });
    view.addEventListener('pointerdown', () => onToggleView());
    music.addEventListener('pointerdown', () => onToggleMusic());

    // Moves and lifts are tracked on the window: a finger may slide off the element it started on.
    window.addEventListener('pointermove', (e) => {
      if (isTouch(e)) this.touch.move(e.pointerId, e.clientX, e.clientY);
    });
    const lift = (e: PointerEvent) => {
      if (isTouch(e)) this.touch.up(e.pointerId);
    };
    window.addEventListener('pointerup', lift);
    window.addEventListener('pointercancel', lift); // e.g. an iPad system gesture took the finger

    // No long-press menu or text selection anywhere in the game.
    window.addEventListener('contextmenu', (e) => e.preventDefault());

    const draw = () => {
      this.drawStick();
      requestAnimationFrame(draw);
    };
    requestAnimationFrame(draw);
  }

  private drawStick(): void {
    const s = this.touch.stick();
    const visible = s !== null;
    this.ring.classList.toggle('visible', visible);
    this.knob.classList.toggle('visible', visible);
    if (!s) return;
    this.ring.style.transform = `translate(${s.origin.x}px, ${s.origin.y}px) translate(-50%, -50%)`;
    this.knob.style.transform = `translate(${s.knob.x}px, ${s.knob.y}px) translate(-50%, -50%)`;
  }
}

function el(id: string, text = ''): HTMLDivElement {
  const d = document.createElement('div');
  d.id = id;
  d.textContent = text;
  return d;
}
