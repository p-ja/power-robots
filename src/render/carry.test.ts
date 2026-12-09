import { describe, expect, it } from 'vitest';
import { CARRY, createHand, type Hand } from '../sim/carry';
import { armPose, lift, SWING_TIME } from './carry';

const hand = (h: Partial<Hand>): Hand => ({ ...createHand(), ...h });

describe('armPose', () => {
  it('idle: arms down', () => {
    expect(armPose(createHand(), null, 5)).toEqual({ right: 0, both: 0, raise: 0, swing: 0 });
  });

  it('reaching for a car stretches the right arm', () => {
    const h = hand({ phase: 'reaching', vehicle: 0, since: 1 });
    expect(armPose(h, 'car', 1 + CARRY.grabTime.car / 2).right).toBeCloseTo(0.5);
  });

  it('holding a car keeps the right arm out', () => {
    expect(armPose(hand({ phase: 'holding', vehicle: 0 }), 'car', 9).right).toBe(1);
  });

  it('holding a truck: both arms up over the head', () => {
    const p = armPose(hand({ phase: 'holding', vehicle: 0 }), 'truck', 9);
    expect(p.both).toBe(1);
    expect(p.raise).toBe(1);
  });

  it('an empty reach goes out and comes back', () => {
    const h = hand({ phase: 'reaching', vehicle: null, since: 1 });
    expect(armPose(h, null, 1 + CARRY.emptyTime / 2).right).toBeGreaterThan(0.9);
    expect(armPose(h, null, 1 + CARRY.emptyTime).right).toBeCloseTo(0);
  });

  it('swings just after a throw', () => {
    const h = hand({ thrownAt: 2 });
    expect(armPose(h, null, 2.1).swing).toBeGreaterThan(0);
    expect(armPose(h, null, 2 + SWING_TIME + 0.2).swing).toBe(0);
  });
});

describe('lift', () => {
  it('0 at the start of a grab, 1 once held', () => {
    expect(lift(hand({ phase: 'reaching', vehicle: 0, since: 1 }), 'truck', 1)).toBe(0);
    expect(lift(hand({ phase: 'holding', vehicle: 0 }), 'truck', 9)).toBe(1);
  });
});
