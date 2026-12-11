import type { BoardData } from '../boards/types';
import { pushOutOfRect } from './collision';
import type { Vec2 } from './math';
import { nextRandom } from './random';

/** Keep a spawned fighter this far (m) inside the board's edge, beyond its own radius. */
const EDGE_MARGIN = 10;
const TRIES = 64;

/**
 * A random spot for a fighter of `radius`: inside the board, clear of buildings and at least `minDistance`
 * from the robot's start, facing the start. The same seed gives the same spot. If no try meets the distance,
 * the farthest clear spot found is used.
 */
export function spawnPoint(
  board: BoardData,
  seed: number,
  radius: number,
  minDistance: number,
): { position: Vec2; yaw: number } {
  const start = board.robotStart.position;
  const m = radius + EDGE_MARGIN;
  const { minX, maxX, minZ, maxZ } = board.bounds;
  let rng = seed >>> 0;
  const draw = () => {
    const r = nextRandom(rng);
    rng = r.state;
    return r.value;
  };
  let best: Vec2 | null = null;
  let bestDist = -1;
  for (let i = 0; i < TRIES; i++) {
    const p = { x: minX + m + draw() * (maxX - minX - 2 * m), z: minZ + m + draw() * (maxZ - minZ - 2 * m) };
    if (board.buildings.some((b) => pushOutOfRect(p, radius, b) !== null)) continue;
    const d = Math.hypot(p.x - start.x, p.z - start.z);
    if (d >= minDistance) {
      best = p;
      break;
    }
    if (d > bestDist) {
      best = p;
      bestDist = d;
    }
  }
  const position = best ?? { x: maxX - m, z: maxZ - m };
  // yaw 0 faces −z, positive turns left: facing (dx, dz) is atan2(−dx, −dz).
  return { position, yaw: Math.atan2(-(start.x - position.x), -(start.z - position.z)) };
}
