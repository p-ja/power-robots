/** A point or direction on the ground plane (x = right on the drawing, z = down on the drawing). */
export type Vec2 = { x: number; z: number };

/** Unit vector the robot faces for a given yaw. Yaw 0 faces -z (top of the drawing). */
export function forwardFromYaw(yaw: number): Vec2 {
  return { x: -Math.sin(yaw), z: -Math.cos(yaw) };
}

/** Unit vector to the robot's right for a given yaw. */
export function rightFromYaw(yaw: number): Vec2 {
  return { x: Math.cos(yaw), z: -Math.sin(yaw) };
}

export function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

/** A point or velocity in 3D (y = up). */
export type Vec3 = { x: number; y: number; z: number };
