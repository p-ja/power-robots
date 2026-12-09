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

/** Moves thrown vehicles along their arcs; one that hits the ground, a building, the board edge or a vehicle is wrecked there, and so is the vehicle it hit. */
export function stepFlights(vehicles: VehicleState[], board: BoardData, solids: Solid[], time: number): VehicleState[] {
  let next = vehicles;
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
  return next;
}
