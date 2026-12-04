import { describe, expect, it } from 'vitest';
import { board1 } from '../boards/board1';
import { helicopterPose } from './helicopter';
import { forwardFromYaw } from './math';

const route = board1.helicopterRoute;

describe('helicopterPose', () => {
  it('flies at constant altitude', () => {
    for (const t of [0, 7, 13]) expect(helicopterPose(route, t).position.y).toBe(40);
  });

  it('is periodic', () => {
    const a = helicopterPose(route, 4).position;
    const b = helicopterPose(route, 4 + route.period).position;
    expect(b.x).toBeCloseTo(a.x, 6);
    expect(b.z).toBeCloseTo(a.z, 6);
  });

  it('starts near where the drawing shows it', () => {
    const p = helicopterPose(route, 0).position;
    expect(Math.hypot(p.x - -48, p.z - -106)).toBeLessThan(5);
  });

  it('stays above the board', () => {
    const { minX, maxX, minZ, maxZ } = board1.bounds;
    for (let t = 0; t < route.period; t += 0.5) {
      const p = helicopterPose(route, t).position;
      expect(p.x).toBeGreaterThanOrEqual(minX);
      expect(p.x).toBeLessThanOrEqual(maxX);
      expect(p.z).toBeGreaterThanOrEqual(minZ);
      expect(p.z).toBeLessThanOrEqual(maxZ);
    }
  });

  it('faces its direction of travel', () => {
    for (const t of [0, 5, 11, 22]) {
      const a = helicopterPose(route, t);
      const b = helicopterPose(route, t + 0.01);
      const dx = b.position.x - a.position.x;
      const dz = b.position.z - a.position.z;
      const len = Math.hypot(dx, dz);
      const f = forwardFromYaw(a.yaw);
      expect((f.x * dx + f.z * dz) / len).toBeGreaterThan(0.99);
    }
  });
});
