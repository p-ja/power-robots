import { describe, expect, it } from 'vitest';
import { board1 } from '../boards/board1';
import type { BoardData } from '../boards/types';
import { SIM_DT } from './loop';
import type { Command } from './robot';
import {
  createVehicles,
  RESPAWN_CLEARANCE,
  stepVehicles,
  VEHICLE_TIMES,
  vehicleVisibility,
  wreckVehicle,
  type VehicleState,
} from './vehicles';
import { createWorld, stepWorld } from './world';

const board: BoardData = {
  ...board1,
  vehicles: [{ kind: 'car', position: { x: 0, z: 0 }, rotation: 0, color: '#ff0000' }],
};
const robotAt = (x: number, z: number, y = 0) => [{ position: { x, z }, y, radius: 3 }];
const IDLE: Command = { forward: 0, strafe: 0, run: false, jump: false, yawDelta: 0, pitchDelta: 0 };

describe('vehicles', () => {
  it('start intact', () => {
    expect(createVehicles(board)).toEqual([{ status: 'intact', changedAt: -Infinity }]);
  });

  it('robot over the car wrecks it', () => {
    const v = stepVehicles(createVehicles(board), board, robotAt(1, 2), 3);
    expect(v[0]).toEqual({ status: 'wrecked', changedAt: 3 });
  });

  it('robot touching the car side wrecks it', () => {
    // Car is 3.25 m wide: its side is at x = 1.625; robot radius 3.
    const v = stepVehicles(createVehicles(board), board, robotAt(4.5, 0), 3);
    expect(v[0].status).toBe('wrecked');
  });

  it('robot 10 m away leaves it intact', () => {
    const v = stepVehicles(createVehicles(board), board, robotAt(10, 0), 3);
    expect(v[0].status).toBe('intact');
  });

  it('robot with feet above the car roof leaves it intact', () => {
    const v = stepVehicles(createVehicles(board), board, robotAt(0, 0, 3), 3);
    expect(v[0].status).toBe('intact');
  });

  it('falling onto a board1 car wrecks it', () => {
    const i = board1.vehicles.findIndex((v) => v.kind === 'car');
    const car = board1.vehicles[i];
    let w = createWorld(board1);
    w = { ...w, robot: { ...w.robot, position: { ...car.position }, y: 15, grounded: false } };
    w = stepWorld(w, IDLE, SIM_DT);
    expect(w.vehicles[i].status).toBe('intact');
    for (let k = 0; k < 60; k++) w = stepWorld(w, IDLE, SIM_DT);
    expect(w.vehicles[i].status).toBe('wrecked');
  });

  it('wrecking a wreck changes nothing', () => {
    const once = wreckVehicle(createVehicles(board), 0, 2);
    const twice = wreckVehicle(once, 0, 4);
    expect(twice).toBe(once);
    expect(twice[0].changedAt).toBe(2);
  });

  it('respawns 10 s after wrecking when the robot is far', () => {
    const wrecked = wreckVehicle(createVehicles(board), 0, 0);
    const far = robotAt(100, 0);
    expect(stepVehicles(wrecked, board, far, 9.9)[0].status).toBe('wrecked');
    expect(stepVehicles(wrecked, board, far, VEHICLE_TIMES.respawn)[0]).toEqual({ status: 'intact', changedAt: 10 });
  });

  it('waits while the robot is within 30 m of the spawn spot', () => {
    const wrecked = wreckVehicle(createVehicles(board), 0, 0);
    expect(stepVehicles(wrecked, board, robotAt(20, 0), 15)[0].status).toBe('wrecked');
    expect(stepVehicles(wrecked, board, robotAt(RESPAWN_CLEARANCE + 1, 0), 15)[0].status).toBe('intact');
  });

  it('visibility: solid, then fading between 5 s and 7 s, then gone', () => {
    const s: VehicleState = { status: 'wrecked', changedAt: 0 };
    expect(vehicleVisibility(s, 4.9)).toBe(1);
    expect(vehicleVisibility(s, 6)).toBeCloseTo(0.5);
    expect(vehicleVisibility(s, 7)).toBe(0);
    expect(vehicleVisibility({ status: 'intact', changedAt: 0 }, 100)).toBe(1);
  });
});
