import type { Command } from '../sim/robot';
import { commandFromKeys, KeyState, MOUSE_LEFT } from './keys';
import { mergeCommands, TouchState } from './touch';
import { TouchControls } from './touchControls';

const SENSITIVITY = 0.0025;

/** Keyboard + mouse with pointer lock, plus touch. Produces simulation commands. */
export class Controls {
  readonly keys = new KeyState();
  readonly touch = new TouchState();
  onToggleView: () => void = () => {};
  onToggleMusic: () => void = () => {};
  /** Whether a mouse click on the canvas may lock the pointer (off while the defeat screen shows). */
  lockAllowed = true;
  private dx = 0;
  private dy = 0;
  private lastPointerType = '';

  constructor(private readonly canvas: HTMLCanvasElement) {
    const hint = document.querySelector<HTMLElement>('#hint');

    new TouchControls(
      canvas,
      this.touch,
      () => this.onToggleView(),
      () => this.onToggleMusic(),
    );
    canvas.addEventListener('pointerdown', (e) => (this.lastPointerType = e.pointerType));
    canvas.addEventListener('click', () => {
      // Touch plays without pointer lock; only a mouse (or trackpad) click asks for it.
      if (this.lastPointerType === 'touch' || !this.lockAllowed) return;
      if (document.pointerLockElement !== canvas) canvas.requestPointerLock();
    });
    document.addEventListener('pointerlockchange', () => {
      const locked = document.pointerLockElement === canvas;
      hint?.classList.toggle('hidden', locked);
      if (!locked) this.keys.clear();
    });
    document.addEventListener('mousemove', (e) => {
      if (document.pointerLockElement !== canvas) return;
      this.dx += e.movementX;
      this.dy += e.movementY;
    });
    // Left button punches while the pointer is locked (the click that locks it does not).
    document.addEventListener('mousedown', (e) => {
      if (e.button === 0 && document.pointerLockElement === canvas) this.keys.press(MOUSE_LEFT);
    });
    document.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.keys.release(MOUSE_LEFT);
    });
    window.addEventListener('keydown', (e) => {
      if (e.code === 'KeyV') {
        if (!e.repeat) this.onToggleView();
        return;
      }
      if (e.code === 'KeyM') {
        if (!e.repeat) this.onToggleMusic();
        return;
      }
      if (e.code === 'Space') e.preventDefault(); // no page scroll / button press
      this.keys.press(e.code);
    });
    window.addEventListener('keyup', (e) => this.keys.release(e.code));
    window.addEventListener('blur', () => {
      this.keys.clear();
      this.touch.clear();
    });
  }

  /** Lets go of the pointer and every held key (e.g. while the defeat screen shows). */
  release(): void {
    if (document.pointerLockElement === this.canvas) document.exitPointerLock();
    this.keys.clear();
    this.touch.clear();
  }

  /** Command for one simulation step; mouse and finger look are consumed by the first call. */
  takeCommand(): Command {
    const cmd = mergeCommands(commandFromKeys(this.keys, this.dx, this.dy, SENSITIVITY), this.touch.takeCommand());
    this.dx = 0;
    this.dy = 0;
    return cmd;
  }

  /** Mouse look not yet consumed by the simulation, so the camera can turn every frame. */
  pendingLook(): { yaw: number; pitch: number } {
    const t = this.touch.pendingLook();
    return { yaw: -this.dx * SENSITIVITY + t.yaw, pitch: -this.dy * SENSITIVITY + t.pitch };
  }
}
