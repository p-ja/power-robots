import { vehicleRect } from '../boards/parking';
import type { BoardData, VehicleKind } from '../boards/types';
import { pushOutOfRect } from './collision';
import { clamp, forwardFromYaw, rightFromYaw } from './math';
import type { Command, RobotState } from './robot';
import { type VehiclePose, vehicleShown, type VehicleState } from './vehicles';

// The robot's hand: one button grabs the vehicle in front, the next press throws it where the robot looks.

export const CARRY = {
  /** Farthest a vehicle's footprint may be from the robot's centre to be grabbed (m). */
  reach: 9,
  /** Widest angle between the view and the direction to the vehicle (rad). */
  cone: Math.PI / 4,
  /** Largest height difference between the robot's feet and the vehicle's underside (m). */
  maxDrop: 6,
  /** Seconds from the press until the vehicle is in the hand. */
  grabTime: { car: 0.4, truck: 1 },
  /** Seconds an empty reach lasts. */
  emptyTime: 0.3,
  /** Share of walking and running speed left while carrying a truck. */
  truckSpeed: 0.6,
  /** Where the vehicle's underside sits in the hand, relative to the robot's feet (m). */
  hold: {
    car: { forward: 4, right: 3, up: 8 },
    truck: { forward: 1, right: 0, up: 13 },
  },
  /** Throw elevation with a level view; the view's pitch is added (rad). */
  throwAngle: 0.3,
  minAngle: -Math.PI / 6,
  maxAngle: Math.PI / 3,
  /** Throw speed (m/s): a car lands about 40 m away, a truck about 15–20 m. */
  throwSpeed: { car: 36, truck: 16 },
} as const;

export type HandPhase = 'idle' | 'reaching' | 'holding';

export interface Hand {
  phase: HandPhase;
  /** Vehicle on its way to the hand or in it; null when empty (an empty reach included). */
  vehicle: number | null;
  /** Simulation time the current phase started. */
  since: number;
  /** Whether `grab` was held in the previous step (so holding it does not repeat). */
  grabHeld: boolean;
  /** Time of the last throw (−∞ = never); drives the throwing swing. */
  thrownAt: number;
}

export function createHand(): Hand {
  return { phase: 'idle', vehicle: null, since: 0, grabHeld: false, thrownAt: -Infinity };
}

/** Where a vehicle of `kind` sits in the robot's hand. */
export function heldPose(robot: RobotState, kind: VehicleKind): VehiclePose {
  const h = CARRY.hold[kind];
  const f = forwardFromYaw(robot.yaw);
  const r = rightFromYaw(robot.yaw);
  return {
    position: {
      x: robot.position.x + f.x * h.forward + r.x * h.right,
      z: robot.position.z + f.z * h.forward + r.z * h.right,
    },
    rotation: robot.yaw,
    y: robot.y + h.up,
  };
}

/** Speed factor for the robot: slower while a truck is on its way to the hand or in it. */
export function holdSpeedScale(hand: Hand, board: BoardData): number {
  return hand.vehicle !== null && board.vehicles[hand.vehicle].kind === 'truck' ? CARRY.truckSpeed : 1;
}

/** The nearest intact vehicle within reach in front of the robot, or null. */
function target(vehicles: VehicleState[], robot: RobotState, board: BoardData, time: number): number | null {
  const f = forwardFromYaw(robot.yaw);
  let best: number | null = null;
  let bestDist = Infinity;
  vehicles.forEach((s, i) => {
    if (s.status !== 'intact' || !vehicleShown(s, time)) return;
    if (Math.abs(robot.y - (s.pose.y ?? 0)) > CARRY.maxDrop) return;
    if (pushOutOfRect(robot.position, CARRY.reach, vehicleRect({ ...board.vehicles[i], ...s.pose })) === null) return;
    const dx = s.pose.position.x - robot.position.x;
    const dz = s.pose.position.z - robot.position.z;
    const dist = Math.hypot(dx, dz);
    if (dist > 1e-6 && (dx * f.x + dz * f.z) / dist < Math.cos(CARRY.cone)) return;
    if (dist < bestDist) {
      best = i;
      bestDist = dist;
    }
  });
  return best;
}

/** One step of the hand: a fresh press grabs or throws; the reach finishes; a carried vehicle follows the robot. */
export function stepCarry(
  hand: Hand,
  vehicles: VehicleState[],
  robot: RobotState,
  cmd: Command,
  board: BoardData,
  time: number,
): { hand: Hand; vehicles: VehicleState[] } {
  const pressed = cmd.grab && !hand.grabHeld;
  let h: Hand = { ...hand, grabHeld: cmd.grab };
  let next = vehicles;
  const set = (i: number, s: VehicleState) => {
    if (next === vehicles) next = vehicles.slice();
    next[i] = s;
  };

  if (h.phase === 'idle' && pressed) {
    const i = target(vehicles, robot, board, time);
    h = { ...h, phase: 'reaching', vehicle: i, since: time };
    if (i !== null) set(i, { ...vehicles[i], status: 'held', changedAt: time, drive: null });
  } else if (h.phase === 'reaching') {
    const kind = h.vehicle === null ? null : board.vehicles[h.vehicle].kind;
    const duration = kind === null ? CARRY.emptyTime : CARRY.grabTime[kind];
    if (time - h.since >= duration - 1e-9) h = { ...h, phase: kind === null ? 'idle' : 'holding', since: time };
  } else if (h.phase === 'holding' && pressed && h.vehicle !== null) {
    const i = h.vehicle;
    const kind = board.vehicles[i].kind;
    const pose = heldPose(robot, kind);
    const angle = clamp(CARRY.throwAngle + robot.pitch, CARRY.minAngle, CARRY.maxAngle);
    const speed = CARRY.throwSpeed[kind];
    const f = forwardFromYaw(robot.yaw);
    const horizontal = Math.cos(angle) * speed;
    set(i, {
      ...next[i],
      status: 'thrown',
      changedAt: time,
      pose,
      flight: {
        from: { x: pose.position.x, y: pose.y ?? 0, z: pose.position.z },
        velocity: {
          x: f.x * horizontal + robot.velocity.x,
          y: Math.sin(angle) * speed + robot.vy,
          z: f.z * horizontal + robot.velocity.z,
        },
        at: time,
        by: 0,
      },
    });
    return { hand: { ...h, phase: 'idle', vehicle: null, since: time, thrownAt: time }, vehicles: next };
  }

  if (h.vehicle !== null) {
    const i = h.vehicle;
    set(i, { ...next[i], pose: heldPose(robot, board.vehicles[i].kind) });
  }
  return { hand: h, vehicles: next };
}
