import { describe, expect, it } from 'vitest';
import type { RobotState } from '../sim/robot';
import { createArms } from './arms';

const robot = (grounded: boolean): RobotState => ({
  position: { x: 0, z: 0 },
  velocity: { x: 0, z: 0 },
  yaw: 0,
  pitch: 0,
  stridePhase: 0.25,
  y: grounded ? 0 : 5,
  vy: 0,
  grounded,
  jumpHeld: false,
  landingSpeed: 0,
  sinceLanding: 1,
});

/** World-free snapshot of both arms' placement. */
function armsAt(grounded: boolean, pose: { right: number; both: number; raise: number }) {
  const arms = createArms();
  arms.update(robot(grounded), 0, { ...pose, swing: 0 });
  return arms.group.children.map((a) => ({ p: a.position.toArray(), r: a.rotation.toArray().slice(0, 3) }));
}

describe('arms', () => {
  it('a hand holding a car does not move when the robot jumps', () => {
    const pose = { right: 1, both: 0, raise: 0 };
    expect(armsAt(false, pose)[1]).toEqual(armsAt(true, pose)[1]);
  });

  it('arms holding a truck do not move when the robot jumps', () => {
    const pose = { right: 0, both: 1, raise: 1 };
    expect(armsAt(false, pose)).toEqual(armsAt(true, pose));
  });

  it('empty arms still rise in the air', () => {
    const pose = { right: 0, both: 0, raise: 0 };
    expect(armsAt(false, pose)[0].p[1]).toBeGreaterThan(armsAt(true, pose)[0].p[1]);
  });
});
