import type { Vec2 } from '../sim/math';
import type { ParkingLot, Rect, Vehicle, VehicleKind } from './types';

/**
 * Ground footprint of a toy car (wheels included), metres. Cars are ~1.35× real size so they read
 * well next to the 12 m robot, yet stay small enough for the robot to feel huge.
 * Board data (stalls, lanes) and the car model are both sized from this.
 */
export const CAR = { length: 6.1, width: 3.25, height: 2.9 } as const;

/** Toy truck: twice a car's length, fits one 5 m lane, still well below the 12 m robot. */
export const TRUCK = { length: 12, width: 3.6, height: 5 } as const;

export const VEHICLE_SIZE: Record<VehicleKind, { length: number; width: number; height: number }> = {
  car: CAR,
  truck: TRUCK,
};

/** Ground footprint of a vehicle (length along local z). */
export function vehicleRect(v: Vehicle): Rect {
  const size = VEHICLE_SIZE[v.kind];
  return { center: v.position, width: size.width, depth: size.length, rotation: v.rotation };
}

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

export interface Stall {
  row: 0 | 1;
  index: number;
  center: Vec2;
}

/** Stalls that are painted and can hold a car: all of them except driveway gaps. */
export function stalls(lot: ParkingLot): Stall[] {
  const { perRow } = parkingLayout(lot);
  const out: Stall[] = [];
  for (const row of [0, 1] as const) {
    for (let index = 0; index < perRow; index++) {
      const gap = (lot.driveways ?? []).some((d) => d.row === row && index >= d.first && index < d.first + d.count);
      if (!gap) out.push({ row, index, center: stallCenter(lot, row, index) });
    }
  }
  return out;
}

/** World footprint of one stall. */
export function stallRect(lot: ParkingLot, row: 0 | 1, index: number): Rect {
  const { alongX } = parkingLayout(lot);
  return {
    center: stallCenter(lot, row, index),
    width: alongX ? lot.stallWidth : lot.stallDepth,
    depth: alongX ? lot.stallDepth : lot.stallWidth,
    rotation: lot.rotation ?? 0,
  };
}
