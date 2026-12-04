/** Fixed simulation step (60 Hz). */
export const SIM_DT = 1 / 60;
/** Longest frame time we simulate; longer gaps (tab switch, breakpoint) are dropped. */
export const MAX_FRAME_DT = 0.25;

/** Runs a fixed-step simulation from variable frame times. */
export class FixedStepLoop {
  private acc = 0;

  /** Runs as many whole steps as fit; returns the leftover fraction of a step for interpolation. */
  advance(frameDt: number, step: (dt: number) => void): number {
    this.acc += Math.min(Math.max(frameDt, 0), MAX_FRAME_DT);
    // Small epsilon so that e.g. 0.05 s yields exactly 3 steps despite float error.
    while (this.acc >= SIM_DT - 1e-9) {
      step(SIM_DT);
      this.acc -= SIM_DT;
    }
    if (this.acc < 0) this.acc = 0;
    return this.acc / SIM_DT;
  }
}
