import { describe, expect, it } from 'vitest';
import { clamp, forwardFromYaw, rightFromYaw } from './math';

describe('yaw vectors', () => {
  it('yaw 0 faces -z', () => {
    const f = forwardFromYaw(0);
    expect(f.x).toBeCloseTo(0);
    expect(f.z).toBeCloseTo(-1);
  });

  it('yaw 0 right is +x', () => {
    const r = rightFromYaw(0);
    expect(r.x).toBeCloseTo(1);
    expect(r.z).toBeCloseTo(0);
  });

  it('yaw +90deg faces -x', () => {
    const f = forwardFromYaw(Math.PI / 2);
    expect(f.x).toBeCloseTo(-1);
    expect(f.z).toBeCloseTo(0);
  });
});

describe('clamp', () => {
  it('limits to range', () => {
    expect(clamp(5, 0, 3)).toBe(3);
    expect(clamp(-1, 0, 3)).toBe(0);
    expect(clamp(2, 0, 3)).toBe(2);
  });
});
