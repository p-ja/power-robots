import { describe, expect, it } from 'vitest';
import { board1 } from '../boards/board1';
import { buildLanes, type Lane, lanePoint, locate } from './lanes';
import type { Vec2 } from './math';

const graph = buildLanes(board1);
const { lanes } = graph;
const b = board1.bounds;
const start = (l: Lane) => l.points[0];
const end = (l: Lane) => l.points[l.points.length - 1];
const dist = (a: Vec2, c: Vec2) => Math.hypot(a.x - c.x, a.z - c.z);
const onEdge = (p: Vec2) =>
  Math.min(Math.abs(p.x - b.minX), Math.abs(p.x - b.maxX), Math.abs(p.z - b.minZ), Math.abs(p.z - b.maxZ)) <= 1;
const ringNext = (l: Lane) => lanes[l.next.find((n) => lanes[n].kind === 'ring')!];

/** Distance from p to the segment a–c. */
function toSegment(p: Vec2, a: Vec2, c: Vec2): number {
  const dx = c.x - a.x;
  const dz = c.z - a.z;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(p.x - a.x - t * dx, p.z - a.z - t * dz);
}

describe('lanes (board1)', () => {
  it('every continuation starts where its lane ends', () => {
    expect(lanes.length).toBeGreaterThan(0);
    lanes.forEach((l, i) => {
      expect(l.id).toBe(i);
      expect(l.length).toBeGreaterThan(0);
      expect(l.cum[0]).toBe(0);
      expect(l.cum[l.cum.length - 1]).toBeCloseTo(l.length);
      for (const n of l.next) {
        expect(lanes[n], `lane ${i} → ${n}`).toBeDefined();
        expect(dist(end(l), start(lanes[n])), `lane ${i} → ${n}`).toBeLessThan(0.01);
      }
    });
  });

  it('edges', () => {
    const exits = lanes.filter((l) => l.next.length === 0);
    const entries = lanes.filter((l) => l.fromEdge);
    expect(exits).toHaveLength(4);
    expect(entries).toHaveLength(4);
    for (const l of exits) expect(onEdge(end(l))).toBe(true);
    for (const l of entries) expect(onEdge(start(l))).toBe(true);
  });

  it('ring is closed', () => {
    const arcs = lanes.filter((l) => l.kind === 'ring');
    let l = arcs[0];
    const seen = new Set<number>();
    while (!seen.has(l.id)) {
      seen.add(l.id);
      l = ringNext(l);
    }
    expect(l.id).toBe(arcs[0].id);
    expect(seen.size).toBe(arcs.length);
    const total = arcs.reduce((sum, a) => sum + a.length, 0);
    expect(Math.abs(total - 2 * Math.PI * 33) / (2 * Math.PI * 33)).toBeLessThan(0.01);
    expect(lanes.filter((x) => x.kind === 'merge')).toHaveLength(4);
    expect(lanes.filter((x) => x.kind === 'split')).toHaveLength(4);
  });

  it('ring runs the way the car on it faces', () => {
    const c = board1.roundabout.center;
    const arc = lanes.find((l) => l.kind === 'ring')!;
    const a = lanePoint(arc, 0);
    const n = lanePoint(arc, 1);
    expect(Math.atan2(n.z - c.z, n.x - c.x)).toBeLessThan(Math.atan2(a.z - c.z, a.x - c.x) + 1e-9);
  });

  it('lanes keep right', () => {
    const road = board1.paths[2];
    const [a, c] = road.points;
    const own = lanes.filter((l) => l.kind === 'road' && l.road === 2);
    expect(own).toHaveLength(2);
    for (const l of own) {
      for (const p of l.points) expect(toSegment(p, a, c)).toBeCloseTo(2.5, 2);
    }
    const east = own.find((l) => end(l).x > start(l).x)!;
    const west = own.find((l) => end(l).x < start(l).x)!;
    const axisZ = (x: number) => a.z + ((x - a.x) / (c.x - a.x)) * (c.z - a.z);
    expect(east.points[0].z).toBeGreaterThan(axisZ(east.points[0].x));
    expect(west.points[0].z).toBeLessThan(axisZ(west.points[0].x));
  });

  it('dead ends turn around', () => {
    const turns = lanes.filter((l) => l.kind === 'uturn');
    expect(turns.map((l) => l.road).sort()).toEqual([3, 4]);
  });

  it('every entry leads to an exit and every exit is reached from an entry', () => {
    // Not every exit from every entry: the road out of parking 2 is a network of its own.
    const exits = lanes.filter((l) => l.next.length === 0).map((l) => l.id);
    const reached = new Set<number>();
    for (const entry of lanes.filter((l) => l.fromEdge)) {
      const seen = new Set([entry.id]);
      const todo = [entry.id];
      while (todo.length) for (const n of lanes[todo.pop()!].next) if (!seen.has(n)) (seen.add(n), todo.push(n));
      expect(
        exits.some((e) => seen.has(e)),
        `entry ${entry.id}`,
      ).toBe(true);
      for (const e of exits) if (seen.has(e)) reached.add(e);
    }
    expect(reached.size).toBe(exits.length);
  });

  it('locate finds the vehicles on the road', () => {
    board1.vehicles.forEach((v, i) => {
      const found = locate(graph, v.position, v.rotation);
      if ([0, 1, 2, 12, 13, 14, 15].includes(i)) expect(found, `vehicle ${i}`).not.toBeNull();
      else expect(found, `vehicle ${i}`).toBeNull();
    });
    expect(lanes[locate(graph, board1.vehicles[2].position, board1.vehicles[2].rotation)!.lane].kind).toBe('ring');
  });
});
