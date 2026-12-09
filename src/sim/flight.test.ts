import { describe, expect, it } from 'vitest';
import { type Flight, flightPosition } from './flight';

describe('flightPosition', () => {
  const f: Flight = { from: { x: 1, y: 8, z: 2 }, velocity: { x: 10, y: 15, z: -5 }, at: 3 };

  it('starts at the throw point', () => {
    expect(flightPosition(f, 3)).toEqual({ x: 1, y: 8, z: 2 });
  });

  it('follows an arc under gravity (30 m/s²)', () => {
    const p = flightPosition(f, 4);
    expect(p.x).toBeCloseTo(11);
    expect(p.y).toBeCloseTo(8 + 15 - 15);
    expect(p.z).toBeCloseTo(-3);
  });
});
