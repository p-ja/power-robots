import type { Bounds, Rect } from '../boards/types';
import type { Vec2 } from './math';

const MAX_ITERATIONS = 4;

/** A footprint with a flat roof: a wall below the roof, a floor on top of it. */
export interface Solid extends Rect {
  height: number;
}

/** Feet this close to a roof (or above it) count as standing on it. */
export const STEP_EPS = 0.01;

/** World → rect-local (inverse of the Three.js Y rotation). */
export function toLocal(pos: Vec2, rect: Rect): Vec2 {
  const c = Math.cos(rect.rotation ?? 0);
  const s = Math.sin(rect.rotation ?? 0);
  const dx = pos.x - rect.center.x;
  const dz = pos.z - rect.center.z;
  return { x: dx * c - dz * s, z: dx * s + dz * c };
}

/** Solids whose roof is above the feet; only these block horizontal movement. */
export function wallsAt(solids: Solid[], feetY: number): Solid[] {
  return solids.filter((b) => b.height > feetY + STEP_EPS);
}

/**
 * Height of the highest roof that is not above the feet and that a circle of `radius` around `pos`
 * overlaps (radius 0 = just the point); 0 = the ground.
 */
export function floorUnder(pos: Vec2, feetY: number, solids: Solid[], radius = 0): number {
  let floor = 0;
  for (const b of solids) {
    if (b.height > feetY + STEP_EPS || b.height <= floor) continue;
    const l = toLocal(pos, b);
    const ex = Math.abs(l.x) - b.width / 2;
    const ez = Math.abs(l.z) - b.depth / 2;
    const inside = ex <= 0 && ez <= 0;
    if (inside || Math.hypot(Math.max(ex, 0), Math.max(ez, 0)) < radius) floor = b.height;
  }
  return floor;
}

/**
 * Shortest push that moves a circle out of a (possibly rotated) rectangle,
 * or null when they do not overlap. Touching counts as not overlapping.
 */
export function pushOutOfRect(pos: Vec2, radius: number, rect: Rect): Vec2 | null {
  const c = Math.cos(rect.rotation ?? 0);
  const s = Math.sin(rect.rotation ?? 0);
  const { x: lx, z: lz } = toLocal(pos, rect);
  const hx = rect.width / 2;
  const hz = rect.depth / 2;

  let px: number;
  let pz: number;
  if (Math.abs(lx) < hx && Math.abs(lz) < hz) {
    // Centre inside: leave through the nearest face.
    const penX = hx - Math.abs(lx);
    const penZ = hz - Math.abs(lz);
    if (penX <= penZ) {
      px = (lx >= 0 ? 1 : -1) * (penX + radius);
      pz = 0;
    } else {
      px = 0;
      pz = (lz >= 0 ? 1 : -1) * (penZ + radius);
    }
  } else {
    const ex = lx - Math.max(-hx, Math.min(hx, lx));
    const ez = lz - Math.max(-hz, Math.min(hz, lz));
    const dist = Math.hypot(ex, ez);
    if (dist >= radius) return null;
    px = (ex / dist) * (radius - dist);
    pz = (ez / dist) * (radius - dist);
  }
  // Rect-local → world.
  return { x: px * c + pz * s, z: -px * s + pz * c };
}

/** Moves a circle out of all rects (a few passes, for corners) and keeps it inside the bounds. */
export function resolveCollisions(
  pos: Vec2,
  radius: number,
  rects: Rect[],
  bounds: Bounds,
): { pos: Vec2; normals: Vec2[] } {
  const p = { ...pos };
  const normals: Vec2[] = [];
  for (let i = 0; i < MAX_ITERATIONS; i++) {
    let moved = false;
    for (const r of rects) {
      const push = pushOutOfRect(p, radius, r);
      if (!push) continue;
      p.x += push.x;
      p.z += push.z;
      const len = Math.hypot(push.x, push.z);
      if (len > 0) normals.push({ x: push.x / len, z: push.z / len });
      moved = true;
    }
    if (!moved) break;
  }
  const minX = bounds.minX + radius;
  const maxX = bounds.maxX - radius;
  const minZ = bounds.minZ + radius;
  const maxZ = bounds.maxZ - radius;
  if (p.x < minX) {
    p.x = minX;
    normals.push({ x: 1, z: 0 });
  } else if (p.x > maxX) {
    p.x = maxX;
    normals.push({ x: -1, z: 0 });
  }
  if (p.z < minZ) {
    p.z = minZ;
    normals.push({ x: 0, z: 1 });
  } else if (p.z > maxZ) {
    p.z = maxZ;
    normals.push({ x: 0, z: -1 });
  }
  return { pos: p, normals };
}
