import type { VehicleKind } from '../boards/types';
import loops from './effects.json';
import engineCar from './effects/engine-car.mp3';
import engineTruck from './effects/engine-truck.mp3';
import helicopter from './effects/helicopter.mp3';
import hornCar1 from './effects/horn-car-1.mp3';
import hornCar2 from './effects/horn-car-2.mp3';
import hornCar3 from './effects/horn-car-3.mp3';
import hornCar4 from './effects/horn-car-4.mp3';
import hornTruck1 from './effects/horn-truck-1.mp3';
import hornTruck2 from './effects/horn-truck-2.mp3';

/** A continuous sound; it repeats between `loopStart` and `loopEnd` (s). */
export interface LoopSound {
  url: string;
  loopStart: number;
  loopEnd: number;
}

// The files and effects.json come from `npm run sounds` (scripts/generate-sounds.mjs).
export const VEHICLE_SOUNDS: Record<VehicleKind, { engine: LoopSound; horns: readonly string[] }> = {
  car: { engine: { url: engineCar, ...loops['engine-car'] }, horns: [hornCar1, hornCar2, hornCar3, hornCar4] },
  truck: { engine: { url: engineTruck, ...loops['engine-truck'] }, horns: [hornTruck1, hornTruck2] },
};

export const HELICOPTER_SOUND: LoopSound = { url: helicopter, ...loops.helicopter };
