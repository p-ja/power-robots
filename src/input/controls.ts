import type { Command } from '../sim/robot';
import { commandFromKeys, KeyState } from './keys';

const SENSITIVITY = 0.0025;

/** Keyboard + mouse with pointer lock. Produces simulation commands. */
export class Controls {
  readonly keys = new KeyState();
  onToggleView: () => void = () => {};
  private dx = 0;
  private dy = 0;

  constructor(private readonly canvas: HTMLCanvasElement) {
    const hint = document.querySelector<HTMLElement>('#hint');

    canvas.addEventListener('click', () => {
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
    window.addEventListener('keydown', (e) => {
      if (e.code === 'KeyV') {
        if (!e.repeat) this.onToggleView();
        return;
      }
      if (e.code === 'Space') e.preventDefault(); // no page scroll / button press
      this.keys.press(e.code);
    });
    window.addEventListener('keyup', (e) => this.keys.release(e.code));
    window.addEventListener('blur', () => this.keys.clear());
  }

  /** Command for one simulation step; mouse movement is consumed by the first call. */
  takeCommand(): Command {
    const cmd = commandFromKeys(this.keys, this.dx, this.dy, SENSITIVITY);
    this.dx = 0;
    this.dy = 0;
    return cmd;
  }

  /** Mouse look not yet consumed by the simulation, so the camera can turn every frame. */
  pendingLook(): { yaw: number; pitch: number } {
    return { yaw: -this.dx * SENSITIVITY, pitch: -this.dy * SENSITIVITY };
  }
}
