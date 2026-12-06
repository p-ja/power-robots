import { describe, expect, it } from 'vitest';
import type { Bounds, Rect } from '../boards/types';
import { floorUnder, pushOutOfRect, resolveCollisions, type Solid, wallsAt } from './collision';

const box: Rect = { center: { x: 0, z: 0 }, width: 10, depth: 10 };
const wide: Bounds = { minX: -100, maxX: 100, minZ: -100, maxZ: 100 };

describe('pushOutOfRect', () => {
  it('no push when far away', () => {
    expect(pushOutOfRect({ x: 20, z: 0 }, 3, box)).toBeNull();
  });

  it('no push when just touching', () => {
    expect(pushOutOfRect({ x: 8, z: 0 }, 3, box)).toBeNull();
  });

  it('pushes out of a face', () => {
    const p = pushOutOfRect({ x: 6, z: 0 }, 3, box)!;
    expect(p.x).toBeCloseTo(2);
    expect(p.z).toBeCloseTo(0);
  });

  it('handles rotated rect', () => {
    const diamond: Rect = { ...box, rotation: Math.PI / 4 };
    const p = pushOutOfRect({ x: 7.5, z: 0 }, 3, diamond)!;
    expect(p.x).toBeGreaterThan(0);
    const nx = 7.5 + p.x;
    const nz = p.z;
    expect(Math.hypot(nx - 5 * Math.SQRT2, nz)).toBeGreaterThanOrEqual(3 - 1e-6);
  });

  it('pushes out when centre is inside', () => {
    const p = pushOutOfRect({ x: 4, z: 0 }, 3, box)!;
    expect(4 + p.x).toBeGreaterThanOrEqual(8 - 1e-6);
    expect(p.z).toBeCloseTo(0);
  });
});

describe('resolveCollisions', () => {
  it('stays out of both buildings in a corner', () => {
    const a: Rect = { center: { x: -5, z: 0 }, width: 10, depth: 10 };
    const b: Rect = { center: { x: 0, z: -5 }, width: 10, depth: 10 };
    const { pos } = resolveCollisions({ x: 1, z: 1 }, 3, [a, b], wide);
    expect(pushOutOfRect(pos, 3 - 1e-6, a)).toBeNull();
    expect(pushOutOfRect(pos, 3 - 1e-6, b)).toBeNull();
  });

  it('clamps to bounds minus radius', () => {
    const { pos, normals } = resolveCollisions({ x: 99, z: 0 }, 3, [], wide);
    expect(pos.x).toBe(97);
    expect(normals).toEqual([{ x: -1, z: 0 }]);
  });

  it('reports the push direction as a unit normal', () => {
    const { normals } = resolveCollisions({ x: 6, z: 0 }, 3, [box], wide);
    expect(normals).toHaveLength(1);
    expect(normals[0].x).toBeCloseTo(1);
    expect(normals[0].z).toBeCloseTo(0);
  });

  it('returns no normals when nothing is hit', () => {
    expect(resolveCollisions({ x: 50, z: 50 }, 3, [box], wide).normals).toEqual([]);
  });
});

describe('height-aware queries', () => {
  const tall: Solid = { center: { x: 0, z: 0 }, width: 20, depth: 20, height: 8 };

  it('a building is a wall only while the feet are below its roof', () => {
    expect(wallsAt([tall], 0)).toEqual([tall]);
    expect(wallsAt([tall], 7.9)).toEqual([tall]);
    expect(wallsAt([tall], 8)).toEqual([]);
    expect(wallsAt([tall], 9)).toEqual([]);
  });

  it('floor is the roof under the centre when the feet are at or above it', () => {
    expect(floorUnder({ x: 0, z: 0 }, 9, [tall])).toBe(8);
    expect(floorUnder({ x: 0, z: 0 }, 5, [tall])).toBe(0);
    expect(floorUnder({ x: 30, z: 0 }, 9, [tall])).toBe(0);
  });

  it('picks the highest reachable roof of overlapping buildings', () => {
    const low: Solid = { ...tall, height: 4 };
    const mid: Solid = { ...tall, height: 6 };
    expect(floorUnder({ x: 0, z: 0 }, 10, [low, mid])).toBe(6);
  });

  it('with a radius, any overlap of the circle counts as support', () => {
    expect(floorUnder({ x: 12, z: 0 }, 9, [tall], 3)).toBe(8);
    expect(floorUnder({ x: 13, z: 0 }, 9, [tall], 3)).toBe(0);
    expect(floorUnder({ x: 12, z: 0 }, 9, [tall])).toBe(0);
  });

  it('respects building rotation', () => {
    const turned: Solid = { ...tall, rotation: Math.PI / 4 };
    // Corner of the unrotated square lies outside the rotated one.
    expect(floorUnder({ x: 9, z: 9 }, 10, [turned])).toBe(0);
    expect(floorUnder({ x: 9, z: 9 }, 10, [tall])).toBe(8);
  });
});
