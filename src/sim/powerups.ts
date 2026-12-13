import type { BoardData } from '../boards/types';
import { pushOutOfRect } from './collision';
import { type Fighter, FIGHTERS } from './fighters';
import type { Vec2 } from './math';
import { nextRandom } from './random';

// Power-up crates: they stand at random places, and the robot that walks into one gets a random boost for a while.
// All crates look the same, so the boost is a surprise. Monsters walk through them.

export type BoostKind = 'speed' | 'strength' | 'jump';

/** An active boost; it ends at simulation time `until`. */
export interface Boost {
  kind: BoostKind;
  until: number;
}

/** What a boost multiplies. */
export interface BoostEffect {
  /** Walking and running speed. */
  speed: number;
  /** Damage of a blow (not of a thrown vehicle). */
  damage: number;
  /** Gravity: half of it makes a jump twice as high, long and slow. */
  gravity: number;
}

const NO_BOOST: BoostEffect = { speed: 1, damage: 1, gravity: 1 };

export const BOOSTS: Record<BoostKind, BoostEffect> = {
  speed: { ...NO_BOOST, speed: 1.5 },
  strength: { ...NO_BOOST, damage: 2 },
  jump: { ...NO_BOOST, gravity: 0.5 },
};
const BOOST_KINDS = Object.keys(BOOSTS) as BoostKind[];

/** How long a boost lasts (s). */
export const BOOST_TIME = 20;

/** Size of a crate (m) and the time before a collected one appears elsewhere (s). */
export const CRATE = { radius: 2, height: 3, respawnTime: 20 } as const;

export interface Crate {
  /** Where it stands, or where it was collected. */
  position: Vec2;
  /** Simulation time a collected crate comes back; null = it is on the board. */
  respawnAt: number | null;
}

export interface Crates {
  list: Crate[];
  /** Random state for places and boosts (see random.ts). */
  rng: number;
}

/** Free ground kept around a crate, so that the robot can stand on its spot (m). */
const CLEARANCE = FIGHTERS.robot.body.radius + 1;
const TRIES = 64;
/** Makes the crates' random numbers differ from the enemy's place, which uses the same seed. */
const SEED_SALT = 0x9e3779b9;

const distance = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.z - b.z);

export const boostEffect = (f: Fighter): BoostEffect => (f.boost ? BOOSTS[f.boost.kind] : NO_BOOST);

/** The fighter without its boost once the time is up or the fighter is defeated. */
export function expireBoost(f: Fighter, time: number): Fighter {
  return f.boost && (time >= f.boost.until || f.defeatedAt !== null) ? { ...f, boost: null } : f;
}

/** Whether a crate may stand at `p`: on the board, off roads and water, clear of buildings and decorations. */
export function isFreeSpot(board: BoardData, p: Vec2): boolean {
  const { minX, maxX, minZ, maxZ } = board.bounds;
  if (p.x < minX + CLEARANCE || p.x > maxX - CLEARANCE || p.z < minZ + CLEARANCE || p.z > maxZ - CLEARANCE)
    return false;
  if (distance(p, board.roundabout.center) < board.roundabout.outerRadius + CRATE.radius) return false;
  return !(
    board.buildings.some((b) => pushOutOfRect(p, CLEARANCE, b) !== null) ||
    board.parkingLots.some((lot) => pushOutOfRect(p, CRATE.radius, lot) !== null) ||
    board.decorations.some((d) => distance(p, d.position) < CLEARANCE) ||
    board.paths.some((s) => s.kind === 'road' && distanceToLine(p, s.points) < s.width / 2 + CRATE.radius) ||
    board.areas.some(
      (a) =>
        a.kind === 'water' &&
        (isInside(p, a.polygon) || distanceToLine(p, [...a.polygon, a.polygon[0]]) < CRATE.radius),
    )
  );
}

/** The crates at the start of a fight; the same seed gives the same places. */
export function createCrates(board: BoardData, seed: number): Crates {
  let rng = (seed ^ SEED_SALT) >>> 0;
  const list: Crate[] = [];
  for (let i = 0; i < board.crates.count; i++) {
    const spot = drawSpot(board, rng, [board.robotStart.position, ...list.map((c) => c.position)]);
    rng = spot.rng;
    list.push({ position: spot.position, respawnAt: null });
  }
  return { list, rng };
}

/**
 * One step: collected crates come back when their time comes, and robots pick up the crates they touch
 * (only when `canCollect`).
 */
export function stepCrates(
  crates: Crates,
  fighters: Fighter[],
  board: BoardData,
  time: number,
  canCollect: boolean,
): { crates: Crates; fighters: Fighter[] } {
  const list = crates.list.slice();
  const after = fighters.slice();
  let { rng } = crates;
  const robots = fighters.flatMap((f, i) => (f.kind === 'robot' && f.defeatedAt === null ? [i] : []));

  list.forEach((crate, i) => {
    if (crate.respawnAt !== null) {
      if (time < crate.respawnAt) return;
      // Away from the robots, the other crates and the place it was collected at.
      const avoid = [...robots.map((r) => fighters[r].body.position), ...list.map((c) => c.position)];
      const spot = drawSpot(board, rng, avoid);
      rng = spot.rng;
      list[i] = { position: spot.position, respawnAt: null };
      return;
    }
    if (!canCollect) return;
    const taker = robots.find((r) => touches(fighters[r], crate));
    if (taker === undefined) return;
    const draw = nextRandom(rng);
    rng = draw.state;
    const kind = BOOST_KINDS[Math.floor(draw.value * BOOST_KINDS.length)];
    after[taker] = { ...after[taker], boost: { kind, until: time + BOOST_TIME } };
    list[i] = { ...crate, respawnAt: time + CRATE.respawnTime };
  });
  return { crates: { list, rng }, fighters: after };
}

function touches(f: Fighter, crate: Crate): boolean {
  const reach = FIGHTERS[f.kind].body.radius + CRATE.radius;
  return f.body.y < CRATE.height && distance(f.body.position, crate.position) < reach;
}

/** A random free spot at least `crates.minDistance` from every point of `avoid`, or the farthest one found. */
function drawSpot(board: BoardData, rng: number, avoid: Vec2[]): { position: Vec2; rng: number } {
  const { minX, maxX, minZ, maxZ } = board.bounds;
  const draw = () => {
    const r = nextRandom(rng);
    rng = r.state;
    return r.value;
  };
  let best = board.robotStart.position;
  let bestDistance = -1;
  for (let i = 0; i < TRIES && bestDistance < board.crates.minDistance; i++) {
    const p = { x: minX + draw() * (maxX - minX), z: minZ + draw() * (maxZ - minZ) };
    if (!isFreeSpot(board, p)) continue;
    const d = Math.min(...avoid.map((a) => distance(p, a)));
    if (d > bestDistance) {
      best = p;
      bestDistance = d;
    }
  }
  return { position: best, rng };
}

/** Distance from `p` to the nearest point of a polyline. */
function distanceToLine(p: Vec2, points: Vec2[]): number {
  let min = Infinity;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const dx = points[i].x - a.x;
    const dz = points[i].z - a.z;
    const len2 = dx * dx + dz * dz;
    const u = len2 > 0 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / len2)) : 0;
    min = Math.min(min, distance(p, { x: a.x + dx * u, z: a.z + dz * u }));
  }
  return min;
}

/** Whether `p` is inside a polygon (even–odd rule). */
function isInside(p: Vec2, polygon: Vec2[]): boolean {
  let inside = false;
  polygon.forEach((a, i) => {
    const b = polygon[(i + 1) % polygon.length];
    if (a.z > p.z !== b.z > p.z && p.x < a.x + ((p.z - a.z) / (b.z - a.z)) * (b.x - a.x)) inside = !inside;
  });
  return inside;
}
