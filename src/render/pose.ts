import type { VehiclePose } from '../sim/vehicles';

/** Moves further than this between two sim steps = a jump (coming back on, respawn), not driving. */
const JUMP = 5;

/** Pose between two sim steps for smooth motion on screen; turns the short way round. */
export function lerpPose(a: VehiclePose, b: VehiclePose, alpha: number): VehiclePose {
  const dx = b.position.x - a.position.x;
  const dz = b.position.z - a.position.z;
  if (Math.hypot(dx, dz) > JUMP) return b;
  const turn = Math.atan2(Math.sin(b.rotation - a.rotation), Math.cos(b.rotation - a.rotation));
  const pose: VehiclePose = {
    position: { x: a.position.x + dx * alpha, z: a.position.z + dz * alpha },
    rotation: a.rotation + turn * alpha,
  };
  if (a.y !== undefined || b.y !== undefined) pose.y = (a.y ?? 0) + ((b.y ?? 0) - (a.y ?? 0)) * alpha;
  return pose;
}
