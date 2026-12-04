import { describe, expect, it } from 'vitest';
import { FixedStepLoop, MAX_FRAME_DT, SIM_DT } from './loop';

describe('FixedStepLoop', () => {
  it('runs whole steps and returns remainder', () => {
    const loop = new FixedStepLoop();
    let n = 0;
    const alpha = loop.advance(0.05, () => n++);
    expect(n).toBe(3);
    expect(alpha).toBeCloseTo(0, 5);
  });

  it('accumulates across frames', () => {
    const loop = new FixedStepLoop();
    let n = 0;
    loop.advance(0.01, () => n++);
    expect(n).toBe(0);
    loop.advance(0.01, () => n++);
    expect(n).toBe(1);
  });

  it('passes the fixed dt to the step', () => {
    const loop = new FixedStepLoop();
    const dts: number[] = [];
    loop.advance(0.02, (dt) => dts.push(dt));
    expect(dts).toEqual([SIM_DT]);
  });

  it('caps huge frame time', () => {
    const loop = new FixedStepLoop();
    let n = 0;
    loop.advance(5, () => n++);
    expect(n).toBe(Math.round(MAX_FRAME_DT / SIM_DT));
  });
});
