import { describe, expect, it } from 'vitest';
import { board1 } from '../boards/board1';
import { pushOutOfRect } from './collision';
import { SIM_DT } from './loop';
import type { Command } from './robot';
import { createWorld, playerBody, stepWorld, withPlayerBody, type World } from './world';

const RUN_FORWARD: Command = {
  forward: 1,
  strafe: 0,
  run: true,
  jump: false,
  grab: false,
  attack: false,
  yawDelta: 0,
  pitchDelta: 0,
};
const IDLE: Command = { ...RUN_FORWARD, forward: 0, run: false };

function walkFor(world: World, seconds: number): World {
  const steps = Math.round(seconds / SIM_DT);
  for (let i = 0; i < steps; i++) world = stepWorld(world, RUN_FORWARD, SIM_DT);
  return world;
}

describe('world', () => {
  it('creates robot at board start', () => {
    const w = createWorld(board1);
    expect(playerBody(w).position).toEqual(board1.robotStart.position);
    expect(playerBody(w).yaw).toBe(board1.robotStart.yaw);
    expect(w.time).toBe(0);
  });

  it('creates every board1 vehicle intact', () => {
    const w = createWorld(board1);
    expect(w.vehicles).toHaveLength(board1.vehicles.length);
    expect(w.vehicles.every((v) => v.status === 'intact')).toBe(true);
  });

  it('advances time', () => {
    const w = stepWorld(createWorld(board1), RUN_FORWARD, SIM_DT);
    expect(w.time).toBeCloseTo(SIM_DT);
  });

  it('cannot walk into any board1 building', () => {
    for (const b of board1.buildings) {
      // Start 10 m right of the building's east wall, facing west (−x).
      let w = createWorld(board1);
      w = withPlayerBody(w, { position: { x: b.center.x + b.width / 2 + 10, z: b.center.z }, yaw: Math.PI / 2 });
      w = walkFor(w, 5);
      for (const other of board1.buildings) {
        expect(
          pushOutOfRect(playerBody(w).position, 3 - 1e-6, other),
          `inside building at ${other.center.x}`,
        ).toBeNull();
      }
    }
  });

  it('cannot leave the board', () => {
    let w = createWorld(board1);
    w = withPlayerBody(w, { position: { x: 0, z: -126 }, yaw: Math.PI / 2 });
    w = walkFor(w, 30);
    expect(playerBody(w).position.x).toBeCloseTo(board1.bounds.minX + 3);
  });

  it('lands on the roof of every board1 building', () => {
    for (const b of board1.buildings) {
      let w = createWorld(board1);
      w = withPlayerBody(w, { position: { ...b.center }, y: 15, grounded: false });
      for (let i = 0; i < 120; i++) w = stepWorld(w, IDLE, SIM_DT);
      expect(playerBody(w).y, `roof at ${b.center.x}, ${b.center.z}`).toBe(b.height);
      expect(playerBody(w).grounded).toBe(true);
    }
  });
});
