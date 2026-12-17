import { describe, expect, it } from 'vitest';
import { board1 } from '../boards/board1';
import type { BoardData, Building, EnemyKind } from '../boards/types';
import { IDLE_COMMAND } from './ai';
import { createFighter, ENEMY_ORDER, FIGHTERS } from './fighters';
import { SIM_DT } from './loop';
import type { Vec2 } from './math';
import { createWorld, stepWorld, type World } from './world';

const JUMPERS: EnemyKind[] = ['powerMonster'];
const roof = (z: number, height: number): Building => ({ ...board1.buildings[0], center: { x: 0, z }, height });

/** The robot at `player`, standing at height `y`; the enemy at `enemy`, facing it along z. */
function arena(kind: EnemyKind, player: Vec2, y: number, enemy: Vec2, buildings: Building[] = []): World {
  const board: BoardData = { ...board1, paths: [], buildings, vehicles: [], crates: { count: 0, minDistance: 0 } };
  const robot = createFighter('robot', player, 0);
  return {
    ...createWorld(board),
    fighters: [
      { ...robot, health: 1e6, body: { ...robot.body, y } },
      createFighter(kind, enemy, enemy.z < player.z ? Math.PI : 0),
    ],
  };
}

/** The world after every step while the player stands still for `seconds`. */
function watch(w: World, seconds: number): World[] {
  const seen: World[] = [];
  for (let t = 0; t < seconds; t += SIM_DT) seen.push((w = stepWorld(w, IDLE_COMMAND, SIM_DT)));
  return seen;
}

const enemyOf = (w: World) => w.fighters[1];
const last = (seen: World[]) => seen[seen.length - 1];

describe('a jumping enemy', () => {
  it('only the power monster leaves the ground', () => {
    for (const kind of ENEMY_ORDER) {
      const seen = watch(arena(kind, { x: 0, z: 0 }, 0, { x: 0, z: -70 }), 10);
      expect(
        seen.some((w) => enemyOf(w).body.y > 5),
        kind,
      ).toBe(JUMPERS.includes(kind));
    }
  });

  it('lands in front of a distant player, not on them, and only then starts a blow', () => {
    for (let z = -80; z <= -20; z += 5) {
      const seen = watch(arena('powerMonster', { x: 0, z: 0 }, 0, { x: 0, z }), 12);
      for (const w of seen) {
        const { body, attack } = enemyOf(w);
        if (body.grounded) continue;
        expect(attack.phase, `from ${z}`).toBe('idle');
        const gap = Math.abs(body.position.z - w.fighters[0].body.position.z) - FIGHTERS.robot.body.radius;
        expect(gap, `from ${z}`).toBeGreaterThan(FIGHTERS.powerMonster.body.radius);
      }
      expect(last(seen).fighters[0].health, `from ${z}`).toBeLessThan(1e6);
    }
  });

  it('rests between two leaps', () => {
    const seen = watch(arena('powerMonster', { x: 0, z: 110 }, 0, { x: 0, z: -110 }), 14);
    const takeOffs = seen.filter((w, i) => i > 0 && enemyOf(seen[i - 1]).body.grounded && !enemyOf(w).body.grounded);
    expect(takeOffs.length).toBeGreaterThan(1);
    for (let i = 1; i < takeOffs.length; i++) expect(takeOffs[i].time - takeOffs[i - 1].time).toBeGreaterThan(4);
  });

  it.each([6, 8, 10])('follows the player onto a roof %d m high and hits them there', (height) => {
    for (const z of [-60, -42, -30, -24]) {
      const seen = watch(arena('powerMonster', { x: 0, z: 0 }, height, { x: 0, z }, [roof(0, height)]), 15);
      expect(last(seen).fighters[0].health, `from ${z}`).toBeLessThan(1e6);
    }
  });

  it('gets over a building that stands in its way', () => {
    const seen = watch(arena('powerMonster', { x: 0, z: 40 }, 0, { x: 0, z: -40 }, [roof(0, 10)]), 20);
    expect(last(seen).fighters[0].health).toBeLessThan(1e6);
  });

  it('the others never reach a player on a high roof (unless they shoot)', () => {
    for (const kind of ENEMY_ORDER.filter((k) => !JUMPERS.includes(k) && !FIGHTERS[k].beam)) {
      const seen = watch(arena(kind, { x: 0, z: 0 }, 8, { x: 0, z: -42 }, [roof(0, 8)]), 15);
      expect(last(seen).fighters[0].health, kind).toBe(1e6);
    }
  });
});
