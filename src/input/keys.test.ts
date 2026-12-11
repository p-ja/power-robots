import { describe, expect, it } from 'vitest';
import { commandFromKeys, KeyState, MOUSE_LEFT } from './keys';

function keys(...codes: string[]): KeyState {
  const k = new KeyState();
  for (const c of codes) k.press(c);
  return k;
}

describe('commandFromKeys', () => {
  it('W gives forward 1', () => expect(commandFromKeys(keys('KeyW'), 0, 0).forward).toBe(1));
  it('S gives forward -1', () => expect(commandFromKeys(keys('KeyS'), 0, 0).forward).toBe(-1));
  it('S+W cancel to 0', () => expect(commandFromKeys(keys('KeyS', 'KeyW'), 0, 0).forward).toBe(0));
  it('D strafes right, A left', () => {
    expect(commandFromKeys(keys('KeyD'), 0, 0).strafe).toBe(1);
    expect(commandFromKeys(keys('KeyA'), 0, 0).strafe).toBe(-1);
  });
  it('E maps to grab', () => {
    expect(commandFromKeys(keys('KeyE'), 0, 0).grab).toBe(true);
    expect(commandFromKeys(keys(), 0, 0).grab).toBe(false);
  });
  it('F and the left mouse button map to attack', () => {
    expect(commandFromKeys(keys('KeyF'), 0, 0).attack).toBe(true);
    expect(commandFromKeys(keys(MOUSE_LEFT), 0, 0).attack).toBe(true);
    expect(commandFromKeys(keys('KeyE'), 0, 0).attack).toBe(false);
  });
  it('Shift sets run', () => {
    expect(commandFromKeys(keys('ShiftLeft'), 0, 0).run).toBe(true);
    expect(commandFromKeys(keys('ShiftRight'), 0, 0).run).toBe(true);
    expect(commandFromKeys(keys(), 0, 0).run).toBe(false);
  });
  it('Space sets jump', () => {
    expect(commandFromKeys(keys('Space'), 0, 0).jump).toBe(true);
    expect(commandFromKeys(keys(), 0, 0).jump).toBe(false);
  });
  it('mouse right turns right (negative yawDelta)', () =>
    expect(commandFromKeys(new KeyState(), 100, 0).yawDelta).toBeCloseTo(-0.25));
  it('mouse up looks up (positive pitchDelta)', () =>
    expect(commandFromKeys(new KeyState(), 0, -100).pitchDelta).toBeCloseTo(0.25));
  it('released key stops counting', () => {
    const k = keys('KeyW');
    k.release('KeyW');
    expect(commandFromKeys(k, 0, 0).forward).toBe(0);
  });
  it('releases all keys on clear', () => {
    const k = keys('KeyW', 'KeyD', 'ShiftLeft');
    k.clear();
    const c = commandFromKeys(k, 0, 0);
    expect([c.forward, c.strafe, c.run]).toEqual([0, 0, false]);
  });
});
