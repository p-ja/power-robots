import { VEHICLE_SIZE, vehicleRect } from '../boards/parking';
import type { BoardData } from '../boards/types';
import { pushOutOfRect } from './collision';
import type { Vec2 } from './math';

export type VehicleStatus = 'intact' | 'wrecked';

/** One per board vehicle, same order. A wrecked vehicle does not move (once vehicles drive). */
export interface VehicleState {
  status: VehicleStatus;
  /** Simulation time of the last change (wrecked or respawned); −∞ = intact since the start. */
  changedAt: number;
}

/** Seconds after wrecking: the wreck lies still until `rest`, fades out over `fade`, may respawn from `respawn`. */
export const VEHICLE_TIMES = { rest: 5, fade: 2, respawn: 10 } as const;

/** A wreck respawns only when no actor is this close (metres) to its spawn spot. */
export const RESPAWN_CLEARANCE = 30;

/** Anything that crushes vehicles by walking over them: the robot today, monsters and other robots later. */
export interface Actor {
  position: Vec2;
  /** Height of the feet above the ground. */
  y: number;
  radius: number;
}

export function createVehicles(board: BoardData): VehicleState[] {
  return board.vehicles.map(() => ({ status: 'intact', changedAt: -Infinity }));
}

/** Wrecks one vehicle (stomp now; shots later). A wreck stays as it is: the same array comes back. */
export function wreckVehicle(states: VehicleState[], index: number, time: number): VehicleState[] {
  if (states[index].status === 'wrecked') return states;
  const next = states.slice();
  next[index] = { status: 'wrecked', changedAt: time };
  return next;
}

/** Respawns wrecks whose time is up and whose spot is clear, then wrecks vehicles under an actor's feet. */
export function stepVehicles(states: VehicleState[], board: BoardData, actors: Actor[], time: number): VehicleState[] {
  let next = states;
  board.vehicles.forEach((v, i) => {
    const s = next[i];
    if (s.status === 'wrecked') {
      const clear = actors.every(
        (a) => Math.hypot(a.position.x - v.position.x, a.position.z - v.position.z) > RESPAWN_CLEARANCE,
      );
      if (time - s.changedAt >= VEHICLE_TIMES.respawn && clear) {
        if (next === states) next = states.slice();
        next[i] = { status: 'intact', changedAt: time };
      }
      return;
    }
    const height = VEHICLE_SIZE[v.kind].height;
    const rect = vehicleRect(v);
    if (actors.some((a) => a.y < height && pushOutOfRect(a.position, a.radius, rect) !== null)) {
      next = wreckVehicle(next, i, time);
    }
  });
  return next;
}

/** Opacity of a vehicle: 1 while intact or freshly wrecked, fading to 0 between `rest` and `rest + fade`. */
export function vehicleVisibility(s: VehicleState, time: number): number {
  if (s.status === 'intact') return 1;
  const t = time - s.changedAt - VEHICLE_TIMES.rest;
  return Math.min(1, Math.max(0, 1 - t / VEHICLE_TIMES.fade));
}
