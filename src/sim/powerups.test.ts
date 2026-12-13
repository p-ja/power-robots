import { describe, expect, it } from 'vitest';
import { board1 } from '../boards/board1';
import type { BoardData } from '../boards/types';
import { IDLE_COMMAND } from './ai';
import { pushOutOfRect } from './collision';
import { createFighter, FIGHTERS } from './fighters';
import { SIM_DT } from './loop';
import { BOOST_TIME, type BoostKind, CRATE, createCrates, isFreeSpot } from './powerups';
import type { Command } from './robot';
import { createWorld, playerBody, stepWorld, withPlayerBody, type World } from './world';

const board: BoardData = { ...board1, paths: [], buildings: [], vehicles: [], decorations: [] };
const far = { x: 150, z: 100 };

/** Robot at the origin facing −z, the dragon far away, one crate at (x, z). */
function arena(x = 0, z = -50, seed = 1): World {
  const w = createWorld(board, seed);
  return {
    ...w,
    fighters: [createFighter('robot', { x: 0, z: 0 }, 0), createFighter('dragon', far, 0)],
    crates: { ...w.crates, list: [{ position: { x, z }, respawnAt: null }] },
  };
}

function run(w: World, seconds: number, cmd: Partial<Command> = {}): World {
  const steps = Math.round(seconds / SIM_DT);
  for (let i = 0; i < steps; i++) w = stepWorld(w, { ...IDLE_COMMAND, ...cmd }, SIM_DT);
  return w;
}

function boosted(w: World, kind: BoostKind | null, left = BOOST_TIME): World {
  const fighters = w.fighters.slice();
  fighters[0] = { ...fighters[0], boost: kind && { kind, until: w.time + left } };
  return { ...w, fighters };
}

const distance = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

describe('crate places', () => {
  it('puts three crates on allowed ground, away from the start and from each other', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const { list } = createCrates(board1, seed);
      expect(list).toHaveLength(3);
      list.forEach((c, i) => {
        expect(isFreeSpot(board1, c.position), `seed ${seed}`).toBe(true);
        expect(distance(c.position, board1.robotStart.position)).toBeGreaterThanOrEqual(40);
        for (const other of list.slice(i + 1)) expect(distance(c.position, other.position)).toBeGreaterThanOrEqual(40);
      });
    }
  });

  it('are the same for the same seed and differ for another', () => {
    expect(createCrates(board1, 7)).toEqual(createCrates(board1, 7));
    expect(createCrates(board1, 7).list).not.toEqual(createCrates(board1, 8).list);
  });

  it('are never on buildings, roads, the roundabout, parking lots or water', () => {
    for (const b of board1.buildings) expect(isFreeSpot(board1, b.center)).toBe(false);
    for (const lot of board1.parkingLots) expect(isFreeSpot(board1, lot.center)).toBe(false);
    for (const p of board1.paths.filter((p) => p.kind === 'road')) expect(isFreeSpot(board1, p.points[0])).toBe(false);
    expect(isFreeSpot(board1, board1.roundabout.center)).toBe(false);
    expect(isFreeSpot(board1, { x: -220, z: 0 })).toBe(false);
    const pond = { kind: 'water' as const, polygon: [far, { x: 170, z: 100 }, { x: 170, z: 120 }, { x: 150, z: 120 }] };
    expect(isFreeSpot({ ...board, areas: [pond] }, { x: 160, z: 110 })).toBe(false);
    expect(isFreeSpot({ ...board, areas: [pond] }, { x: 100, z: 110 })).toBe(true);
  });

  it('use the farthest allowed ground when no place is far enough', () => {
    const strict = { ...board1, crates: { count: 3, minDistance: 10000 } };
    for (let seed = 1; seed <= 50; seed++) {
      for (const c of createCrates(strict, seed).list) {
        expect(isFreeSpot(strict, c.position)).toBe(true);
        for (const b of board1.buildings) expect(pushOutOfRect(c.position, CRATE.radius, b)).toBeNull();
      }
    }
  });
});

describe('collecting', () => {
  it('gives the robot a boost for 20 seconds', () => {
    let w = run(arena(0, 0), SIM_DT);
    const boost = w.fighters[0].boost!;
    expect(boost.until - w.time).toBeCloseTo(20);
    w = run(w, 19.9);
    expect(w.fighters[0].boost).toEqual(boost);
    expect(run(w, 0.2).fighters[0].boost).toBeNull();
  });

  it('gives every kind of boost about equally often', () => {
    const counts = { speed: 0, strength: 0, jump: 0 };
    for (let seed = 1; seed <= 600; seed++) counts[run(arena(0, 0, seed), SIM_DT).fighters[0].boost!.kind]++;
    for (const n of Object.values(counts)) expect(n).toBeGreaterThan(150);
  });

  it('brings the crate back after 20 seconds, somewhere else', () => {
    let w = run(arena(0, 0), SIM_DT);
    expect(w.crates.list[0].respawnAt).toBeCloseTo(w.time + 20);
    w = run(w, 19.9);
    expect(w.crates.list[0].respawnAt).not.toBeNull();
    w = run(w, 0.2);
    expect(w.crates.list[0].respawnAt).toBeNull();
    expect(distance(w.crates.list[0].position, { x: 0, z: 0 })).toBeGreaterThanOrEqual(40);
    expect(distance(w.crates.list[0].position, playerBody(w).position)).toBeGreaterThanOrEqual(40);
  });

  it('replaces the active boost and starts the time again', () => {
    const w = run(boosted(arena(0, 0), 'speed', 3), SIM_DT);
    expect(w.fighters[0].boost!.until - w.time).toBeCloseTo(20);
  });

  it('needs the robot to touch the crate with its feet below the top', () => {
    const reach = FIGHTERS.robot.body.radius + CRATE.radius;
    expect(run(arena(0, -reach - 0.1), SIM_DT).fighters[0].boost).toBeNull();
    expect(run(arena(0, -reach + 0.1), SIM_DT).fighters[0].boost).not.toBeNull();
    const above = withPlayerBody(arena(0, 0), { y: 8, grounded: false });
    expect(run(above, SIM_DT).fighters[0].boost).toBeNull();
  });

  it('is not for monsters, which walk straight through', () => {
    const walk = (crateX: number) => {
      let w = arena(crateX, -20);
      w = { ...w, fighters: [w.fighters[0], createFighter('dragon', { x: 0, z: -30 }, Math.PI)] };
      return run(w, 2);
    };
    const through = walk(0);
    expect(through.fighters[1].body.position.z).toBeGreaterThan(-20);
    expect(through.fighters[1].body).toEqual(walk(100).fighters[1].body);
    expect(through.fighters[1].boost).toBeNull();
    expect(through.crates.list[0].respawnAt).toBeNull();
  });

  it('stops when the fight is over; a defeated robot loses its boost', () => {
    const won = { ...arena(0, 0), match: { phase: 'won' as const, since: 0 } };
    expect(run(won, SIM_DT).fighters[0].boost).toBeNull();
    const w = boosted(arena(), 'speed');
    w.fighters[0] = { ...w.fighters[0], health: 0, defeatedAt: 0 };
    expect(run(w, SIM_DT).fighters[0].boost).toBeNull();
  });

  it('starts a new fight without a boost', () => {
    expect(createWorld(board1).fighters.every((f) => f.boost === null)).toBe(true);
  });
});

describe('boosts', () => {
  const none = { ...arena(), crates: { list: [], rng: 1 } };

  const topSpeed = (kind: BoostKind | null, running: boolean) =>
    Math.abs(playerBody(run(boosted(none, kind), 3, { forward: 1, run: running })).velocity.z);

  const jump = (kind: BoostKind | null, left?: number) => {
    let w = run(boosted(none, kind, left), 2, { forward: 1, run: true });
    const from = playerBody(w).position.z;
    let apex = 0;
    let steps = 0;
    do {
      w = run(w, SIM_DT, { forward: 1, run: true, jump: true });
      apex = Math.max(apex, playerBody(w).y);
      steps++;
    } while (!playerBody(w).grounded && steps < 1000);
    return { apex, time: steps * SIM_DT, length: from - playerBody(w).position.z, world: w };
  };

  const blow = (kind: BoostKind | null, left?: number) => {
    const w = boosted(none, kind, left);
    w.fighters[1] = createFighter('dragon', { x: 0, z: -8 }, Math.PI);
    return FIGHTERS.dragon.maxHealth - run(w, 0.3, { attack: true }).fighters[1].health;
  };

  it('speed makes walking and running 1.5 times faster, nothing else', () => {
    expect(topSpeed('speed', true)).toBeCloseTo(21);
    expect(topSpeed('speed', false)).toBeCloseTo(12);
    expect(blow('speed')).toBe(15);
    expect(jump('speed').apex).toBeCloseTo(jump(null).apex);
  });

  it('strength doubles the blow, nothing else', () => {
    expect(blow(null)).toBe(15);
    expect(blow('strength')).toBe(30);
    expect(topSpeed('strength', true)).toBeCloseTo(14);
    expect(jump('strength').apex).toBeCloseTo(jump(null).apex);
  });

  it('jump doubles the height and the length, nothing else', () => {
    const plain = jump(null);
    const high = jump('jump');
    expect(high.apex / plain.apex).toBeCloseTo(2, 1);
    expect(high.length / plain.length).toBeCloseTo(2, 1);
    expect(topSpeed('jump', true)).toBeCloseTo(14);
    expect(blow('jump')).toBe(15);
  });

  it('a jump boost ending in mid-air brings the robot down, ready to jump again', () => {
    const cut = jump('jump', 3); // the jump starts after 2 s
    expect(cut.time).toBeLessThan(jump('jump').time);
    expect(playerBody(cut.world)).toMatchObject({ y: 0, grounded: true });
    const again = run(run(cut.world, SIM_DT), SIM_DT, { jump: true });
    expect(playerBody(again).grounded).toBe(false);
  });

  it('strength ending during the wind-up leaves a normal blow', () => {
    expect(blow('strength', 0.1)).toBe(15);
  });
});
