import { describe, expect, it } from 'vitest';
import { board1 } from './board1';
import type { Rect } from './types';

/** Corners of a (possibly rotated) rect. */
function corners(r: Rect) {
  const c = Math.cos(r.rotation ?? 0);
  const s = Math.sin(r.rotation ?? 0);
  return [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].map(([sx, sz]) => {
    const lx = (sx * r.width) / 2;
    const lz = (sz * r.depth) / 2;
    return { x: r.center.x + lx * c + lz * s, z: r.center.z - lx * s + lz * c };
  });
}

function aabb(r: Rect, grow = 0) {
  const cs = corners(r);
  return {
    minX: Math.min(...cs.map((p) => p.x)) - grow,
    maxX: Math.max(...cs.map((p) => p.x)) + grow,
    minZ: Math.min(...cs.map((p) => p.z)) - grow,
    maxZ: Math.max(...cs.map((p) => p.z)) + grow,
  };
}

describe('board1', () => {
  it('no building is taller than 10 m', () => {
    for (const b of board1.buildings) expect(b.height).toBeLessThanOrEqual(10);
  });

  it('regular buildings are 5–10 m', () => {
    for (const b of board1.buildings.filter((b) => !b.small)) {
      expect(b.height).toBeGreaterThanOrEqual(5);
    }
  });

  it('small buildings are 3–5 m', () => {
    const small = board1.buildings.filter((b) => b.small);
    expect(small.length).toBeGreaterThanOrEqual(3);
    for (const b of small) {
      expect(b.height).toBeGreaterThanOrEqual(3);
      expect(b.height).toBeLessThanOrEqual(5);
    }
  });

  it('has exactly one solar roof and one helipad', () => {
    expect(board1.buildings.filter((b) => b.roof === 'solar')).toHaveLength(1);
    expect(board1.buildings.filter((b) => b.roof === 'helipad')).toHaveLength(1);
  });

  it('all buildings lie inside bounds', () => {
    const { minX, maxX, minZ, maxZ } = board1.bounds;
    for (const b of board1.buildings) {
      for (const p of corners(b)) {
        expect(p.x).toBeGreaterThanOrEqual(minX);
        expect(p.x).toBeLessThanOrEqual(maxX);
        expect(p.z).toBeGreaterThanOrEqual(minZ);
        expect(p.z).toBeLessThanOrEqual(maxZ);
      }
    }
  });

  it('robot starts inside bounds and outside every building (with 3 m radius)', () => {
    const p = board1.robotStart.position;
    const { minX, maxX, minZ, maxZ } = board1.bounds;
    expect(p.x).toBeGreaterThan(minX + 3);
    expect(p.x).toBeLessThan(maxX - 3);
    expect(p.z).toBeGreaterThan(minZ + 3);
    expect(p.z).toBeLessThan(maxZ - 3);
    for (const b of board1.buildings) {
      const box = aabb(b, 3);
      const inside = p.x > box.minX && p.x < box.maxX && p.z > box.minZ && p.z < box.maxZ;
      expect(inside, `start inside building at ${b.center.x},${b.center.z}`).toBe(false);
    }
  });

  it('has 4 yield markings, each within 2 m of the roundabout outer edge', () => {
    const { center, outerRadius } = board1.roundabout;
    expect(board1.yieldMarkings).toHaveLength(4);
    for (const m of board1.yieldMarkings) {
      const d = Math.hypot(m.position.x - center.x, m.position.z - center.z);
      expect(Math.abs(d - outerRadius)).toBeLessThanOrEqual(2);
    }
  });

  it('buildings do not overlap each other', () => {
    const bs = board1.buildings;
    for (let i = 0; i < bs.length; i++) {
      for (let j = i + 1; j < bs.length; j++) {
        const a = aabb(bs[i]);
        const b = aabb(bs[j]);
        const overlap = a.minX < b.maxX && b.minX < a.maxX && a.minZ < b.maxZ && b.minZ < a.maxZ;
        expect(overlap, `buildings ${i} and ${j} overlap`).toBe(false);
      }
    }
  });
});
