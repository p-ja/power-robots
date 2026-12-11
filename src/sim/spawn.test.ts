import { describe, expect, it } from 'vitest';
import { board1 } from '../boards/board1';
import { pushOutOfRect } from './collision';
import { forwardFromYaw } from './math';
import { spawnPoint } from './spawn';

describe('spawnPoint', () => {
  const start = board1.robotStart.position;

  it('is inside the board, clear of buildings and far from the start, for many seeds', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const { position: p } = spawnPoint(board1, seed, 5, 120);
      expect(p.x).toBeGreaterThanOrEqual(board1.bounds.minX + 5);
      expect(p.x).toBeLessThanOrEqual(board1.bounds.maxX - 5);
      expect(p.z).toBeGreaterThanOrEqual(board1.bounds.minZ + 5);
      expect(p.z).toBeLessThanOrEqual(board1.bounds.maxZ - 5);
      for (const b of board1.buildings) expect(pushOutOfRect(p, 5, b), `seed ${seed}`).toBeNull();
      expect(Math.hypot(p.x - start.x, p.z - start.z), `seed ${seed}`).toBeGreaterThanOrEqual(120);
    }
  });

  it('gives the same spot for the same seed and different spots for different seeds', () => {
    expect(spawnPoint(board1, 7, 5, 120)).toEqual(spawnPoint(board1, 7, 5, 120));
    expect(spawnPoint(board1, 7, 5, 120).position).not.toEqual(spawnPoint(board1, 8, 5, 120).position);
  });

  it('faces the robot start', () => {
    const { position: p, yaw } = spawnPoint(board1, 3, 5, 120);
    const f = forwardFromYaw(yaw);
    const d = Math.hypot(start.x - p.x, start.z - p.z);
    expect(f.x).toBeCloseTo((start.x - p.x) / d);
    expect(f.z).toBeCloseTo((start.z - p.z) / d);
  });

  it('still returns a clear spot when the distance cannot be met', () => {
    const { position: p } = spawnPoint(board1, 1, 5, 10000);
    for (const b of board1.buildings) expect(pushOutOfRect(p, 5, b)).toBeNull();
  });
});
