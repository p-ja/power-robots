import { describe, expect, it } from 'vitest';
import { board1 } from '../boards/board1';
import { CAR, TRUCK } from '../boards/parking';
import type { BoardData, Vehicle } from '../boards/types';
import { SIM_DT } from './loop';
import type { Vec2 } from './math';
import type { Command } from './robot';
import { createWorld, stepWorld, type World } from './world';

const IDLE: Command = { forward: 0, strafe: 0, run: false, jump: false, yawDelta: 0, pitchDelta: 0 };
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
    paths: [{ kind: 'road', width: 10, points: [{ x: -214, z: 0 }, { x: 214, z: 0 }] }],
    roundabout: { center: { x: 0, z: 1000 }, outerRadius: 38, islandRadius: 28 },
    buildings: [],
    vehicles,
  };
}

function withRobot(w: World, at: Vec2): World {
  return { ...w, robot: { ...w.robot, position: { ...at }, velocity: { x: 0, z: 0 } } };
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
        if (v.drive) expect(angleDiff(v.pose.rotation, prev.vehicles[i].pose.rotation), `vehicle ${i}`).toBeLessThan(0.1);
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
