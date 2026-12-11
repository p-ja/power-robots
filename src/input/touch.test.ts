import { describe, expect, it } from 'vitest';
import type { Command } from '../sim/robot';
import { mergeCommands, roleForPoint, TOUCH, TouchState } from './touch';

const idle: Command = {
  forward: 0,
  strafe: 0,
  run: false,
  jump: false,
  grab: false,
  attack: false,
  yawDelta: 0,
  pitchDelta: 0,
};

/** A touch state with the stick finger (id 1) put down at (200, 500). */
function withStick(): TouchState {
  const t = new TouchState();
  t.down(1, 200, 500, 'stick');
  return t;
}

describe('roleForPoint', () => {
  it('left half is the stick, right half is look', () => {
    expect(roleForPoint(100, 1000)).toBe('stick');
    expect(roleForPoint(600, 1000)).toBe('look');
  });
});

describe('TouchState stick', () => {
  it('pushed fully up walks forward and runs', () => {
    const t = withStick();
    t.move(1, 200, 440);
    const c = t.takeCommand();
    expect(c.forward).toBeCloseTo(1);
    expect(c.strafe).toBeCloseTo(0);
    expect(c.run).toBe(true);
  });

  it('pushed half right strafes, scaled past the dead zone, without running', () => {
    const t = withStick();
    t.move(1, 230, 500);
    const c = t.takeCommand();
    expect(c.strafe).toBeCloseTo((0.5 - TOUCH.deadZone) / (1 - TOUCH.deadZone));
    expect(c.forward).toBeCloseTo(0);
    expect(c.run).toBe(false);
  });

  it('a small push inside the dead zone does nothing', () => {
    const t = withStick();
    t.move(1, 205, 500);
    const c = t.takeCommand();
    expect(c.forward).toBe(0);
    expect(c.strafe).toBe(0);
  });

  it('the knob is clamped to the stick radius', () => {
    const t = withStick();
    t.move(1, 200, 300);
    const s = t.stick()!;
    expect(Math.hypot(s.knob.x - s.origin.x, s.knob.y - s.origin.y)).toBeCloseTo(TOUCH.stickRadius);
  });

  it('releasing the finger removes the stick and stops', () => {
    const t = withStick();
    t.move(1, 200, 440);
    t.up(1);
    expect(t.stick()).toBeNull();
    expect(t.takeCommand()).toEqual(idle);
  });

  it('keeps its role when the finger crosses to the right half', () => {
    const t = withStick();
    t.move(1, 900, 500);
    const c = t.takeCommand();
    expect(c.strafe).toBeCloseTo(1);
    expect(c.yawDelta).toBe(0);
  });

  it('a second stick finger is ignored while the stick is held', () => {
    const t = withStick();
    t.down(3, 50, 50, 'stick');
    t.move(3, 0, 0);
    expect(t.stick()!.origin).toEqual({ x: 200, y: 500 });
    expect(t.takeCommand().forward).toBe(0);
  });
});

describe('TouchState look', () => {
  it('dragging turns like the mouse and is consumed by takeCommand', () => {
    const t = new TouchState();
    t.down(2, 800, 300, 'look');
    t.move(2, 810, 295);
    expect(t.pendingLook().yaw).toBeCloseTo(-0.06);
    const c = t.takeCommand();
    expect(c.yawDelta).toBeCloseTo(-10 * TOUCH.lookSensitivity);
    expect(c.pitchDelta).toBeCloseTo(5 * TOUCH.lookSensitivity);
    expect(t.takeCommand().yawDelta).toBe(0);
  });

  it('stick and look work together; lifting the look finger keeps walking', () => {
    const t = withStick();
    t.move(1, 200, 440);
    t.down(2, 800, 300, 'look');
    t.move(2, 820, 300);
    const both = t.takeCommand();
    expect(both.forward).toBeCloseTo(1);
    expect(both.yawDelta).toBeCloseTo(-20 * TOUCH.lookSensitivity);
    t.up(2);
    expect(t.takeCommand().forward).toBeCloseTo(1);
  });
});

describe('TouchState jump', () => {
  it('is held while the jump finger is down', () => {
    const t = new TouchState();
    t.down(4, 0, 0, 'jump');
    expect(t.takeCommand().jump).toBe(true);
    t.up(4);
    expect(t.takeCommand().jump).toBe(false);
  });

  it('clear() forgets every finger', () => {
    const t = withStick();
    t.move(1, 200, 440);
    t.down(4, 0, 0, 'jump');
    t.clear();
    expect(t.takeCommand()).toEqual(idle);
  });
});

describe('TouchState grab', () => {
  it('grab finger holds grab until lifted', () => {
    const t = new TouchState();
    t.down(7, 900, 600, 'grab');
    expect(t.takeCommand().grab).toBe(true);
    t.up(7);
    expect(t.takeCommand().grab).toBe(false);
    t.down(8, 900, 600, 'grab');
    t.clear();
    expect(t.takeCommand().grab).toBe(false);
  });
});

describe('TouchState attack', () => {
  it('attack finger holds attack until lifted, without grabbing', () => {
    const t = new TouchState();
    t.down(3, 900, 400, 'attack');
    const c = t.takeCommand();
    expect(c.attack).toBe(true);
    expect(c.grab).toBe(false);
    t.up(3);
    expect(t.takeCommand().attack).toBe(false);
    t.down(4, 900, 400, 'attack');
    t.clear();
    expect(t.takeCommand().attack).toBe(false);
  });
});

describe('mergeCommands', () => {
  it('ORs grab', () => {
    expect(mergeCommands({ ...idle, grab: true }, idle).grab).toBe(true);
    expect(mergeCommands(idle, idle).grab).toBe(false);
  });

  it('sums movement clamped to -1..1, ORs buttons, sums look', () => {
    const a: Command = {
      forward: 1,
      strafe: -0.5,
      run: false,
      jump: true,
      grab: false,
      attack: false,
      yawDelta: 0.1,
      pitchDelta: 0,
    };
    const b: Command = {
      forward: 1,
      strafe: -0.75,
      run: true,
      jump: false,
      grab: false,
      attack: true,
      yawDelta: 0.2,
      pitchDelta: -0.1,
    };
    const m = mergeCommands(a, b);
    expect(m.forward).toBe(1);
    expect(m.strafe).toBe(-1);
    expect(m.run).toBe(true);
    expect(m.jump).toBe(true);
    expect(m.attack).toBe(true);
    expect(m.yawDelta).toBeCloseTo(0.3);
    expect(m.pitchDelta).toBeCloseTo(-0.1);
  });
});
