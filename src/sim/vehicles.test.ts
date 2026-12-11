import { describe, expect, it } from 'vitest';
import { board1 } from '../boards/board1';
import type { BoardData } from '../boards/types';
import { buildLanes } from './lanes';
import { SIM_DT } from './loop';
import type { Command } from './robot';
import {
  createVehicles,
  initialDrive,
  RESPAWN_CLEARANCE,
  stepVehicles,
  VEHICLE_TIMES,
  vehicleShown,
  vehicleVisibility,
  wreckVehicle,
  type VehicleState,
} from './vehicles';
import { createWorld, stepWorld, withPlayerBody } from './world';

const board: BoardData = {
  ...board1,
  paths: [],
  vehicles: [{ kind: 'car', position: { x: 0, z: 0 }, rotation: 0, color: '#ff0000' }],
};
const lanes = buildLanes(board);
const lanes1 = buildLanes(board1);
const fresh = () => createVehicles(board, lanes);
const robotAt = (x: number, z: number, y = 0) => [{ position: { x, z }, y, radius: 3 }];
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

describe('vehicles', () => {
  it('start intact', () => {
    expect(fresh()).toEqual([
      { status: 'intact', changedAt: -Infinity, pose: { position: { x: 0, z: 0 }, rotation: 0 }, drive: null },
    ]);
  });

  it('robot over the car wrecks it', () => {
    const v = stepVehicles(fresh(), board, lanes, robotAt(1, 2), 3);
    expect(v[0]).toMatchObject({ status: 'wrecked', changedAt: 3 });
  });

  it('robot touching the car side wrecks it', () => {
    // Car is 3.25 m wide: its side is at x = 1.625; robot radius 3.
    const v = stepVehicles(fresh(), board, lanes, robotAt(4.5, 0), 3);
    expect(v[0].status).toBe('wrecked');
  });

  it('robot 10 m away leaves it intact', () => {
    const v = stepVehicles(fresh(), board, lanes, robotAt(10, 0), 3);
    expect(v[0].status).toBe('intact');
  });

  it('robot with feet above the car roof leaves it intact', () => {
    const v = stepVehicles(fresh(), board, lanes, robotAt(0, 0, 3), 3);
    expect(v[0].status).toBe('intact');
  });

  it('falling onto a board1 car wrecks it', () => {
    const i = board1.vehicles.findIndex((v) => v.kind === 'car');
    const car = board1.vehicles[i];
    let w = createWorld(board1);
    w = withPlayerBody(w, { position: { ...car.position }, y: 15, grounded: false });
    w = stepWorld(w, IDLE, SIM_DT);
    expect(w.vehicles[i].status).toBe('intact');
    for (let k = 0; k < 60; k++) w = stepWorld(w, IDLE, SIM_DT);
    expect(w.vehicles[i].status).toBe('wrecked');
  });

  it('wrecking a wreck changes nothing', () => {
    const once = wreckVehicle(fresh(), 0, 2);
    const twice = wreckVehicle(once, 0, 4);
    expect(twice).toBe(once);
    expect(twice[0].changedAt).toBe(2);
  });

  it('respawns 10 s after wrecking when the robot is far', () => {
    const wrecked = wreckVehicle(fresh(), 0, 0);
    const far = robotAt(100, 0);
    expect(stepVehicles(wrecked, board, lanes, far, 9.9)[0].status).toBe('wrecked');
    expect(stepVehicles(wrecked, board, lanes, far, VEHICLE_TIMES.respawn)[0]).toMatchObject({
      status: 'intact',
      changedAt: 10,
    });
  });

  it('waits while the robot is within 30 m of the spawn spot', () => {
    const wrecked = wreckVehicle(fresh(), 0, 0);
    expect(stepVehicles(wrecked, board, lanes, robotAt(20, 0), 15)[0].status).toBe('wrecked');
    expect(stepVehicles(wrecked, board, lanes, robotAt(RESPAWN_CLEARANCE + 1, 0), 15)[0].status).toBe('intact');
  });

  it('visibility: solid, then fading between 5 s and 7 s, then gone', () => {
    const s: VehicleState = { ...fresh()[0], status: 'wrecked', changedAt: 0 };
    expect(vehicleVisibility(s, 4.9)).toBe(1);
    expect(vehicleVisibility(s, 6)).toBeCloseTo(0.5);
    expect(vehicleVisibility(s, 7)).toBe(0);
    expect(vehicleVisibility({ ...fresh()[0], changedAt: 0 }, 100)).toBe(1);
  });

  it('board1: the 7 vehicles on roads drive, parked ones do not', () => {
    const v = createVehicles(board1, lanes1);
    const driving = v.flatMap((s, i) => (s.drive ? [i] : []));
    expect(driving).toEqual([0, 1, 2, 12, 13, 14, 15]);
    const d = v[0].drive!;
    expect(d).toMatchObject({ speed: 0, prev: null, route: [], fromRoad: null, targetRoad: null, away: false });
    expect(lanes1.lanes[d.lane].kind).toBe('road');
    expect(v[0].drive!.rng).not.toBe(v[1].drive!.rng);
  });

  it("start pose is the board's", () => {
    createVehicles(board1, lanes1).forEach((s, i) => {
      expect(s.pose).toEqual({ position: board1.vehicles[i].position, rotation: board1.vehicles[i].rotation });
    });
  });

  it('stomping counts where the vehicle is now', () => {
    const moved = fresh().map((s) => ({ ...s, pose: { ...s.pose, position: { x: 50, z: 0 } } }));
    expect(stepVehicles(moved, board, lanes, robotAt(0, 0), 3)[0].status).toBe('intact');
    expect(stepVehicles(moved, board, lanes, robotAt(50, 0), 3)[0].status).toBe('wrecked');
  });

  it('a vehicle away is not stomped', () => {
    const away = createVehicles(board1, lanes1).map((s) => (s.drive ? { ...s, drive: { ...s.drive, away: true } } : s));
    const p = board1.vehicles[0].position;
    expect(stepVehicles(away, board1, lanes1, robotAt(p.x, p.z), 3)[0].status).toBe('intact');
  });

  it('vehicleShown: hidden when away or faded out', () => {
    const [s] = createVehicles(board1, lanes1);
    expect(vehicleShown(s, 0)).toBe(true);
    expect(vehicleShown({ ...s, drive: { ...s.drive!, away: true } }, 0)).toBe(false);
    expect(vehicleShown({ ...s, status: 'wrecked', changedAt: 0 }, 6)).toBe(true);
    expect(vehicleShown({ ...s, status: 'wrecked', changedAt: 0 }, 7)).toBe(false);
  });

  it('a driving vehicle respawns at its start, standing', () => {
    let v = createVehicles(board1, lanes1);
    v = v.map((s, i) =>
      i === 0
        ? {
            ...s,
            pose: { position: { x: 40, z: -52 }, rotation: 1 },
            drive: { ...s.drive!, s: s.drive!.s + 20, speed: 7 },
          }
        : s,
    );
    v = wreckVehicle(v, 0, 0);
    const after = stepVehicles(v, board1, lanes1, robotAt(19, 100), VEHICLE_TIMES.respawn)[0];
    expect(after.status).toBe('intact');
    expect(after.pose).toEqual({ position: board1.vehicles[0].position, rotation: board1.vehicles[0].rotation });
    expect(after.drive).toEqual(initialDrive(board1, lanes1, 0));
  });

  it('respawn waits while another vehicle stands on the spot', () => {
    let v = wreckVehicle(createVehicles(board1, lanes1), 0, 0);
    const spot = board1.vehicles[0].position;
    v = v.map((s, i) => (i === 1 ? { ...s, pose: { ...s.pose, position: { x: spot.x + 4, z: spot.z } } } : s));
    expect(stepVehicles(v, board1, lanes1, robotAt(19, 100), 10)[0].status).toBe('wrecked');
    v = v.map((s, i) => (i === 1 ? { ...s, pose: { ...s.pose, position: { x: spot.x + 40, z: spot.z } } } : s));
    expect(stepVehicles(v, board1, lanes1, robotAt(19, 100), 10)[0].status).toBe('intact');
  });

  it('robot does not stomp a held or thrown vehicle', () => {
    for (const status of ['held', 'thrown'] as const) {
      const v = fresh().map((s) => ({ ...s, status }));
      expect(stepVehicles(v, board, lanes, robotAt(0, 0), 3)[0].status).toBe(status);
    }
  });

  it('a held vehicle does not block a respawn spot', () => {
    let v = wreckVehicle(createVehicles(board1, lanes1), 0, 0);
    const spot = board1.vehicles[0].position;
    v = v.map((s, i) =>
      i === 1 ? { ...s, status: 'held', drive: null, pose: { ...s.pose, position: { x: spot.x + 4, z: spot.z } } } : s,
    );
    expect(stepVehicles(v, board1, lanes1, robotAt(19, 100), 10)[0].status).toBe('intact');
  });

  it('a truck respawns only when its whole length is free', () => {
    // Truck 12 faces east (−π/2); a truck parked 11 m behind its spot overlaps a 12 m truck there.
    const spot = board1.vehicles[12].position;
    let v = wreckVehicle(createVehicles(board1, lanes1), 12, 0);
    v = v.map((s, i) =>
      i === 13 ? { ...s, pose: { position: { x: spot.x - 11, z: spot.z }, rotation: -Math.PI / 2 } } : s,
    );
    expect(stepVehicles(v, board1, lanes1, robotAt(19, 100), 10)[12].status).toBe('wrecked');
  });
});
