import type { Bounds, Rect } from '../boards/types';
import { resolveCollisions } from './collision';
import { clamp, forwardFromYaw, rightFromYaw, type Vec2 } from './math';

/** One tick of player intent. The same shape will later arrive over the network. */
export interface Command {
  forward: number; // −1…1
  strafe: number; // −1…1, + = right
  run: boolean;
  yawDelta: number; // radians, + = turn left
  pitchDelta: number; // radians, + = look up
}

export interface RobotState {
  position: Vec2;
  velocity: Vec2;
  yaw: number;
  pitch: number;
  /** 0…1, advances with distance walked; drives head bob and arm swing. */
  stridePhase: number;
}

export const ROBOT = {
  radius: 3,
  height: 12,
  eyeHeight: 11,
  walkSpeed: 8,
  runSpeed: 14,
  accel: 20,
  decel: 25,
  maxPitch: 1.396, // ±80°
  strideLength: 8, // metres per full stride cycle (two steps)
} as const;

export function stepRobot(state: RobotState, cmd: Command, dt: number, colliders: Rect[], bounds: Bounds): RobotState {
  const yaw = state.yaw + cmd.yawDelta;
  const pitch = clamp(state.pitch + cmd.pitchDelta, -ROBOT.maxPitch, ROBOT.maxPitch);

  // Target velocity from input, normalised so diagonals are not faster.
  const f = clamp(cmd.forward, -1, 1);
  const s = clamp(cmd.strafe, -1, 1);
  const fwd = forwardFromYaw(yaw);
  const right = rightFromYaw(yaw);
  let tx = fwd.x * f + right.x * s;
  let tz = fwd.z * f + right.z * s;
  const tlen = Math.hypot(tx, tz);
  const hasInput = tlen > 1e-6;
  if (hasInput) {
    const top = cmd.run ? ROBOT.runSpeed : ROBOT.walkSpeed;
    const scale = (top * Math.min(1, tlen)) / tlen;
    tx *= scale;
    tz *= scale;
  }

  // Move current velocity towards the target at a limited rate (mass feel).
  let vx = state.velocity.x;
  let vz = state.velocity.z;
  const dvx = tx - vx;
  const dvz = tz - vz;
  const dvLen = Math.hypot(dvx, dvz);
  const maxChange = (hasInput ? ROBOT.accel : ROBOT.decel) * dt;
  if (dvLen <= maxChange) {
    vx = tx;
    vz = tz;
  } else {
    vx += (dvx / dvLen) * maxChange;
    vz += (dvz / dvLen) * maxChange;
  }

  const moved = { x: state.position.x + vx * dt, z: state.position.z + vz * dt };
  const { pos, normals } = resolveCollisions(moved, ROBOT.radius, colliders, bounds);

  // Slide: drop the part of the velocity that points into what we hit.
  for (const n of normals) {
    const into = vx * n.x + vz * n.z;
    if (into < 0) {
      vx -= n.x * into;
      vz -= n.z * into;
    }
  }

  const travelled = Math.hypot(pos.x - state.position.x, pos.z - state.position.z);
  const stridePhase = (state.stridePhase + travelled / ROBOT.strideLength) % 1;

  return { position: pos, velocity: { x: vx, z: vz }, yaw, pitch, stridePhase };
}
