import { describe, expect, it } from 'vitest';
import type { Drive, VehicleState } from '../sim/vehicles';
import {
  closingSpeed,
  dopplerRate,
  engineRate,
  engineRunning,
  HORN,
  type Horn,
  SILENT_HORN,
  stepHorn,
} from './traffic';

const drive = { speed: 5, away: false } as Drive;
const vehicle = (patch: Partial<VehicleState>): VehicleState => ({
  status: 'intact',
  changedAt: -Infinity,
  pose: { position: { x: 0, z: 0 }, rotation: 0 },
  drive,
  ...patch,
});

describe('engineRunning', () => {
  it('is true only for a whole vehicle in traffic', () => {
    expect(engineRunning(vehicle({}))).toBe(true);
    expect(engineRunning(vehicle({ drive: { ...drive, speed: 0 } }))).toBe(true);
    expect(engineRunning(vehicle({ drive: null }))).toBe(false);
    expect(engineRunning(vehicle({ drive: { ...drive, away: true } }))).toBe(false);
    for (const status of ['wrecked', 'held', 'thrown'] as const) expect(engineRunning(vehicle({ status }))).toBe(false);
  });
});

describe('pitch', () => {
  it('rises with speed', () => {
    expect(engineRate(10, 10)).toBeGreaterThan(engineRate(5, 10));
    expect(engineRate(5, 10)).toBeGreaterThan(engineRate(0, 10));
  });

  it('is higher when closing in, lower when moving away, audibly so at 10 m/s', () => {
    expect(dopplerRate(0)).toBe(1);
    expect(dopplerRate(10)).toBeGreaterThan(1.08);
    expect(dopplerRate(-10)).toBeLessThan(0.93);
  });

  it('stays sane at any speed', () => {
    for (const v of [-1e4, -100, 100, 1e4]) {
      expect(dopplerRate(v)).toBeGreaterThanOrEqual(0.7);
      expect(dopplerRate(v)).toBeLessThanOrEqual(1.4);
    }
  });
});

describe('closingSpeed', () => {
  const still = { x: 0, z: 0 };
  const car = { x: 100, y: 0, z: 0 };
  const ear = { x: 0, y: 0, z: 0 };

  it('counts the vehicle and the listener', () => {
    expect(closingSpeed(car, { x: -10, z: 0 }, ear, still)).toBeCloseTo(10);
    expect(closingSpeed(car, { x: 10, z: 0 }, ear, still)).toBeCloseTo(-10);
    expect(closingSpeed(car, still, ear, { x: 8, z: 0 })).toBeCloseTo(8);
    expect(closingSpeed(car, { x: 8, z: 0 }, ear, { x: 8, z: 0 })).toBeCloseTo(0);
  });

  it('is zero for a vehicle passing by or right here', () => {
    expect(closingSpeed(car, { x: 0, z: 10 }, ear, still)).toBeCloseTo(0);
    expect(closingSpeed(ear, { x: 10, z: 0 }, ear, still)).toBe(0);
  });
});

describe('stepHorn', () => {
  /** Honk times of a vehicle with the given speed over time, from `from` to `to`. */
  function honks(speed: (t: number) => number, to: number, random = () => 0.5, from = 0, horn: Horn = SILENT_HORN) {
    const times: number[] = [];
    for (let i = 0; from + i / 60 < to; i++) {
      const t = from + i / 60;
      const r = stepHorn(horn, speed(t), t, random);
      horn = r.horn;
      if (r.honk) times.push(t);
    }
    return { times, horn };
  }

  it('is silent while driving and during a short stop', () => {
    expect(honks(() => 8, 60).times).toEqual([]);
    expect(
      honks(
        (t) => (t % 4 < HORN.patience - 0.1 ? 0 : 8),
        60,
        () => 0,
      ).times,
    ).toEqual([]);
  });

  it('honks again and again while stopped, at random intervals', () => {
    let seed = 0;
    const { times } = honks(
      () => 0,
      60,
      () => (seed = (seed + 0.37) % 1),
    );
    expect(times[0]).toBeGreaterThanOrEqual(HORN.patience);
    const gaps = times.slice(1).map((t, i) => t - times[i]);
    expect(gaps.length).toBeGreaterThan(5);
    for (const g of gaps) {
      expect(g).toBeGreaterThan(HORN.every.min - 0.05);
      expect(g).toBeLessThan(HORN.every.max + 0.05);
    }
    expect(new Set(gaps.map((g) => g.toFixed(1))).size).toBeGreaterThan(3);
  });

  it('starts afresh when the board resets and time jumps back', () => {
    const { horn } = honks(() => 0, 100);
    expect(
      honks(
        () => 0,
        10,
        () => 0.5,
        0,
        horn,
      ).times.length,
    ).toBeGreaterThan(0);
  });

  it('does not honk at once after a long time without updates (sound off)', () => {
    const { horn } = honks(() => 0, 10);
    const { times } = honks(
      () => 0,
      110,
      () => 0.5,
      100,
      horn,
    );
    expect(times[0]).toBeGreaterThan(101);
  });
});
