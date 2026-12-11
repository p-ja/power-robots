import { describe, expect, it } from 'vitest';
import { board1 } from '../boards/board1';
import type { BoardData, Vehicle } from '../boards/types';
import { CARRY } from './carry';
import { SIM_DT } from './loop';
import { type Command, ROBOT } from './robot';
import { wreckVehicle } from './vehicles';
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

/** Flat empty board with the given parked vehicles; robot at the origin facing −z. */
function world(vehicles: Vehicle[], robotY = 0): World {
  const board: BoardData = { ...board1, paths: [], buildings: [], vehicles };
  const w = createWorld(board);
  return withPlayerBody(w, { position: { x: 0, z: 0 }, yaw: 0, pitch: 0, y: robotY });
}

function run(w: World, cmd: Command, seconds: number): World {
  const steps = Math.round(seconds / SIM_DT);
  for (let k = 0; k < steps; k++) w = stepWorld(w, cmd, SIM_DT);
  return w;
}

/** One step with the button down, then released. */
const press = (w: World) => stepWorld(stepWorld(w, GRAB, SIM_DT), IDLE, SIM_DT);

describe('carry', () => {
  it('grabs the car in front', () => {
    const w = press(world([car(0, -7)]));
    expect(w.vehicles[0].status).toBe('held');
    expect(w.vehicles[0].drive).toBeNull();
    expect(w.hand).toMatchObject({ phase: 'reaching', vehicle: 0 });
  });

  it('does not grab behind or too far; the empty reach ends', () => {
    for (const v of [car(0, 7), car(0, -16)]) {
      let w = press(world([v]));
      expect(w.vehicles[0].status).toBe('intact');
      expect(w.hand).toMatchObject({ phase: 'reaching', vehicle: null });
      w = run(w, IDLE, CARRY.emptyTime + 0.05);
      expect(w.hand.phase).toBe('idle');
    }
  });

  it('picks the nearest', () => {
    const w = press(world([car(-4, -12), car(4, -8)]));
    expect(w.hand.vehicle).toBe(1);
    expect(w.vehicles[0].status).toBe('intact');
  });

  it('does not grab a wreck', () => {
    const w0 = world([car(0, -7)]);
    const w = press({ ...w0, vehicles: wreckVehicle(w0.vehicles, 0, 0) });
    expect(w.hand.vehicle).toBeNull();
  });

  it('does not reach a car far below a roof', () => {
    const w = press(world([car(0, -7)], 10));
    expect(w.vehicles[0].status).toBe('intact');
  });

  it('a car is held after 0.4 s, a truck after 1 s', () => {
    let c = press(world([car(0, -7)]));
    c = run(c, IDLE, 0.3);
    expect(c.hand.phase).toBe('reaching');
    c = run(c, IDLE, 0.15);
    expect(c.hand.phase).toBe('holding');

    let t = press(world([truck(0, -10)]));
    t = run(t, IDLE, 0.9);
    expect(t.hand.phase).toBe('reaching');
    t = run(t, IDLE, 0.15);
    expect(t.hand.phase).toBe('holding');
  });

  it('pressing during the reach does nothing', () => {
    let w = press(world([car(0, -7)]));
    w = press(w);
    expect(w.vehicles[0].status).toBe('held');
    w = run(w, IDLE, 0.5);
    expect(w.hand.phase).toBe('holding');
  });

  it('holding the button does not throw; a fresh press does', () => {
    let w = run(world([car(0, -7)]), GRAB, 2);
    expect(w.hand.phase).toBe('holding');
    expect(w.vehicles[0].status).toBe('held');
    w = press(stepWorld(w, IDLE, SIM_DT));
    expect(w.vehicles[0].status).toBe('thrown');
    expect(w.hand.phase).toBe('idle');
    expect(w.hand.thrownAt).toBeGreaterThan(0);
  });

  it('the held vehicle moves with the robot', () => {
    let w = run(press(world([car(0, -7)])), IDLE, 0.5);
    w = run(w, { ...IDLE, forward: 1 }, 2);
    const v = w.vehicles[0].pose;
    const r = playerBody(w).position;
    expect(Math.hypot(v.position.x - r.x, v.position.z - r.z)).toBeLessThan(6);
    expect(v.y).toBeGreaterThan(5);
  });

  it('a robot carrying a truck is slower', () => {
    let w = run(press(world([truck(0, -10)])), IDLE, 1.2);
    w = run(w, { ...IDLE, forward: 1, run: true }, 3);
    expect(Math.hypot(playerBody(w).velocity.x, playerBody(w).velocity.z)).toBeCloseTo(
      ROBOT.runSpeed * CARRY.truckSpeed,
      1,
    );
  });
});
