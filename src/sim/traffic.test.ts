import { beforeAll, describe, expect, it } from 'vitest';
import { board1 } from '../boards/board1';
import { CAR, TRUCK } from '../boards/parking';
import type { BoardData, Vehicle } from '../boards/types';
import { buildLanes, laneDirection, lanePoint } from './lanes';
import { SIM_DT } from './loop';
import type { Vec2 } from './math';
import type { Command } from './robot';
import { createWorld, stepWorld, withPlayerBody, type World } from './world';

const IDLE: Command = {
  forward: 0,
  strafe: 0,
  run: false,
  jump: false,
  grab: false,
  attack: false,
  yawDelta: 0,
  pitchDelta: 0,
};
const EAST = -Math.PI / 2;
const FAR: Vec2 = { x: 0, z: 100 };

const eastbound = (kind: Vehicle['kind'], x: number): Vehicle => ({
  kind,
  position: { x, z: 2.5 },
  rotation: EAST,
  color: '#ff0000',
});

/** One straight road across the board, z = 0; its eastbound lane is at z = 2.5. */
function straight(vehicles: Vehicle[]): BoardData {
  return {
    ...board1,
    paths: [
      {
        kind: 'road',
        width: 10,
        points: [
          { x: -214, z: 0 },
          { x: 214, z: 0 },
        ],
      },
    ],
    roundabout: { center: { x: 0, z: 1000 }, outerRadius: 38, islandRadius: 28 },
    buildings: [],
    vehicles,
  };
}

function withRobot(w: World, at: Vec2): World {
  return withPlayerBody(w, { position: { ...at }, velocity: { x: 0, z: 0 } });
}

function run(w: World, seconds: number, each?: (w: World) => void): World {
  const steps = Math.round(seconds / SIM_DT);
  for (let k = 0; k < steps; k++) {
    w = stepWorld(w, IDLE, SIM_DT);
    each?.(w);
  }
  return w;
}

const angleDiff = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

describe('traffic', () => {
  it('accelerates to its speed on an empty road', () => {
    const w = run(withRobot(createWorld(straight([eastbound('car', -150)])), FAR), 10);
    const v = w.vehicles[0];
    expect(v.drive!.speed).toBeGreaterThanOrEqual(9.5);
    expect(v.pose.position.x).toBeGreaterThan(-100);
    expect(v.pose.position.z).toBeCloseTo(2.5, 2);
    expect(angleDiff(v.pose.rotation, EAST)).toBeLessThan(0.01);
  });

  it('a truck is slower', () => {
    const w = run(withRobot(createWorld(straight([eastbound('truck', -150)])), FAR), 10);
    expect(w.vehicles[0].drive!.speed).toBeLessThanOrEqual(8 + 1e-9);
    expect(w.vehicles[0].drive!.speed).toBeGreaterThan(7.5);
  });

  it('does not brake for a held vehicle', () => {
    const w0 = withRobot(createWorld(straight([eastbound('car', -150), eastbound('car', -120)])), FAR);
    const held = {
      ...w0,
      vehicles: w0.vehicles.map((v, i) => (i === 1 ? { ...v, status: 'held' as const, drive: null } : v)),
    };
    const w = run(held, 10);
    expect(w.vehicles[0].drive!.speed).toBeGreaterThanOrEqual(9.5);
    expect(w.vehicles[0].pose.position.x).toBeGreaterThan(-100);
  });

  it('keeps its distance behind a slower vehicle', () => {
    const w0 = withRobot(createWorld(straight([eastbound('car', -150), eastbound('truck', -120)])), FAR);
    const w = run(w0, 30, (x) => {
      const [car, truck] = x.vehicles;
      const gap = truck.pose.position.x - TRUCK.length / 2 - (car.pose.position.x + CAR.length / 2);
      expect(gap).toBeGreaterThanOrEqual(2);
    });
    expect(w.vehicles[0].drive!.speed).toBeCloseTo(8, 0);
  });

  it('stops before the robot and drives on when it leaves', () => {
    let w = run(withRobot(createWorld(straight([eastbound('car', -150)])), { x: -100, z: 0 }), 20);
    const v = w.vehicles[0];
    expect(v.status).toBe('intact');
    expect(v.drive!.speed).toBe(0);
    expect(v.pose.position.x + CAR.length / 2).toBeLessThanOrEqual(-100 - 3 - 2);
    w = run(withRobot(w, FAR), 5);
    expect(w.vehicles[0].drive!.speed).toBeGreaterThan(5);
  });

  it('ignores a robot beside the road', () => {
    let w = withRobot(createWorld(straight([eastbound('car', -150)])), { x: -100, z: 12 });
    for (let k = 0; k < 1200 && w.vehicles[0].pose.position.x < -100; k++) w = run(w, SIM_DT);
    expect(w.vehicles[0].pose.position.x).toBeGreaterThanOrEqual(-100);
    expect(w.vehicles[0].drive!.speed).toBeGreaterThanOrEqual(9);
  });

  it('a robot stepping in front too late still crushes it', () => {
    let w = createWorld(straight([eastbound('car', -150)]));
    w = { ...w, vehicles: w.vehicles.map((v) => ({ ...v, drive: { ...v.drive!, speed: 10 } })) };
    w = withRobot(w, { x: -150 + CAR.length / 2 + 1, z: 2.5 });
    w = run(w, SIM_DT);
    expect(w.vehicles[0].status).toBe('wrecked');
  });

  it('queues behind a wreck until it is gone', () => {
    let w = createWorld(straight([eastbound('car', -150), eastbound('car', -100)]));
    w = { ...w, vehicles: [w.vehicles[0], { ...w.vehicles[1], status: 'wrecked', changedAt: 0 }] };
    // Within 30 m of the wreck's spot (so it does not respawn) but off the road.
    w = withRobot(w, { x: -100, z: 30 });
    // ~3.3 s speeding up, ~1.2 s cruising, ~2 s braking; the wreck fades out at 7 s.
    w = run(w, 6.9);
    expect(w.vehicles[0].drive!.speed).toBe(0);
    expect(w.vehicles[0].pose.position.x + CAR.length / 2).toBeLessThan(-100 - CAR.length / 2);
    w = run(w, 5.1);
    expect(w.vehicles[0].pose.position.x).toBeGreaterThan(-100);
  });

  it('turns smoothly onto and around the ring (board1)', () => {
    let prev = createWorld(board1);
    run(prev, 20, (w) => {
      w.vehicles.forEach((v, i) => {
        const was = prev.vehicles[i];
        // Coming back on at the board edge is a jump, not a turn.
        const jumped = Math.hypot(v.pose.position.x - was.pose.position.x, v.pose.position.z - was.pose.position.z) > 5;
        if (v.drive && !v.drive.away && !was.drive!.away && !jumped)
          expect(angleDiff(v.pose.rotation, was.pose.rotation), `vehicle ${i}`).toBeLessThan(0.1);
      });
      prev = w;
    });
  });

  it('parked vehicles never move (board1)', () => {
    const w0 = createWorld(board1);
    const w = run(w0, 30);
    for (let i = 3; i <= 11; i++) expect(w.vehicles[i].pose).toEqual(w0.vehicles[i].pose);
  });
});

const lanes1 = buildLanes(board1).lanes;

/** A vehicle standing on `lane` at distance s, facing along it. */
function onLane(kind: Vehicle['kind'], laneId: number, s: number): Vehicle {
  const lane = lanes1[laneId];
  const f = laneDirection(lane, s);
  return { kind, position: lanePoint(lane, s), rotation: Math.atan2(-f.x, -f.z), color: '#ff0000' };
}

/** Corners of a vehicle's footprint. */
function corners(kind: Vehicle['kind'], pose: { position: Vec2; rotation: number }): Vec2[] {
  const size = kind === 'car' ? CAR : TRUCK;
  const f = { x: -Math.sin(pose.rotation), z: -Math.cos(pose.rotation) };
  const r = { x: -f.z, z: f.x };
  return [
    [1, 1],
    [1, -1],
    [-1, -1],
    [-1, 1],
  ].map(([a, b]) => ({
    x: pose.position.x + (f.x * a * size.length) / 2 + (r.x * b * size.width) / 2,
    z: pose.position.z + (f.z * a * size.length) / 2 + (r.z * b * size.width) / 2,
  }));
}

/** Separating-axis test for two rectangles, ignoring overlaps thinner than 5 cm. */
function overlap(a: Vec2[], b: Vec2[]): boolean {
  for (const poly of [a, b]) {
    for (let i = 0; i < 2; i++) {
      const e = { x: poly[i + 1].x - poly[i].x, z: poly[i + 1].z - poly[i].z };
      const l = Math.hypot(e.x, e.z);
      const axis = { x: -e.z / l, z: e.x / l };
      const proj = (p: Vec2[]) => p.map((q) => q.x * axis.x + q.z * axis.z);
      const pa = proj(a);
      const pb = proj(b);
      if (Math.min(Math.max(...pa), Math.max(...pb)) - Math.max(Math.min(...pa), Math.min(...pb)) < 0.05) return false;
    }
  }
  return true;
}

describe('traffic: roundabout, exits, board edge', () => {
  it('waits to enter the roundabout while someone comes round', () => {
    const merge = lanes1.find((l) => l.kind === 'merge' && l.road === 3)!;
    const inbound = lanes1.find((l) => l.next.includes(merge.id))!;
    const joined = merge.next[0];
    const upstream = lanes1.find((l) => l.kind === 'ring' && l.next.includes(joined))!;
    // 20 m before the node, on the arc that ends there (no exit on the way).
    expect(upstream.length).toBeGreaterThanOrEqual(20);
    const truck = onLane('truck', upstream.id, upstream.length - 20);
    let w = createWorld({
      ...board1,
      vehicles: [onLane('car', inbound.id, inbound.length - 12), truck],
    });
    expect(w.vehicles.every((v) => v.drive)).toBe(true);
    // Without giving way the car would cross the stop line (6 m before the merge lane) within ~1.5 s;
    // the truck, starting from rest, needs ~4 s to the merge point.
    w = run(w, 3, (x) => expect(x.vehicles[0].drive!.s + CAR.length / 2).toBeLessThanOrEqual(inbound.length - 6 + 0.1));
    expect(w.vehicles[0].drive!.speed).toBe(0);
    w = run(w, 9.5);
    expect([inbound.id, merge.id]).not.toContain(w.vehicles[0].drive!.lane);
  });

  it('leaves at the edge and comes back on another road', () => {
    const board = {
      ...straight([eastbound('car', 200)]),
      paths: [
        {
          kind: 'road' as const,
          width: 10,
          points: [
            { x: -214, z: 0 },
            { x: 214, z: 0 },
          ],
        },
        {
          kind: 'road' as const,
          width: 10,
          points: [
            { x: -214, z: 80 },
            { x: 214, z: 80 },
          ],
        },
      ],
    };
    let w = withRobot(createWorld(board), { x: 0, z: 40 });
    w = { ...w, vehicles: w.vehicles.map((v) => ({ ...v, drive: { ...v.drive!, speed: 10 } })) };
    let left = false;
    w = run(w, 3, (x) => {
      left ||= x.vehicles[0].drive!.away;
    });
    expect(left).toBe(true);
    expect(w.vehicles[0].drive!.away).toBe(false);
    expect(w.lanes.lanes[w.vehicles[0].drive!.lane].road).toBe(1);
  });

  it('with one road it comes back on the same road', () => {
    let w = withRobot(createWorld(straight([eastbound('car', 200)])), FAR);
    w = { ...w, vehicles: w.vehicles.map((v) => ({ ...v, drive: { ...v.drive!, speed: 10 } })) };
    w = run(w, 4);
    expect(w.vehicles[0].drive!.away).toBe(false);
    expect(w.lanes.lanes[w.vehicles[0].drive!.lane].road).toBe(0);
  });

  it('waits off the board while the entry is blocked', () => {
    // West end is a dead end, so the only way on is the westbound lane at x = 214.
    const board = {
      ...straight([eastbound('car', 209)]),
      paths: [
        {
          kind: 'road' as const,
          width: 10,
          points: [
            { x: -150, z: 0 },
            { x: 214, z: 0 },
          ],
        },
      ],
    };
    let w = withRobot(createWorld(board), { x: 206, z: -10 });
    w = { ...w, vehicles: w.vehicles.map((v) => ({ ...v, drive: { ...v.drive!, speed: 10 } })) };
    w = run(w, 3);
    expect(w.vehicles[0].status).toBe('intact');
    expect(w.vehicles[0].drive!.away).toBe(true);
    w = run(withRobot(w, FAR), 1);
    expect(w.vehicles[0].drive!.away).toBe(false);
  });

  it('same game, same traffic', () => {
    expect(run(createWorld(board1), 60)).toEqual(run(createWorld(board1), 60));
  });

  describe('board1 for five minutes', () => {
    const record = { overlaps: [] as string[], wrongExits: [] as string[], exits: 0, away: 0, longestStop: 0 };
    const stopped = new Map<number, number>();
    beforeAll(() => {
      let prev = createWorld(board1);
      let step = 0;
      run(prev, 300, (w) => {
        step++;
        w.vehicles.forEach((v, i) => {
          const d = v.drive;
          const was = prev.vehicles[i].drive;
          if (!d || !was) return;
          if (d.away && !was.away) record.away++;
          const still = !d.away && d.speed < 0.05 ? (stopped.get(i) ?? 0) + SIM_DT : 0;
          stopped.set(i, still);
          record.longestStop = Math.max(record.longestStop, still);
          const lane = w.lanes.lanes[d.lane];
          if (lane.kind === 'split' && d.lane !== was.lane) {
            record.exits++;
            if (lane.road === was.fromRoad) record.wrongExits.push(`vehicle ${i} at ${w.time.toFixed(1)} s`);
          }
        });
        if (step % 6 === 0) {
          const shown = w.vehicles.flatMap((v, i) =>
            v.status === 'intact' && !v.drive?.away ? [{ i, c: corners(board1.vehicles[i].kind, v.pose) }] : [],
          );
          for (let a = 0; a < shown.length; a++)
            for (let b = a + 1; b < shown.length; b++)
              if (overlap(shown[a].c, shown[b].c))
                record.overlaps.push(`${shown[a].i} × ${shown[b].i} at ${w.time.toFixed(1)} s`);
        }
        prev = w;
      });
    }, 60_000);

    it('never leaves the ring by the road it came from', () => {
      expect(record.exits).toBeGreaterThan(5);
      expect(record.wrongExits).toEqual([]);
    });

    it('no two vehicles overlap', () => {
      expect(record.overlaps.slice(0, 5)).toEqual([]);
    });

    it('traffic keeps flowing: nobody stands still for a minute', () => {
      expect(record.longestStop).toBeLessThan(60);
    });

    it('vehicles leave the board and come back', () => {
      expect(record.away).toBeGreaterThan(0);
    });
  });
});
