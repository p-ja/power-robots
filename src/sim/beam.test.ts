import { describe, expect, it } from 'vitest';
import { board1 } from '../boards/board1';
import type { BoardData, Building } from '../boards/types';
import { IDLE_COMMAND } from './ai';
import { rayEnd, rayHits } from './beam';
import { canHit } from './combat';
import { createFighter, ENEMY_ORDER, FIGHTERS } from './fighters';
import { SIM_DT } from './loop';
import type { Vec2 } from './math';
import type { Command } from './robot';
import { createWorld, stepWorld, type World } from './world';

const BEAM = FIGHTERS.vider.beam!;
const HEALTH = 1e6;
const wall = (z: number, height: number, width = 30): Building => ({
  ...board1.buildings[0],
  center: { x: 0, z },
  width,
  depth: 10,
  rotation: 0,
  height,
});

/** The robot at the origin, its feet at `y`; Vider `distance` metres ahead, facing it, just ready to shoot. */
function arena(distance: number, buildings: Building[] = [], y = 0): World {
  const board: BoardData = { ...board1, paths: [], buildings, vehicles: [], crates: { count: 0, minDistance: 0 } };
  const robot = createFighter('robot', { x: 0, z: 0 }, 0);
  return {
    ...createWorld(board),
    time: BEAM.pause,
    fighters: [
      { ...robot, health: HEALTH, body: { ...robot.body, y } },
      createFighter('vider', { x: 0, z: -distance }, Math.PI),
    ],
  };
}

/** Steps until `stop` (at most `seconds`); the player does what `cmd` says. */
function until(
  w: World,
  stop: (w: World) => boolean,
  cmd: (w: World) => Partial<Command> = () => ({}),
  seconds = 20,
): World {
  for (let t = 0; t < seconds && !stop(w); t += SIM_DT) w = stepWorld(w, { ...IDLE_COMMAND, ...cmd(w) }, SIM_DT);
  return w;
}
const charging = (w: World) => w.fighters[1].attack.beam && w.fighters[1].attack.phase === 'windup';
const locked = (w: World) => charging(w) && w.fighters[1].attack.aim !== null;
const shot = (w: World) => w.fighters[1].shot !== null;
const lost = (w: World) => HEALTH - w.fighters[0].health;

describe('beam geometry', () => {
  const from = { x: 0, y: 15, z: 0 };

  it('ends on the ground, at a building or at its range', () => {
    const ground = rayEnd(from, { x: 0, y: 5, z: -20 }, 60, []);
    expect(ground.y).toBeCloseTo(0);
    expect(ground.z).toBeCloseTo(-30);
    const stopped = rayEnd(from, { x: 0, y: 5, z: -20 }, 60, [wall(-25, 8)]);
    expect(stopped.z).toBeCloseTo(-20);
    expect(stopped.y).toBeCloseTo(5);
    expect(rayEnd(from, { x: 0, y: 15, z: -1 }, 60, [wall(-25, 8)]).z).toBeCloseTo(-60);
    expect(rayEnd(from, { x: 0, y: 15, z: -1 }, 60, [{ ...wall(-25, 20), rotation: Math.PI / 2 }]).z).toBeCloseTo(-10);
  });

  it('hits a body it passes through, not one beside, above, below or farther', () => {
    const at = (position: Vec2, y = 0) => {
      const f = createFighter('robot', position, 0);
      return { ...f, body: { ...f.body, y } };
    };
    const to = { x: 0, y: 6, z: -30 };
    expect(rayHits(from, to, 0.75, at({ x: 0, z: -30 }))).not.toBeNull();
    expect(rayHits(from, to, 0.75, at({ x: 3.7, z: -28 }))).not.toBeNull();
    expect(rayHits(from, to, 0.75, at({ x: 3.8, z: -28 }))).toBeNull();
    expect(rayHits(from, to, 0.75, at({ x: 0, z: -30 }, 9))).toBeNull();
    expect(rayHits(from, { ...to, y: 15 }, 0.75, at({ x: 0, z: -20 }))).toBeNull();
    expect(rayHits(from, to, 0.75, at({ x: 0, z: -34 }))).toBeNull();
    expect(rayHits(from, to, 0.75, at({ x: 0, z: 10 }))).toBeNull();
  });
});

describe("Vider's beam", () => {
  it.each([22, 30, 45, 60])('hits a player who stands still (%s m away)', (d) => {
    const w = until(arena(d), shot);
    expect(lost(w)).toBe(BEAM.damage);
  });

  it.each([22, 30, 45, 60])('misses a player who walks aside once the holes glow (%s m away)', (d) => {
    for (const strafe of [-1, 1]) {
      const w = until(arena(d), shot, (s) => (charging(s) ? { strafe } : {}));
      expect(shot(w)).toBe(true);
      expect(lost(w)).toBe(0);
    }
  });

  it('is not used in the first seconds of a fight', () => {
    const w = until({ ...arena(62), time: 0 }, charging);
    expect(w.time).toBeGreaterThanOrEqual(BEAM.pause);
  });

  it('is jumped over', () => {
    // The apex comes 0.86 s after the take-off.
    const jump = (s: World) => ({ jump: charging(s) && s.time - s.fighters[1].attack.since > 0.69 });
    const w = until(arena(50), shot, jump);
    expect(shot(w)).toBe(true);
    expect(lost(w)).toBe(0);
  });

  it('keeps its aim and stands still once locked', () => {
    let w = until(arena(40), locked);
    const { aim } = w.fighters[1].attack;
    const { yaw } = w.fighters[1].body;
    w = until(w, shot, () => ({ strafe: 1, run: true }));
    expect(w.fighters[1].attack.aim).toEqual(aim);
    expect(w.fighters[1].body.yaw).toBe(yaw);
  });

  it('is stopped by a building the player hid behind, and not started when one is in the way', () => {
    // Walls that appear next to the player: before the fight, then during the charge.
    const walls = [wall(-9, 10)];
    expect(charging(until(arena(50, walls), charging, undefined, 0.5))).toBe(false);
    let w = until(arena(50), locked);
    w = until({ ...w, colliders: walls }, shot);
    expect(shot(w)).toBe(true);
    expect(lost(w)).toBe(0);
    expect(w.fighters[1].shot!.to.z).toBeCloseTo(-14);
  });

  it('pauses between shots and never overlaps a blow', () => {
    // Both are put back whenever Vider comes close.
    let w = arena(40);
    const shots: number[] = [];
    const starts: number[] = [];
    for (let k = 0; k < 60 * 60; k++) {
      const before = w;
      w = { ...w, fighters: [{ ...w.fighters[0], body: arena(0).fighters[0].body }, w.fighters[1]] };
      if (w.fighters[1].body.position.z > -25)
        w = { ...w, fighters: [w.fighters[0], { ...w.fighters[1], body: arena(40).fighters[1].body }] };
      w = stepWorld(w, IDLE_COMMAND, SIM_DT);
      if (charging(w) && !charging(before)) starts.push(w.time);
      if (w.fighters[1].shot !== before.fighters[1].shot) shots.push(w.time);
    }
    expect(shots.length).toBeGreaterThan(5);
    for (let i = 1; i < starts.length; i++) expect(starts[i] - shots[i - 1]).toBeGreaterThan(BEAM.pause - 0.02);
  });

  it('is not used up close, except at a player on a roof too high for the tentacles', () => {
    expect(shot(until(arena(14), shot))).toBe(false);
    const w = until(arena(16, [wall(0, 9, 14)], 9), shot);
    expect(shot(w)).toBe(true);
    expect(lost(w)).toBe(BEAM.damage);
  });

  it('belongs to Vider only, and a new fight starts without a shot', () => {
    expect(ENEMY_ORDER.filter((kind) => FIGHTERS[kind].beam)).toEqual(['vider']);
    expect(createWorld(board1, 1, 'vider').fighters[1].shot).toBeNull();
  });
});

describe('tentacles', () => {
  const around = [0, 1, Math.PI / 2, 2.5, Math.PI, -2, -Math.PI / 2];

  it('reach a player on every side of Vider; the other enemies hit only in front', () => {
    for (const kind of ENEMY_ORDER) {
      const { reach } = FIGHTERS[kind].attack;
      const robot = createFighter('robot', { x: 0, z: -(reach + 2) }, 0);
      const sides = around.filter((yaw) => canHit(createFighter(kind, { x: 0, z: 0 }, yaw), robot));
      expect(sides, kind).toEqual(kind === 'vider' ? around : [0]);
    }
  });

  it('strike a player behind its back', () => {
    const w = arena(12);
    const turned = { ...w, fighters: [w.fighters[0], createFighter('vider', { x: 0, z: -12 }, 0)] };
    const after = until(turned, (s) => lost(s) > 0, undefined, 1.2);
    expect(lost(after)).toBe(FIGHTERS.vider.attack.damage);
  });
});
