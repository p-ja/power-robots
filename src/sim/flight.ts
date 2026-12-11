import { VEHICLE_SIZE, vehicleRect } from '../boards/parking';
import type { BoardData } from '../boards/types';
import { pushOutOfRect, type Solid } from './collision';
import { clamp, type Vec2, type Vec3 } from './math';
import { ROBOT } from './robot';
import { vehicleShown, type VehicleState, wreckVehicle } from './vehicles';

/** A thrown vehicle's flight: where and when it left the hand, and how fast. */
export interface Flight {
  /** Centre of the vehicle's underside at the throw. */
  from: Vec3;
  velocity: Vec3;
  /** Simulation time of the throw. */
  at: number;
  /** Fighter who threw it (index in `World.fighters`); it never hits its thrower. */
  by: number;
}

/** Health a thrown vehicle takes from a fighter it hits. */
export const THROW_DAMAGE = { car: 25, truck: 50 } as const;

/** A thrown vehicle that hit a fighter. */
export interface FlightHit {
  fighter: number;
  damage: number;
  /** Where the vehicle was when it hit (the fighter is pushed away from here). */
  from: Vec2;
}

/** What a thrown vehicle can hit besides the board: fighters' circles, from the feet up to `height`. */
export interface FlightTarget {
  position: Vec2;
  y: number;
  radius: number;
  height: number;
  /** Defeated fighters are not hit. */
  alive: boolean;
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

/**
 * Moves thrown vehicles along their arcs; one that hits the ground, a building, the board edge, a vehicle or
 * a fighter is wrecked there, and so is the vehicle it hit. Fighters hit are listed in `hits`.
 */
export function stepFlights(
  vehicles: VehicleState[],
  board: BoardData,
  solids: Solid[],
  time: number,
  targets: FlightTarget[] = [],
): { vehicles: VehicleState[]; hits: FlightHit[] } {
  let next = vehicles;
  const hits: FlightHit[] = [];
  vehicles.forEach((s, i) => {
    if (s.status !== 'thrown' || !s.flight) return;
    const size = VEHICLE_SIZE[board.vehicles[i].kind];
    const radius = size.width / 2;
    const p = flightPosition(s.flight, time);
    let at: Vec2 = { x: p.x, z: p.z };
    let y = p.y;
    let hit = y <= 0;
    const { minX, maxX, minZ, maxZ } = board.bounds;
    if (at.x < minX || at.x > maxX || at.z < minZ || at.z > maxZ) {
      hit = true;
      at = { x: clamp(at.x, minX, maxX), z: clamp(at.z, minZ, maxZ) };
    }
    for (const b of solids) {
      if (y >= b.height) continue;
      const push = pushOutOfRect(at, radius, b);
      if (push === null) continue;
      hit = true;
      // Above the roof a step ago: came down onto it. Otherwise it hit a wall: stay on the near side.
      if ((s.pose.y ?? 0) >= b.height) y = b.height;
      else at = { x: at.x + push.x, z: at.z + push.z };
    }
    const struck = vehicles.flatMap((o, j) =>
      j !== i &&
      o.status === 'intact' &&
      vehicleShown(o, time) &&
      y < VEHICLE_SIZE[board.vehicles[j].kind].height &&
      pushOutOfRect(at, radius, vehicleRect({ ...board.vehicles[j], ...o.pose })) !== null
        ? [j]
        : [],
    );
    if (struck.length > 0) hit = true;
    targets.forEach((t, k) => {
      if (k === s.flight!.by || !t.alive) return;
      if (y > t.y + t.height || y + size.height < t.y) return;
      if (Math.hypot(at.x - t.position.x, at.z - t.position.z) > t.radius + radius) return;
      hit = true;
      hits.push({ fighter: k, damage: THROW_DAMAGE[board.vehicles[i].kind], from: { ...at } });
    });
    if (next === vehicles) next = vehicles.slice();
    const pose = { ...s.pose, position: at, y: Math.max(0, y) };
    if (!hit) {
      next[i] = { ...s, pose };
      return;
    }
    const { flight: _, ...rest } = s;
    next[i] = { ...rest, pose };
    next = wreckVehicle(next, i, time);
    for (const j of struck) next = wreckVehicle(next, j, time);
  });
  return { vehicles: next, hits };
}
