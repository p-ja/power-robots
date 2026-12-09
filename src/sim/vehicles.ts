import { VEHICLE_SIZE, vehicleRect } from '../boards/parking';
import type { BoardData } from '../boards/types';
import { pushOutOfRect } from './collision';
import type { Flight } from './flight';
import { type LaneGraph, locate } from './lanes';
import type { Vec2 } from './math';

/** `held`: in a robot's hand; `thrown`: flying (see `flight`). */
export type VehicleStatus = 'intact' | 'held' | 'thrown' | 'wrecked';

export interface VehiclePose {
  position: Vec2;
  /** Yaw, Three.js convention (0 faces −z). */
  rotation: number;
  /** Height of the vehicle's underside above the ground; absent = on the ground. */
  y?: number;
}

/** How a vehicle that drives is getting on; parked vehicles have none. */
export interface Drive {
  lane: number;
  /** Distance of the vehicle's centre along `lane` (m). */
  s: number;
  speed: number;
  /** Lane before `lane` (the rear axle may still be on it). */
  prev: number | null;
  /** Planned lanes after `lane`. */
  route: number[];
  /** Road the vehicle entered the roundabout from; while `away`, the road it left the board by. */
  fromRoad: number | null;
  /** Road it means to leave the roundabout by. */
  targetRoad: number | null;
  /** Left the board; waiting to come back on. */
  away: boolean;
  /** Random state for route choices. */
  rng: number;
}

/** One per board vehicle, same order. A wrecked vehicle does not move. */
export interface VehicleState {
  status: VehicleStatus;
  /** Simulation time of the last change (wrecked or respawned); −∞ = intact since the start. */
  changedAt: number;
  pose: VehiclePose;
  drive: Drive | null;
  /** Only while `thrown`. */
  flight?: Flight;
}

/** Seconds after wrecking: the wreck lies still until `rest`, fades out over `fade`, may respawn from `respawn`. */
export const VEHICLE_TIMES = { rest: 5, fade: 2, respawn: 10 } as const;

/** A wreck respawns only when no actor is this close (metres) to its spawn spot. */
export const RESPAWN_CLEARANCE = 30;

/** …and when every other vehicle is clear of the spot: centres at least half of both lengths plus this apart (m). */
export const RESPAWN_SPOT_MARGIN = 2;

/** Anything that crushes vehicles by walking over them: the robot today, monsters and other robots later. */
export interface Actor {
  position: Vec2;
  /** Height of the feet above the ground. */
  y: number;
  radius: number;
}

export function createVehicles(board: BoardData, lanes: LaneGraph): VehicleState[] {
  return board.vehicles.map((v, i) => ({
    status: 'intact',
    changedAt: -Infinity,
    pose: { position: v.position, rotation: v.rotation },
    drive: initialDrive(board, lanes, i),
  }));
}

/** Driving state of a vehicle at its start spot: standing, on the lane it stands on; null if parked. */
export function initialDrive(board: BoardData, lanes: LaneGraph, index: number): Drive | null {
  const v = board.vehicles[index];
  const at = locate(lanes, v.position, v.rotation);
  if (!at) return null;
  return {
    lane: at.lane,
    s: at.s,
    speed: 0,
    prev: null,
    route: [],
    fromRoad: null,
    targetRoad: null,
    away: false,
    rng: Math.imul(index + 1, 0x9e3779b1) >>> 0,
  };
}

/** On the board and not yet faded out: it can be seen, hit and driven into. */
export function vehicleShown(s: VehicleState, time: number): boolean {
  return !s.drive?.away && vehicleVisibility(s, time) > 0;
}

/** Shown and standing on the ground (intact or a wreck): what traffic stops for and what blocks a respawn spot. */
export function vehicleOnGround(s: VehicleState, time: number): boolean {
  return (s.status === 'intact' || s.status === 'wrecked') && vehicleShown(s, time);
}

/** Wrecks one vehicle (stomp now; shots later). A wreck stays as it is: the same array comes back. */
export function wreckVehicle(states: VehicleState[], index: number, time: number): VehicleState[] {
  if (states[index].status === 'wrecked') return states;
  const next = states.slice();
  next[index] = { ...states[index], status: 'wrecked', changedAt: time };
  return next;
}

/** Respawns wrecks whose time is up and whose spot is clear, then wrecks vehicles under an actor's feet. */
export function stepVehicles(
  states: VehicleState[],
  board: BoardData,
  lanes: LaneGraph,
  actors: Actor[],
  time: number,
): VehicleState[] {
  let next = states;
  board.vehicles.forEach((v, i) => {
    const s = next[i];
    if (s.status === 'wrecked') {
      const clear = actors.every(
        (a) => Math.hypot(a.position.x - v.position.x, a.position.z - v.position.z) > RESPAWN_CLEARANCE,
      );
      const free = next.every(
        (o, j) =>
          j === i ||
          !vehicleOnGround(o, time) ||
          Math.hypot(o.pose.position.x - v.position.x, o.pose.position.z - v.position.z) >
            (VEHICLE_SIZE[v.kind].length + VEHICLE_SIZE[board.vehicles[j].kind].length) / 2 + RESPAWN_SPOT_MARGIN,
      );
      if (time - s.changedAt >= VEHICLE_TIMES.respawn && clear && free) {
        if (next === states) next = states.slice();
        next[i] = {
          status: 'intact',
          changedAt: time,
          pose: { position: v.position, rotation: v.rotation },
          drive: initialDrive(board, lanes, i),
        };
      }
      return;
    }
    if (s.status !== 'intact' || s.drive?.away) return;
    const height = VEHICLE_SIZE[v.kind].height;
    const rect = vehicleRect({ ...v, ...s.pose });
    if (actors.some((a) => a.y < height && pushOutOfRect(a.position, a.radius, rect) !== null)) {
      next = wreckVehicle(next, i, time);
    }
  });
  return next;
}

/** Opacity of a vehicle: 1 unless wrecked; a wreck fades to 0 between `rest` and `rest + fade`. */
export function vehicleVisibility(s: VehicleState, time: number): number {
  if (s.status !== 'wrecked') return 1;
  const t = time - s.changedAt - VEHICLE_TIMES.rest;
  return Math.min(1, Math.max(0, 1 - t / VEHICLE_TIMES.fade));
}
