import { describe, expect, it } from 'vitest';
import { board1 } from '../boards/board1';
import type { BoardData, Building, Vehicle } from '../boards/types';
import { type Flight, flightPosition } from './flight';
import { SIM_DT } from './loop';
import type { Command } from './robot';
import type { VehicleState } from './vehicles';
import { createWorld, playerBody, stepWorld, withPlayerBody, type World } from './world';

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
const GRAB: Command = { ...IDLE, grab: true };

const car = (x: number, z: number): Vehicle => ({ kind: 'car', position: { x, z }, rotation: 0, color: '#f00' });
const truck = (x: number, z: number): Vehicle => ({ kind: 'truck', position: { x, z }, rotation: 0, color: '#00f' });
const wall = (centerZ: number, depth: number): Building => ({
  center: { x: 0, z: centerZ },
  width: 60,
  depth,
  height: 10,
  color: '#ccc',
  roof: 'plain',
});

/** Flat board with the given parked vehicles; robot at (x, 0) facing `yaw`. */
function world(vehicles: Vehicle[], x = 0, yaw = 0): World {
  const board: BoardData = { ...board1, paths: [], buildings: [], vehicles };
  const w = createWorld(board);
  return withPlayerBody(w, { position: { x, z: 0 }, yaw, pitch: 0 });
}

function run(w: World, cmd: Command, seconds: number): World {
  const steps = Math.round(seconds / SIM_DT);
  for (let k = 0; k < steps; k++) w = stepWorld(w, cmd, SIM_DT);
  return w;
}

const press = (w: World) => stepWorld(stepWorld(w, GRAB, SIM_DT), IDLE, SIM_DT);

/** Grabs the vehicle in front and waits until it is in the hand. */
const grabbed = (w: World) => run(press(w), IDLE, 1.1);

/** Throws what the robot holds, looking at `pitch`, and lets it fly for 3 s. */
const thrown = (w: World, pitch = 0) => run(press(withPlayerBody(w, { pitch })), IDLE, 3);

const distFromRobot = (w: World, v: VehicleState) =>
  Math.hypot(v.pose.position.x - playerBody(w).position.x, v.pose.position.z - playerBody(w).position.z);

describe('flightPosition', () => {
  const f: Flight = { from: { x: 1, y: 8, z: 2 }, velocity: { x: 10, y: 15, z: -5 }, at: 3, by: 0 };

  it('starts at the throw point', () => {
    expect(flightPosition(f, 3)).toEqual({ x: 1, y: 8, z: 2 });
  });

  it('follows an arc under gravity (30 m/s²)', () => {
    const p = flightPosition(f, 4);
    expect(p.x).toBeCloseTo(11);
    expect(p.y).toBeCloseTo(8 + 15 - 15);
    expect(p.z).toBeCloseTo(-3);
  });
});

describe('thrown vehicles', () => {
  it('a thrown car lands about 40 m away, on the ground', () => {
    const w = thrown(grabbed(world([car(0, -7)])));
    const v = w.vehicles[0];
    expect(v.status).toBe('wrecked');
    expect(v.flight).toBeUndefined();
    expect(v.pose.y ?? 0).toBe(0);
    expect(distFromRobot(w, v)).toBeGreaterThan(35);
    expect(distFromRobot(w, v)).toBeLessThan(45);
  });

  it('a thrown truck lands 13–22 m away', () => {
    const w = thrown(grabbed(world([truck(0, -10)])));
    expect(w.vehicles[0].status).toBe('wrecked');
    expect(distFromRobot(w, w.vehicles[0])).toBeGreaterThan(13);
    expect(distFromRobot(w, w.vehicles[0])).toBeLessThan(22);
  });

  it('looking up throws farther, looking down nearer', () => {
    const held = grabbed(world([car(0, -7)]));
    const level = distFromRobot(thrown(held), thrown(held).vehicles[0]);
    const up = thrown(held, 0.3);
    const down = thrown(held, -0.3);
    expect(distFromRobot(up, up.vehicles[0])).toBeGreaterThan(level);
    expect(distFromRobot(down, down.vehicles[0])).toBeLessThan(level);
  });

  it('hits a car on the way: both are wrecked', () => {
    const landed = thrown(grabbed(world([car(0, -7)]))).vehicles[0].pose.position;
    const w = thrown(grabbed(world([car(0, -7), car(landed.x, landed.z + 3)])));
    expect(w.vehicles[1].status).toBe('wrecked');
    expect(w.vehicles[0].status).toBe('wrecked');
    expect(w.vehicles[0].pose.position.z).toBeGreaterThan(landed.z + 1);
  });

  it('flies over a car when high enough', () => {
    const w = thrown(grabbed(world([car(0, -7), car(3, -14)])));
    expect(w.vehicles[1].status).toBe('intact');
  });

  it('hits a building wall at height', () => {
    const held = grabbed(world([car(0, -7)]));
    const w = thrown({ ...held, colliders: [wall(-25, 10)] });
    const v = w.vehicles[0];
    expect(v.status).toBe('wrecked');
    expect(v.pose.position.z).toBeGreaterThan(-20);
    expect(v.pose.position.z).toBeLessThan(-17);
    expect(v.pose.y).toBeGreaterThan(0);
    expect(v.pose.y).toBeLessThan(10);
  });

  it('comes down onto a low roof and lies there', () => {
    const held = grabbed(world([car(0, -7)]));
    const low = { ...wall(-45, 20), height: 4 };
    const w = thrown({ ...held, colliders: [low] });
    expect(w.vehicles[0].status).toBe('wrecked');
    expect(w.vehicles[0].pose.y).toBe(4);
    expect(w.vehicles[0].pose.position.z).toBeLessThan(-35);
  });

  it('a robot right at a wall throws into it: the wreck stays on its side', () => {
    const held = grabbed(world([car(0, -7)]));
    const w = thrown({ ...held, colliders: [wall(-9.5, 10)] });
    expect(w.vehicles[0].status).toBe('wrecked');
    expect(w.vehicles[0].pose.position.z).toBeGreaterThan(-4.5);
  });

  it('a throw downwards lands near the robot and stays a wreck', () => {
    const w = thrown(grabbed(world([car(0, -7)])), -1.396);
    const v = w.vehicles[0];
    expect(v.status).toBe('wrecked');
    expect(distFromRobot(w, v)).toBeLessThan(20);
    const later = run(w, IDLE, 1);
    expect(later.vehicles[0]).toEqual({ ...v });
  });

  it('a throw off the board ends at its edge', () => {
    const maxX = board1.bounds.maxX;
    const w = thrown(grabbed(world([car(maxX - 3, 0)], maxX - 10, -Math.PI / 2)));
    const v = w.vehicles[0];
    expect(v.status).toBe('wrecked');
    expect(v.pose.position.x).toBeLessThanOrEqual(maxX);
    expect(v.pose.position.x).toBeGreaterThan(maxX - 5);
  });

  it('a thrown wreck respawns at its board spot', () => {
    const w = thrown(grabbed(world([car(0, -7)])));
    const away = run(withPlayerBody(w, { position: { x: 150, z: 100 } }), IDLE, 10);
    expect(away.vehicles[0]).toMatchObject({ status: 'intact', pose: { position: { x: 0, z: -7 }, rotation: 0 } });
    expect(away.vehicles[0].pose.y).toBeUndefined();
    expect(away.vehicles[0].flight).toBeUndefined();
  });
});
