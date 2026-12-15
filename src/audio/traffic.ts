import { clamp, type Vec2 } from '../sim/math';
import type { VehicleState } from '../sim/vehicles';

// What the traffic sounds like: rules only, no Web Audio (see trafficSound.ts).

export interface Point {
  x: number;
  y: number;
  z: number;
}

/**
 * Vehicles are slow (10 m/s bends the pitch by 3%, hardly audible), so their movement counts `exaggerate` times.
 * The pitch stays within `min`–`max`.
 */
const DOPPLER = { soundSpeed: 343, exaggerate: 3.5, min: 0.7, max: 1.4 } as const;

/** Playback rate of an engine standing and at top speed. */
const ENGINE_RATE = { idle: 0.75, top: 1.2 } as const;

/** A vehicle slower than `still` (m/s) for `patience` seconds honks, then again `every` so many seconds. */
export const HORN = { still: 0.5, patience: 2, every: { min: 2, max: 7 } } as const;
/** The first honk comes up to this much after `patience`, so a whole jam does not honk at once (s). */
const FIRST_HONK_SPREAD = 2;
/** A honk this late (s) is dropped: the sound was off when it was due. */
const TOO_LATE = 0.5;

export interface Horn {
  /** Since when the vehicle has been standing; null = it drives. */
  since: number | null;
  /** When it honks next. */
  next: number;
}
export const SILENT_HORN: Horn = { since: null, next: 0 };

/** Driving or waiting in traffic: not parked, wrecked, in a hand, in the air or off the board. */
export function engineRunning(v: VehicleState): boolean {
  return v.status === 'intact' && v.drive !== null && !v.drive.away;
}

export function engineRate(speed: number, topSpeed: number): number {
  return ENGINE_RATE.idle + (ENGINE_RATE.top - ENGINE_RATE.idle) * clamp(speed / topSpeed, 0, 1);
}

/** How fast (m/s) the distance between a vehicle and the listener shrinks; negative = it grows. */
export function closingSpeed(source: Point, sourceVelocity: Vec2, ear: Point, earVelocity: Vec2): number {
  const dx = ear.x - source.x;
  const dz = ear.z - source.z;
  const distance = Math.hypot(dx, ear.y - source.y, dz);
  if (distance < 1e-6) return 0;
  return ((sourceVelocity.x - earVelocity.x) * dx + (sourceVelocity.z - earVelocity.z) * dz) / distance;
}

/** Pitch factor for something closing in at `closing` m/s. */
export function dopplerRate(closing: number, exaggerate: number = DOPPLER.exaggerate): number {
  const { soundSpeed, min, max } = DOPPLER;
  const v = Math.min(closing * exaggerate, soundSpeed / 2); // well below the speed of sound, where the formula breaks
  return clamp(soundSpeed / (soundSpeed - v), min, max);
}

/** Whether a vehicle honks now. `random` gives numbers in [0, 1). */
export function stepHorn(horn: Horn, speed: number, time: number, random: () => number): { horn: Horn; honk: boolean } {
  if (speed > HORN.still) return { horn: SILENT_HORN, honk: false };
  // Time jumped back: the board was reset.
  const reset = horn.since !== null && (time < horn.since || horn.next - time > HORN.every.max);
  if (horn.since === null || reset)
    return { horn: { since: time, next: time + HORN.patience + random() * FIRST_HONK_SPREAD }, honk: false };
  if (time < horn.next) return { horn, honk: false };
  const next = time + HORN.every.min + random() * (HORN.every.max - HORN.every.min);
  return { horn: { ...horn, next }, honk: time - horn.next < TOO_LATE };
}
