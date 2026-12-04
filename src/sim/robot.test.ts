import { describe, expect, it } from 'vitest';
import type { Bounds, Rect } from '../boards/types';
import { SIM_DT } from './loop';
import { type Command, type RobotState, ROBOT, stepRobot } from './robot';

const wide: Bounds = { minX: -1000, maxX: 1000, minZ: -1000, maxZ: 1000 };
const idle: Command = { forward: 0, strafe: 0, run: false, yawDelta: 0, pitchDelta: 0 };

function start(): RobotState {
  return { position: { x: 0, z: 0 }, velocity: { x: 0, z: 0 }, yaw: 0, pitch: 0, stridePhase: 0 };
}

function run(state: RobotState, cmd: Partial<Command>, seconds: number, colliders: Rect[] = []): RobotState {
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
    const wall: Rect = { center: { x: 0, z: -10 }, width: 100, depth: 2 };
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
