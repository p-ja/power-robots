import type { HelicopterRoute } from '../boards/types';

export interface HelicopterPose {
  position: { x: number; y: number; z: number };
  /** Same convention as the robot: yaw 0 faces −z. */
  yaw: number;
}

/** Position on the elliptic loop at time t (seconds), facing the direction of flight. */
export function helicopterPose(route: HelicopterRoute, t: number): HelicopterPose {
  const theta = route.phase + (2 * Math.PI * t) / route.period;
  const x = route.center.x + route.radiusX * Math.cos(theta);
  const z = route.center.z + route.radiusZ * Math.sin(theta);
  // Tangent of the ellipse for increasing θ.
  const dx = -route.radiusX * Math.sin(theta);
  const dz = route.radiusZ * Math.cos(theta);
  return { position: { x, y: route.altitude, z }, yaw: Math.atan2(-dx, -dz) };
}
