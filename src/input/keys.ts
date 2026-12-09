import type { Command } from '../sim/robot';

/** Which keys are held, by KeyboardEvent.code. No DOM here, so it is testable. */
export class KeyState {
  private down = new Set<string>();

  press(code: string): void {
    this.down.add(code);
  }

  release(code: string): void {
    this.down.delete(code);
  }

  /** Forget every held key (focus lost, pointer lock lost). */
  clear(): void {
    this.down.clear();
  }

  isDown(code: string): boolean {
    return this.down.has(code);
  }
}

const axis = (k: KeyState, plus: string, minus: string) => (k.isDown(plus) ? 1 : 0) - (k.isDown(minus) ? 1 : 0);

/** Maps held keys and mouse movement (pixels) to a simulation command. */
export function commandFromKeys(keys: KeyState, mouseDx: number, mouseDy: number, sensitivity = 0.0025): Command {
  return {
    forward: axis(keys, 'KeyW', 'KeyS'),
    strafe: axis(keys, 'KeyD', 'KeyA'),
    run: keys.isDown('ShiftLeft') || keys.isDown('ShiftRight'),
    jump: keys.isDown('Space'),
    grab: keys.isDown('KeyE'),
    yawDelta: -mouseDx * sensitivity,
    pitchDelta: -mouseDy * sensitivity,
  };
}
