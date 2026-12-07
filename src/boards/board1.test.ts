import { describe, expect, it } from 'vitest';
import { board1 } from './board1';
import { CAR, parkingLayout, stallRect, stalls, stallYaw, TRUCK, vehicleRect } from './parking';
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

  it('yield markings cover only the entry lane (right-hand traffic)', () => {
    const { center } = board1.roundabout;
    const roads = board1.paths.filter((p) => p.kind === 'road');
    for (const m of board1.yieldMarkings) {
      // The road end at the ring nearest to this marking.
      const ends = roads.flatMap((r) => [r.points[0], r.points[r.points.length - 1]]);
      const end = ends.reduce((best, e) =>
        Math.hypot(e.x - m.position.x, e.z - m.position.z) < Math.hypot(best.x - m.position.x, best.z - m.position.z)
          ? e
          : best,
      );
      const road = roads.find((r) => r.points.includes(end))!;
      expect(m.width).toBeCloseTo(road.width / 2);
      // Driving towards the centre, the right-hand side is (−f.z, f.x).
      const len = Math.hypot(center.x - end.x, center.z - end.z);
      const f = { x: (center.x - end.x) / len, z: (center.z - end.z) / len };
      const right = { x: -f.z, z: f.x };
      const side = (m.position.x - end.x) * right.x + (m.position.z - end.z) * right.z;
      expect(side, `marking at ${m.position.x},${m.position.z}`).toBeCloseTo(road.width / 4, 1);
    }
  });

  describe('school', () => {
    const school = board1.buildings.filter((b) => b.use === 'school');
    const overlap = (a: ReturnType<typeof aabb>, b: ReturnType<typeof aabb>) =>
      a.minX < b.maxX && b.minX < a.maxX && a.minZ < b.maxZ && b.minZ < a.maxZ;

    it('is the building in the bottom-right corner', () => {
      expect(school).toHaveLength(1);
      expect(school[0].center.x).toBeGreaterThan(100);
      expect(school[0].center.z).toBeGreaterThan(30);
    });

    it('has a football pitch and a basketball court within 25 m', () => {
      for (const kind of ['football', 'basketball'] as const) {
        const f = board1.fields.find((f) => f.kind === kind);
        expect(f, kind).toBeDefined();
        const a = aabb(f!);
        const b = aabb(school[0], 25);
        expect(overlap(a, b), `${kind} is far from the school`).toBe(true);
      }
    });

    it('fields keep clear of buildings, roads, parking lots and each other', () => {
      const fields = board1.fields;
      for (const [i, f] of fields.entries()) {
        const fa = aabb(f, 1);
        for (const b of board1.buildings) expect(overlap(fa, aabb(b)), `field ${i} vs building`).toBe(false);
        for (const l of board1.parkingLots) expect(overlap(fa, aabb(l)), `field ${i} vs lot`).toBe(false);
        for (const [j, g] of fields.entries())
          if (j > i) expect(overlap(fa, aabb(g)), `field ${i} vs ${j}`).toBe(false);
        for (const r of board1.paths.filter((p) => p.kind === 'road')) {
          for (const p of r.points) {
            const hit =
              p.x > fa.minX - r.width / 2 &&
              p.x < fa.maxX + r.width / 2 &&
              p.z > fa.minZ - r.width / 2 &&
              p.z < fa.maxZ + r.width / 2;
            expect(hit, `field ${i} vs road`).toBe(false);
          }
        }
      }
    });

    it('no bench, bin, lamp or box stands on a field', () => {
      for (const d of board1.decorations.filter((d) => ['bench', 'bin', 'lamp', 'box'].includes(d.kind))) {
        for (const f of board1.fields) {
          const a = aabb(f, 1);
          const on = d.position.x > a.minX && d.position.x < a.maxX && d.position.z > a.minZ && d.position.z < a.maxZ;
          expect(on, `${d.kind} at ${d.position.x},${d.position.z} is on the ${f.kind} field`).toBe(false);
        }
      }
    });

    it('has a flagpole and a school sign in front of it', () => {
      expect(board1.decorations.some((d) => d.kind === 'flagpole')).toBe(true);
      expect(board1.decorations.some((d) => d.kind === 'schoolSign')).toBe(true);
    });
  });

  describe('vehicles', () => {
    const overlap = (a: ReturnType<typeof aabb>, b: ReturnType<typeof aabb>) =>
      a.minX < b.maxX && b.minX < a.maxX && a.minZ < b.maxZ && b.minZ < a.maxZ;

    it('has at least 3 trucks', () => {
      expect(board1.vehicles.filter((v) => v.kind === 'truck').length).toBeGreaterThanOrEqual(3);
    });

    it('no vehicle is taller than the robot', () => {
      expect(TRUCK.height).toBeLessThan(12);
      expect(CAR.height).toBeLessThan(TRUCK.height);
    });

    it('every vehicle lies inside bounds', () => {
      const { minX, maxX, minZ, maxZ } = board1.bounds;
      for (const v of board1.vehicles) {
        const a = aabb(vehicleRect(v));
        expect(a.minX >= minX && a.maxX <= maxX && a.minZ >= minZ && a.maxZ <= maxZ).toBe(true);
      }
    });

    it('no vehicle overlaps a building', () => {
      for (const v of board1.vehicles) {
        for (const b of board1.buildings) {
          expect(overlap(aabb(vehicleRect(v)), aabb(b)), `${v.kind} at ${v.position.x},${v.position.z}`).toBe(false);
        }
      }
    });

    it('vehicles do not overlap each other', () => {
      const vs = board1.vehicles;
      for (let i = 0; i < vs.length; i++) {
        for (let j = i + 1; j < vs.length; j++) {
          expect(overlap(aabb(vehicleRect(vs[i])), aabb(vehicleRect(vs[j]))), `vehicles ${i} and ${j}`).toBe(false);
        }
      }
    });

    it('every truck stands on a road', () => {
      const distToSegment = (p: { x: number; z: number }, a: { x: number; z: number }, b: { x: number; z: number }) => {
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz)));
        return Math.hypot(p.x - a.x - t * dx, p.z - a.z - t * dz);
      };
      for (const v of board1.vehicles.filter((v) => v.kind === 'truck')) {
        const onRoad = board1.paths
          .filter((p) => p.kind === 'road')
          .some((r) => r.points.slice(1).some((b, i) => distToSegment(v.position, r.points[i], b) <= r.width / 2));
        expect(onRoad, `truck at ${v.position.x},${v.position.z}`).toBe(true);
      }
    });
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

  describe('proportions (toy cars vs roads, stalls)', () => {
    const cars = board1.vehicles.filter((v) => v.kind === 'car');
    const inLot = (p: { x: number; z: number }) =>
      board1.parkingLots.find((l) => {
        const b = aabb(l);
        return p.x > b.minX && p.x < b.maxX && p.z > b.minZ && p.z < b.maxZ;
      });

    it('each road fits two lanes of cars with room to spare', () => {
      for (const r of board1.paths.filter((p) => p.kind === 'road')) {
        expect(r.width / 2).toBeGreaterThanOrEqual(CAR.width * 1.4);
        expect(r.width / 2).toBeLessThanOrEqual(CAR.width * 2);
      }
    });

    it('every road end meets the roundabout, the board edge, or enters a parking lot full-width', () => {
      const { center, outerRadius } = board1.roundabout;
      const { minX, maxX, minZ, maxZ } = board1.bounds;
      const onLot = (p: { x: number; z: number }) =>
        board1.parkingLots.some((l) => {
          const b = aabb(l, 0.01);
          return p.x >= b.minX && p.x <= b.maxX && p.z >= b.minZ && p.z <= b.maxZ;
        });
      for (const r of board1.paths.filter((p) => p.kind === 'road')) {
        const n = r.points.length;
        for (const [end, prev] of [
          [r.points[0], r.points[1]],
          [r.points[n - 1], r.points[n - 2]],
        ]) {
          const onRing = Math.abs(Math.hypot(end.x - center.x, end.z - center.z) - outerRadius) <= 2;
          const onEdge = end.x <= minX || end.x >= maxX || end.z <= minZ || end.z >= maxZ;
          if (onRing || onEdge) continue;
          // Both kerbs of the road end must lie on the lot, so road and lot share a full-width seam.
          const len = Math.hypot(end.x - prev.x, end.z - prev.z);
          const nx = -(end.z - prev.z) / len;
          const nz = (end.x - prev.x) / len;
          for (const side of [-1, 1]) {
            const kerb = { x: end.x + (side * nx * r.width) / 2, z: end.z + (side * nz * r.width) / 2 };
            expect(onLot(kerb), `road end ${end.x},${end.z}: kerb ${side} is off any parking lot`).toBe(true);
          }
        }
      }
    });

    it('no road runs into a building', () => {
      for (const r of board1.paths.filter((p) => p.kind === 'road')) {
        for (let i = 1; i < r.points.length; i++) {
          const a = r.points[i - 1];
          const b = r.points[i];
          const steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z));
          for (let k = 0; k <= steps; k++) {
            const p = { x: a.x + ((b.x - a.x) * k) / steps, z: a.z + ((b.z - a.z) * k) / steps };
            for (const bd of board1.buildings) {
              const box = aabb(bd, r.width / 2);
              const hit = p.x > box.minX && p.x < box.maxX && p.z > box.minZ && p.z < box.maxZ;
              expect(
                hit,
                `road through ${p.x.toFixed(1)},${p.z.toFixed(1)} hits building at ${bd.center.x},${bd.center.z}`,
              ).toBe(false);
            }
          }
        }
      }
    });

    it('roundabout ring is as wide as the roads', () => {
      const ring = board1.roundabout.outerRadius - board1.roundabout.islandRadius;
      const road = board1.paths.find((p) => p.kind === 'road')!.width;
      expect(ring).toBe(road);
    });

    it('stalls are a bit larger than a car, not several times larger', () => {
      for (const lot of board1.parkingLots) {
        expect(lot.stallWidth / CAR.width).toBeGreaterThan(1.1);
        expect(lot.stallWidth / CAR.width).toBeLessThan(1.4);
        expect(lot.stallDepth / CAR.length).toBeGreaterThan(1.05);
        expect(lot.stallDepth / CAR.length).toBeLessThan(1.3);
        // Two rows and an aisle a car can turn into.
        expect(parkingLayout(lot).short).toBeGreaterThanOrEqual(2 * lot.stallDepth + CAR.length);
      }
    });

    it('every car on a parking lot stands in the middle of a stall, nose-in', () => {
      const parked = cars.filter((c) => inLot(c.position));
      expect(parked.length).toBeGreaterThanOrEqual(5);
      for (const c of parked) {
        const lot = inLot(c.position)!;
        const hit = stalls(lot).some((s) => Math.hypot(s.center.x - c.position.x, s.center.z - c.position.z) < 0.01);
        expect(hit, `car at ${c.position.x},${c.position.z} is not in a stall`).toBe(true);
        expect(c.rotation).toBeCloseTo(stallYaw(lot));
      }
    });

    it('no road crosses a parking stall (lots leave driveways where roads enter)', () => {
      const inRect = (p: { x: number; z: number }, r: Rect) => {
        const c = Math.cos(r.rotation ?? 0);
        const s = Math.sin(r.rotation ?? 0);
        const dx = p.x - r.center.x;
        const dz = p.z - r.center.z;
        // Inverse of the Three.js rotation.y mapping used in corners().
        const lx = dx * c - dz * s;
        const lz = dx * s + dz * c;
        return Math.abs(lx) < r.width / 2 - 0.05 && Math.abs(lz) < r.depth / 2 - 0.05;
      };
      const stallRects = board1.parkingLots.flatMap((l) => stalls(l).map((s) => stallRect(l, s.row, s.index)));
      for (const r of board1.paths.filter((p) => p.kind === 'road')) {
        for (let i = 1; i < r.points.length; i++) {
          const a = r.points[i - 1];
          const b = r.points[i];
          const len = Math.hypot(b.x - a.x, b.z - a.z);
          const nx = -(b.z - a.z) / len;
          const nz = (b.x - a.x) / len;
          for (let k = 0; k <= Math.ceil(len * 2); k++) {
            const t = k / Math.ceil(len * 2);
            for (let o = -r.width / 2; o <= r.width / 2 + 1e-9; o += 0.5) {
              const p = { x: a.x + (b.x - a.x) * t + nx * o, z: a.z + (b.z - a.z) * t + nz * o };
              const hit = stallRects.find((sr) => inRect(p, sr));
              expect(hit, `road at ${p.x.toFixed(1)},${p.z.toFixed(1)} crosses a stall`).toBeUndefined();
            }
          }
        }
      }
    });
  });
});
