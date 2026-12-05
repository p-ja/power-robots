import type { Vec2 } from '../sim/math';
import type { ParkingLot } from './types';

/**
 * Ground footprint of a toy car (wheels included), metres. Cars are ~1.35× real size so they read
 * well next to the 12 m robot, yet stay small enough for the robot to feel huge.
 * Board data (stalls, lanes) and the car model are both sized from this.
 */
export const CAR = { length: 6.1, width: 3.25 } as const;

export interface ParkingLayout {
  /** Rows run along local x (true) or local z (false) — whichever side of the lot is longer. */
  alongX: boolean;
  long: number;
  short: number;
  /** Stalls in each of the two rows. */
  perRow: number;
}

/** Two rows of stalls along the long side, one against each edge, aisle in the middle. */
export function parkingLayout(lot: ParkingLot): ParkingLayout {
  const alongX = lot.width >= lot.depth;
  const long = alongX ? lot.width : lot.depth;
  const short = alongX ? lot.depth : lot.width;
  return { alongX, long, short, perRow: Math.floor(long / lot.stallWidth) };
}

/** Local offset (along the rows, across them) of a stall centre from the lot centre. */
export function stallOffset(lot: ParkingLot, row: 0 | 1, index: number): { along: number; across: number } {
  const { short, perRow } = parkingLayout(lot);
  if (!Number.isInteger(index) || index < 0 || index >= perRow) {
    throw new Error(`stall ${index} out of range 0..${perRow - 1}`);
  }
  const along = -(perRow * lot.stallWidth) / 2 + (index + 0.5) * lot.stallWidth;
  const across = (row === 0 ? -1 : 1) * (short / 2 - lot.stallDepth / 2);
  return { along, across };
}

/** World position of a stall centre. */
export function stallCenter(lot: ParkingLot, row: 0 | 1, index: number): Vec2 {
  const { alongX } = parkingLayout(lot);
  const { along, across } = stallOffset(lot, row, index);
  const lx = alongX ? along : across;
  const lz = alongX ? across : along;
  const r = lot.rotation ?? 0;
  const c = Math.cos(r);
  const s = Math.sin(r);
  return { x: lot.center.x + lx * c + lz * s, z: lot.center.z - lx * s + lz * c };
}

/** Yaw for a car parked nose-in in a stall (car length runs across the rows). */
export function stallYaw(lot: ParkingLot): number {
  return (parkingLayout(lot).alongX ? 0 : Math.PI / 2) + (lot.rotation ?? 0);
}
