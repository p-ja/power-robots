import type { Bounds, Rect } from '../boards/types';
import type { Vec2 } from './math';

const MAX_ITERATIONS = 4;

/**
 * Shortest push that moves a circle out of a (possibly rotated) rectangle,
 * or null when they do not overlap. Touching counts as not overlapping.
 */
export function pushOutOfRect(pos: Vec2, radius: number, rect: Rect): Vec2 | null {
  const c = Math.cos(rect.rotation ?? 0);
  const s = Math.sin(rect.rotation ?? 0);
  const dx = pos.x - rect.center.x;
  const dz = pos.z - rect.center.z;
  // World → rect-local (inverse of the Three.js Y rotation).
  const lx = dx * c - dz * s;
  const lz = dx * s + dz * c;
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
