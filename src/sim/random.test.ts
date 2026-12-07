import { describe, expect, it } from 'vitest';
import { nextRandom } from './random';

describe('random', () => {
  it('the same state gives the same value', () => {
    expect(nextRandom(42)).toEqual(nextRandom(42));
    expect(nextRandom(42).state).not.toBe(42);
  });

  it('values lie in [0, 1) and average one half', () => {
    let state = 7;
    let sum = 0;
    for (let i = 0; i < 1000; i++) {
      const r = nextRandom(state);
      expect(r.value).toBeGreaterThanOrEqual(0);
      expect(r.value).toBeLessThan(1);
      sum += r.value;
      state = r.state;
    }
    expect(Math.abs(sum / 1000 - 0.5)).toBeLessThan(0.05);
  });
});
