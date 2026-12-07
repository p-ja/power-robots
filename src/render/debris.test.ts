import { describe, expect, it } from 'vitest';
import { debrisPose, debrisSeed, type PartPose } from './debris';

const REST: PartPose = { x: 0.8, y: 1.2, z: -1.5, rx: 0, ry: 0, rz: Math.PI / 2 };

describe('debris', () => {
  it('starts at rest', () => {
    expect(debrisPose(REST, 7, 0)).toEqual(REST);
  });

  it('is the same for the same seed', () => {
    expect(debrisPose(REST, 7, 0.8)).toEqual(debrisPose(REST, 7, 0.8));
  });

  it('differs between seeds', () => {
    expect(debrisPose(REST, debrisSeed(0, 1), 0.4)).not.toEqual(debrisPose(REST, debrisSeed(0, 2), 0.4));
    expect(debrisSeed(1, 0)).not.toBe(debrisSeed(0, 1));
  });

  it('flies up first', () => {
    for (let seed = 0; seed < 20; seed++) expect(debrisPose(REST, seed, 0.3).y).toBeGreaterThan(REST.y);
  });

  it('moves away from the vehicle centre', () => {
    for (let seed = 0; seed < 20; seed++) {
      const p = debrisPose(REST, seed, 1);
      expect(Math.hypot(p.x, p.z)).toBeGreaterThan(Math.hypot(REST.x, REST.z) + 2);
    }
  });

  it('lies still on the ground after landing', () => {
    for (let seed = 0; seed < 20; seed++) {
      const p = debrisPose(REST, seed, 5);
      expect(p.y).toBeLessThanOrEqual(0.5);
      expect(debrisPose(REST, seed, 6)).toEqual(p);
    }
  });

  it('a landed part rests on a face, its bottom on the ground', () => {
    const half = { x: 1, y: 0.5, z: 2 };
    const rest: PartPose = { x: 0.5, y: 1.5, z: 1, rx: 0, ry: 0, rz: 0 };
    const quarter = (a: number) => Math.abs(Math.sin(2 * a)) < 1e-9;
    for (let seed = 0; seed < 30; seed++) {
      const p = debrisPose(rest, seed, 5, half);
      expect(quarter(p.rx) && quarter(p.rz), `seed ${seed}`).toBe(true);
      const up =
        Math.abs(Math.sin(p.rz) * Math.cos(p.rx)) * half.x +
        Math.abs(Math.cos(p.rz) * Math.cos(p.rx)) * half.y +
        Math.abs(Math.sin(p.rx)) * half.z;
      expect(p.y).toBeCloseTo(up);
      expect(debrisPose(rest, seed, 6, half)).toEqual(p);
    }
  });
});
