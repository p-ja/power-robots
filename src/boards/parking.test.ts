import { describe, expect, it } from 'vitest';
import { parkingLayout, stallCenter, stallRect, stalls } from './parking';
import type { ParkingLot } from './types';

const wide: ParkingLot = { center: { x: 10, z: 20 }, width: 40, depth: 22, stallWidth: 4, stallDepth: 7 };
const tall: ParkingLot = { center: { x: 0, z: 0 }, width: 22, depth: 40, stallWidth: 4, stallDepth: 7 };

describe('parkingLayout', () => {
  it('fits as many stalls per row as the long side allows', () => {
    expect(parkingLayout(wide).perRow).toBe(10);
    expect(parkingLayout({ ...wide, width: 42 }).perRow).toBe(10);
  });

  it('runs rows along the longer side', () => {
    expect(parkingLayout(wide).alongX).toBe(true);
    expect(parkingLayout(tall).alongX).toBe(false);
  });
});

describe('stallCenter', () => {
  it('puts the first stall of row 0 in the corner of a wide lot', () => {
    // Long side along x: stalls start at x = 10 − 20, row 0 hugs the −z edge.
    expect(stallCenter(wide, 0, 0)).toEqual({ x: -8, z: 20 - 11 + 3.5 });
  });

  it('puts row 1 against the opposite edge', () => {
    expect(stallCenter(wide, 1, 9)).toEqual({ x: 28, z: 20 + 11 - 3.5 });
  });

  it('swaps axes for a lot whose long side runs along z', () => {
    expect(stallCenter(tall, 0, 0)).toEqual({ x: -11 + 3.5, z: -18 });
  });

  it('rotates with the lot (Three.js rotation.y convention)', () => {
    const p = stallCenter({ ...wide, center: { x: 0, z: 0 }, rotation: Math.PI / 2 }, 0, 0);
    // Local (−18, −7.5) rotated by +90° about y → world (−7.5, 18).
    expect(p.x).toBeCloseTo(-7.5);
    expect(p.z).toBeCloseTo(18);
  });

  it('rejects stalls that do not exist', () => {
    expect(() => stallCenter(wide, 0, 10)).toThrow();
  });
});

describe('stalls', () => {
  it('lists every stall in both rows', () => {
    expect(stalls(wide)).toHaveLength(20);
  });

  it('leaves out driveway stalls', () => {
    const lot = { ...wide, driveways: [{ row: 1 as const, first: 4, count: 3 }] };
    const list = stalls(lot);
    expect(list).toHaveLength(17);
    expect(list.some((s) => s.row === 1 && s.index >= 4 && s.index <= 6)).toBe(false);
    expect(list.some((s) => s.row === 0 && s.index === 5)).toBe(true);
  });
});

describe('stallRect', () => {
  it('is the stall footprint in world space, sized along the rows', () => {
    expect(stallRect(wide, 0, 0)).toEqual({ center: { x: -8, z: 12.5 }, width: 4, depth: 7, rotation: 0 });
    expect(stallRect(tall, 0, 0)).toEqual({ center: { x: -7.5, z: -18 }, width: 7, depth: 4, rotation: 0 });
  });
});
