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

export interface ParkingLot extends Rect {
  stalls: number;
}

export type DecorationKind = 'umbrella' | 'car' | 'lamp' | 'bench' | 'bin' | 'box';

export interface Decoration {
  kind: DecorationKind;
  position: Vec2;
  rotation: number;
  color?: string;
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
  decorations: Decoration[];
  robotStart: { position: Vec2; yaw: number };
  helicopterRoute: HelicopterRoute;
}
