import * as THREE from 'three';
import type { VehicleKind } from '../boards/types';
import { CARRY, type Hand } from '../sim/carry';

/** How long the arm swings forward after a throw (s). */
export const SWING_TIME = 0.3;

/** How far each arm gesture has gone, 0…1. */
export interface ArmPose {
  /** Right arm stretched forward: reaching for or holding a car, or an empty reach. */
  right: number;
  /** Both arms forward: reaching for a truck. */
  both: number;
  /** Both arms over the head: lifting or holding a truck. */
  raise: number;
  /** Throwing swing. */
  swing: number;
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** How far a vehicle has come from the ground to the hand: 0 at the press, 1 once held. */
export function lift(hand: Hand, kind: VehicleKind | null, time: number): number {
  if (hand.phase === 'holding') return 1;
  if (hand.phase !== 'reaching' || hand.vehicle === null || kind === null) return 0;
  return clamp01((time - hand.since) / CARRY.grabTime[kind]);
}

/** Arm gestures for the hand's state; `kind` is the vehicle on its way to the hand or in it. */
export function armPose(hand: Hand, kind: VehicleKind | null, time: number): ArmPose {
  const since = time - hand.thrownAt;
  const swing = since >= 0 && since < SWING_TIME ? Math.sin((Math.PI * since) / SWING_TIME) : 0;
  const pose: ArmPose = { right: 0, both: 0, raise: 0, swing };
  if (hand.phase === 'reaching' && hand.vehicle === null) {
    pose.right = Math.sin(Math.PI * clamp01((time - hand.since) / CARRY.emptyTime));
  } else if (kind === 'car') {
    pose.right = lift(hand, kind, time);
  } else if (kind === 'truck') {
    const u = lift(hand, kind, time);
    pose.both = clamp01(u * 2);
    pose.raise = clamp01(u * 2 - 1);
  }
  return pose;
}

/** Where a held vehicle's underside sits relative to the first-person camera: a car in the right hand, a truck overhead. */
const HOLD_VIEW: Record<VehicleKind, { position: THREE.Vector3; yaw: number }> = {
  car: { position: new THREE.Vector3(3.6, -1.9, -8.5), yaw: Math.PI / 2 + 0.3 },
  truck: { position: new THREE.Vector3(0, 3.2, -7), yaw: Math.PI / 2 },
};

const local = new THREE.Matrix4();
const localQuat = new THREE.Quaternion();
const ONE = new THREE.Vector3(1, 1, 1);

/** World transform of a held vehicle in first person: fixed to the camera, like the arms. */
export function holdMatrix(out: THREE.Matrix4, camera: THREE.Camera, kind: VehicleKind): THREE.Matrix4 {
  const h = HOLD_VIEW[kind];
  localQuat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), h.yaw);
  local.compose(h.position, localQuat, ONE);
  camera.updateMatrixWorld();
  return out.multiplyMatrices(camera.matrixWorld, local);
}
