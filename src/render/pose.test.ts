import { describe, expect, it } from 'vitest';
import { lerpPose } from './pose';

describe('lerpPose', () => {
  it('goes from one pose to the next', () => {
    const p = lerpPose({ position: { x: 0, z: 0 }, rotation: 0 }, { position: { x: 1, z: -2 }, rotation: 0.4 }, 0.25);
    expect(p.position.x).toBeCloseTo(0.25);
    expect(p.position.z).toBeCloseTo(-0.5);
    expect(p.rotation).toBeCloseTo(0.1);
  });

  it('moves the height too', () => {
    const p = lerpPose(
      { position: { x: 0, z: 0 }, rotation: 0, y: 2 },
      { position: { x: 0, z: 0 }, rotation: 0, y: 4 },
      0.5,
    );
    expect(p.y).toBeCloseTo(3);
  });

  it('turns the short way round', () => {
    const p = lerpPose({ position: { x: 0, z: 0 }, rotation: 3.1 }, { position: { x: 0, z: 0 }, rotation: -3.1 }, 0.5);
    expect(Math.abs(Math.sin(p.rotation))).toBeLessThan(0.05);
    expect(Math.cos(p.rotation)).toBeLessThan(-0.99);
  });

  it('does not slide across a jump (coming back on, respawn)', () => {
    const b = { position: { x: 100, z: 0 }, rotation: 1 };
    expect(lerpPose({ position: { x: 0, z: 0 }, rotation: 0 }, b, 0.3)).toEqual(b);
  });
});
