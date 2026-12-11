import { describe, expect, it } from 'vitest';
import type { Bounds } from '../boards/types';
import { pushOutOfRect, type Solid } from './collision';
import { SIM_DT } from './loop';
import { type Command, type RobotState, ROBOT, stepRobot } from './robot';

const wide: Bounds = { minX: -1000, maxX: 1000, minZ: -1000, maxZ: 1000 };
const idle: Command = {
  forward: 0,
  strafe: 0,
  run: false,
  jump: false,
  grab: false,
  attack: false,
  yawDelta: 0,
  pitchDelta: 0,
};

function start(): RobotState {
  return {
    position: { x: 0, z: 0 },
    velocity: { x: 0, z: 0 },
    yaw: 0,
    pitch: 0,
    stridePhase: 0,
    y: 0,
    vy: 0,
    grounded: true,
    jumpHeld: false,
    landingSpeed: 0,
    sinceLanding: 10,
  };
}

function run(state: RobotState, cmd: Partial<Command>, seconds: number, colliders: Solid[] = []): RobotState {
  const c = { ...idle, ...cmd };
  const steps = Math.round(seconds / SIM_DT);
  for (let i = 0; i < steps; i++) state = stepRobot(state, c, SIM_DT, colliders, wide);
  return state;
}

const speed = (s: RobotState) => Math.hypot(s.velocity.x, s.velocity.z);

describe('stepRobot', () => {
  it('reaches walk speed 8 m/s forward (-z)', () => {
    const s = run(start(), { forward: 1 }, 2);
    expect(speed(s)).toBeCloseTo(ROBOT.walkSpeed, 2);
    expect(s.position.z).toBeLessThan(-13);
    expect(s.position.x).toBeCloseTo(0);
  });

  it('runs at 14 m/s with run=true', () => {
    expect(speed(run(start(), { forward: 1, run: true }, 2))).toBeCloseTo(ROBOT.runSpeed, 2);
  });

  it('diagonal input is not faster', () => {
    expect(speed(run(start(), { forward: 1, strafe: 1 }, 2))).toBeCloseTo(ROBOT.walkSpeed, 2);
  });

  it('strafe right moves +x at yaw 0', () => {
    expect(run(start(), { strafe: 1 }, 1).position.x).toBeGreaterThan(0);
  });

  it('stops within 0.5 s after release', () => {
    const moving = run(start(), { forward: 1 }, 2);
    expect(speed(run(moving, {}, 0.5))).toBeLessThan(0.01);
  });

  it('turns by yawDelta', () => {
    expect(stepRobot(start(), { ...idle, yawDelta: 0.3 }, SIM_DT, [], wide).yaw).toBeCloseTo(0.3);
  });

  it('clamps pitch to ±80°', () => {
    expect(stepRobot(start(), { ...idle, pitchDelta: 10 }, SIM_DT, [], wide).pitch).toBeCloseTo(ROBOT.maxPitch);
    expect(stepRobot(start(), { ...idle, pitchDelta: -10 }, SIM_DT, [], wide).pitch).toBeCloseTo(-ROBOT.maxPitch);
  });

  it('slides along a wall', () => {
    const wall: Solid = { center: { x: 0, z: -10 }, width: 100, depth: 2, height: 10 };
    const s = run(start(), { forward: 1, strafe: 1 }, 3, [wall]);
    expect(s.position.z).toBeGreaterThanOrEqual(-10 + 1 + ROBOT.radius - 1e-6);
    expect(s.position.x).toBeGreaterThan(5);
  });

  it('stride phase advances only when moving', () => {
    expect(run(start(), {}, 1).stridePhase).toBe(0);
    const s = run(start(), { forward: 1 }, 0.5);
    expect(s.stridePhase).toBeGreaterThan(0);
    expect(s.stridePhase).toBeLessThan(1);
  });

  it('does not mutate the input state', () => {
    const s0 = start();
    stepRobot(s0, { ...idle, forward: 1 }, SIM_DT, [], wide);
    expect(s0).toEqual(start());
  });
});

describe('jumping', () => {
  // Roof 8 m high spanning z −25…−5, x −10…10.
  const house: Solid = { center: { x: 0, z: -15 }, width: 20, depth: 20, height: 8 };

  /** Runs tick by tick and records every state. */
  function trace(state: RobotState, cmd: Partial<Command>, seconds: number, solids: Solid[] = []): RobotState[] {
    const c = { ...idle, ...cmd };
    const out = [state];
    for (let i = 0; i < Math.round(seconds / SIM_DT); i++)
      out.push(stepRobot(out[out.length - 1], c, SIM_DT, solids, wide));
    return out;
  }

  it('jump reaches about 11 m and lands back on the ground', () => {
    const states = trace(run(start(), { jump: true }, SIM_DT), {}, 2);
    const top = Math.max(...states.map((s) => s.y));
    expect(top).toBeGreaterThan(10.5);
    expect(top).toBeLessThan(11.5);
    const end = states[states.length - 1];
    expect(end.y).toBe(0);
    expect(end.grounded).toBe(true);
    expect(end.landingSpeed).toBeGreaterThan(ROBOT.jumpSpeed - 1);
    expect(end.landingSpeed).toBeLessThan(ROBOT.jumpSpeed + 1);
  });

  it('can reach roofs up to 10 m high', () => {
    expect(ROBOT.jumpSpeed ** 2 / (2 * ROBOT.gravity)).toBeGreaterThan(10.5);
  });

  it('holding jump does not bounce', () => {
    const states = trace(start(), { jump: true }, 4);
    let takeoffs = 0;
    for (let i = 1; i < states.length; i++) if (states[i - 1].grounded && !states[i].grounded) takeoffs++;
    expect(takeoffs).toBe(1);
  });

  it('cannot jump in the air', () => {
    const air = { ...start(), y: 20, vy: 0, grounded: false };
    const s = stepRobot(air, { ...idle, jump: true }, SIM_DT, [], wide);
    expect(s.vy).toBeLessThan(0);
  });

  it('lands on a roof', () => {
    const s0 = { ...start(), position: { x: 0, z: 10 }, velocity: { x: 0, z: -ROBOT.runSpeed } };
    const s = run(run(s0, { jump: true }, SIM_DT, [house]), {}, 3, [house]);
    expect(s.y).toBe(8);
    expect(s.grounded).toBe(true);
    expect(s.position.z).toBeLessThan(-5);
    expect(s.position.z).toBeGreaterThan(-25);
  });

  it('wall blocks without a jump', () => {
    const s = run(start(), { forward: 1, run: true }, 3, [house]);
    expect(s.y).toBe(0);
    expect(s.position.z).toBeGreaterThanOrEqual(-5 + ROBOT.radius - 1e-6);
  });

  it('too-tall wall blocks a jump', () => {
    const tower = { ...house, height: 30 };
    const s0 = { ...start(), position: { x: 0, z: 10 }, velocity: { x: 0, z: -ROBOT.runSpeed } };
    const s = run(run(s0, { forward: 1, run: true, jump: true }, SIM_DT, [tower]), { forward: 1, run: true }, 3, [
      tower,
    ]);
    expect(s.y).toBe(0);
    expect(s.position.z).toBeGreaterThanOrEqual(-5 + ROBOT.radius - 1e-6);
  });

  it('walks off a roof and falls beside it without snapping', () => {
    const onRoof = { ...start(), position: { x: 0, z: -15 }, y: 8 };
    const states = trace(onRoof, { forward: -1 }, 4, [house]);
    for (let i = 1; i < states.length; i++) {
      const step = Math.hypot(
        states[i].position.x - states[i - 1].position.x,
        states[i].position.z - states[i - 1].position.z,
      );
      expect(step).toBeLessThan(ROBOT.walkSpeed * SIM_DT + 1e-6);
    }
    const end = states[states.length - 1];
    expect(end.y).toBe(0);
    expect(end.grounded).toBe(true);
    expect(pushOutOfRect(end.position, ROBOT.radius - 1e-6, house)).toBeNull();
  });

  it('time since landing keeps counting in the air (camera dip ends smoothly on a quick re-jump)', () => {
    const justLanded = { ...start(), sinceLanding: 0.1, landingSpeed: 20 };
    const s = run(justLanded, { jump: true }, 0.1);
    expect(s.grounded).toBe(false);
    expect(s.sinceLanding).toBeCloseTo(0.2, 5);
  });

  it('stride does not advance in the air', () => {
    const air = { ...start(), y: 20, grounded: false, velocity: { x: 0, z: -8 } };
    expect(stepRobot(air, idle, SIM_DT, [], wide).stridePhase).toBe(0);
  });

  it('air control is weaker than on the ground', () => {
    const air = { ...start(), y: 20, grounded: false };
    const inAir = run(air, { strafe: 1 }, 0.1).velocity.x;
    const onGround = run(start(), { strafe: 1 }, 0.1).velocity.x;
    expect(inAir).toBeCloseTo(onGround * ROBOT.airControl, 5);
  });

  it('keeps horizontal speed in the air without input', () => {
    const air = { ...start(), y: 20, grounded: false, velocity: { x: 0, z: -10 } };
    expect(run(air, {}, 0.5).velocity.z).toBeCloseTo(-10, 5);
  });
});
