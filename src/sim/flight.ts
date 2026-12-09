import type { Vec3 } from './math';
import { ROBOT } from './robot';

/** A thrown vehicle's flight: where and when it left the hand, and how fast. */
export interface Flight {
  /** Centre of the vehicle's underside at the throw. */
  from: Vec3;
  velocity: Vec3;
  /** Simulation time of the throw. */
  at: number;
}

/** Centre of the vehicle's underside at `time`: a plain ballistic arc (same gravity as the robot). */
export function flightPosition(f: Flight, time: number): Vec3 {
  const t = time - f.at;
  return {
    x: f.from.x + f.velocity.x * t,
    y: f.from.y + f.velocity.y * t - 0.5 * ROBOT.gravity * t * t,
    z: f.from.z + f.velocity.z * t,
  };
}
