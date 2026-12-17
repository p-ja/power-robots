import type { Vec2 } from '../sim/math';

/** Axis-aligned box on the ground, optionally rotated around the Y axis (radians, Three.js convention). */
export interface Rect {
  center: Vec2;
  width: number; // along local x
  depth: number; // along local z
  rotation?: number;
}

export type RoofKind = 'plain' | 'solar' | 'helipad';

export interface Building extends Rect {
  height: number;
  color: string;
  roof: RoofKind;
  small?: boolean;
  /** What the building is; drives extra details. A school gets its entrance on the local −z wall. */
  use?: 'school';
}

export type FieldKind = 'football' | 'basketball';

/** Sports field drawn on the ground; its long axis runs along local z (depth). */
export interface SportsField extends Rect {
  kind: FieldKind;
}

export type PathKind = 'road' | 'sidewalk' | 'path';

/** A strip of ground following a polyline (road, sidewalk, footpath). */
export interface PathStrip {
  kind: PathKind;
  points: Vec2[];
  width: number;
}

export interface Area {
  kind: 'beach' | 'water' | 'plaza';
  polygon: Vec2[];
}

export interface Roundabout {
  center: Vec2;
  outerRadius: number;
  islandRadius: number;
}

/** "Give way" triangles painted across a road; the row runs along local x (rotation 0 = along x). */
export interface YieldMarking {
  position: Vec2;
  rotation: number;
  width: number;
}

/** Two rows of stalls along the longer side; as many stalls as fit (see boards/parking.ts). */
export interface ParkingLot extends Rect {
  /** Stall size: width along the row, depth across it (metres). */
  stallWidth: number;
  stallDepth: number;
  /** Stalls left out so a road can enter the lot from the side. */
  driveways?: Driveway[];
}

/** A run of left-out stalls in one row: indices first … first + count − 1. */
export interface Driveway {
  row: 0 | 1;
  first: number;
  count: number;
}

export type DecorationKind = 'umbrella' | 'lamp' | 'bench' | 'bin' | 'box' | 'flagpole' | 'schoolSign' | 'bikeRack';

export interface Decoration {
  kind: DecorationKind;
  position: Vec2;
  rotation: number;
  color?: string;
}

export type VehicleKind = 'car' | 'truck';

/** A vehicle that can be wrecked; it respawns at this spot. Length runs along local z, nose to local −z. */
export interface Vehicle {
  kind: VehicleKind;
  position: Vec2;
  rotation: number;
  color: string;
}

/** Elliptic loop: position = center + (radiusX·cos θ, radiusZ·sin θ), θ = phase + 2π·t/period. */
export interface HelicopterRoute {
  center: Vec2;
  radiusX: number;
  radiusZ: number;
  altitude: number;
  period: number;
  phase: number;
}

export type EnemyKind = 'dragon' | 'tyrannosaurus' | 'godzila' | 'powerMonster' | 'vider';

export interface Bounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface BoardData {
  id: string;
  bounds: Bounds;
  areas: Area[];
  paths: PathStrip[];
  roundabout: Roundabout;
  yieldMarkings: YieldMarking[];
  parkingLots: ParkingLot[];
  buildings: Building[];
  fields: SportsField[];
  decorations: Decoration[];
  vehicles: Vehicle[];
  robotStart: { position: Vec2; yaw: number };
  /** The enemy appears at a random spot at least this far (m) from the robot's start. */
  enemyDistance: number;
  /** Power-up crates: how many, and how far (m) a new one is from the robot and the other crates. */
  crates: { count: number; minDistance: number };
  helicopterRoute: HelicopterRoute;
}
