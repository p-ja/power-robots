import type { Bounds } from '../boards/types';
import { floorUnder, resolveCollisions, type Solid, wallsAt } from './collision';
import { clamp, forwardFromYaw, rightFromYaw, type Vec2 } from './math';

/** One tick of player intent. The same shape will later arrive over the network. */
export interface Command {
  forward: number; // −1…1
  strafe: number; // −1…1, + = right
  run: boolean;
  jump: boolean; // held; a jump starts only on a fresh press
  grab: boolean; // held; a grab or a throw starts only on a fresh press
  attack: boolean; // held; a blow starts only on a fresh press
  beam?: boolean; // like `attack`, for fighters that can shoot (`FighterSpec.beam`)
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
  /** Height of the feet above the ground (0 = ground, a roof's height when standing on it). */
  y: number;
  vy: number;
  grounded: boolean;
  /** Whether `jump` was held in the previous step (so holding it does not bounce). */
  jumpHeld: boolean;
  /** Falling speed at the last landing, m/s (drives the camera dip). */
  landingSpeed: number;
  /** Seconds since the last landing (keeps counting in the air, so the camera dip ends smoothly). */
  sinceLanding: number;
}

/** How a body moves: size, speeds, jump. */
export interface BodySpec {
  radius: number;
  height: number;
  eyeHeight: number;
  walkSpeed: number;
  runSpeed: number;
  accel: number;
  decel: number;
  maxPitch: number;
  strideLength: number;
  gravity: number;
  jumpSpeed: number;
  airControl: number;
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
  gravity: 30,
  jumpSpeed: Math.sqrt(2 * 30 * 11), // apex about 11 m: every board1 roof (max 10 m) is reachable
  airControl: 0.3, // share of ground acceleration available in the air
} as const satisfies BodySpec;

/** `speedScale` slows walking and running (e.g. while carrying a truck). */
export function stepRobot(
  state: RobotState,
  cmd: Command,
  dt: number,
  solids: Solid[],
  bounds: Bounds,
  speedScale = 1,
  spec: BodySpec = ROBOT,
): RobotState {
  const yaw = state.yaw + cmd.yawDelta;
  const pitch = clamp(state.pitch + cmd.pitchDelta, -spec.maxPitch, spec.maxPitch);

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
    const top = (cmd.run ? spec.runSpeed : spec.walkSpeed) * speedScale;
    const scale = (top * Math.min(1, tlen)) / tlen;
    tx *= scale;
    tz *= scale;
  }

  // Move current velocity towards the target at a limited rate (mass feel).
  // In the air: weaker steering, and no braking without input (momentum carries the jump).
  let vx = state.velocity.x;
  let vz = state.velocity.z;
  const dvx = tx - vx;
  const dvz = tz - vz;
  const dvLen = Math.hypot(dvx, dvz);
  const rate = state.grounded ? (hasInput ? spec.accel : spec.decel) : hasInput ? spec.accel * spec.airControl : 0;
  const maxChange = rate * dt;
  if (dvLen <= maxChange) {
    vx = tx;
    vz = tz;
  } else {
    vx += (dvx / dvLen) * maxChange;
    vz += (dvz / dvLen) * maxChange;
  }

  const moved = { x: state.position.x + vx * dt, z: state.position.z + vz * dt };
  const { pos, normals } = resolveCollisions(moved, spec.radius, wallsAt(solids, state.y), bounds);

  // Slide: drop the part of the velocity that points into what we hit.
  for (const n of normals) {
    const into = vx * n.x + vz * n.z;
    if (into < 0) {
      vx -= n.x * into;
      vz -= n.z * into;
    }
  }

  // Vertical: jump from the floor, fall when the floor is lower than the feet, land on the floor.
  let { y, vy, grounded, landingSpeed, sinceLanding } = state;
  const floor = floorUnder(pos, y, solids, spec.radius);
  if (grounded && cmd.jump && !state.jumpHeld) {
    vy = spec.jumpSpeed;
    grounded = false;
  } else if (grounded && floor < y) {
    grounded = false; // walked off a roof
  }
  if (!grounded) {
    vy -= spec.gravity * dt;
    y += vy * dt;
    if (y <= floor) {
      y = floor;
      landingSpeed = -vy;
      vy = 0;
      grounded = true;
      sinceLanding = 0;
    } else {
      sinceLanding += dt;
    }
  } else {
    sinceLanding += dt;
  }

  const travelled = grounded ? Math.hypot(pos.x - state.position.x, pos.z - state.position.z) : 0;
  const stridePhase = (state.stridePhase + travelled / spec.strideLength) % 1;

  return {
    position: pos,
    velocity: { x: vx, z: vz },
    yaw,
    pitch,
    stridePhase,
    y,
    vy,
    grounded,
    jumpHeld: cmd.jump,
    landingSpeed,
    sinceLanding,
  };
}
