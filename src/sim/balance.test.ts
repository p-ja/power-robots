import { describe, expect, it } from 'vitest';
import { board1 } from '../boards/board1';
import type { BoardData, EnemyKind, Vehicle } from '../boards/types';
import { IDLE_COMMAND } from './ai';
import { createFighter, ENEMY_ORDER, FIGHTERS } from './fighters';
import { SIM_DT } from './loop';
import type { Command } from './robot';
import { createWorld, stepWorld, type World } from './world';

// How hard each enemy is, measured by scripted players. Run `npm run balance` to see the table.

/** Each enemy's threat divided by the previous one's: stronger, but only a little. */
const STEP = { min: 1.1, max: 1.3 };
/** Wider steps on purpose: from Godzila on, a player who does not step back should be close to losing. */
const STEP_MAX: Partial<Record<EnemyKind, number>> = { godzila: 1.75 };
/** Health a player who steps back from every blow may lose. */
const DODGER_MAX_LOSS = 30;
/** Distances (m) at which a car thrown at the enemy's middle must hit. */
const THROW_DISTANCES = [15, 20, 25];

type Player = (w: World, step: number) => Command;

/** Stands still and punches as fast as it can. */
const masher: Player = (_, k) => ({ ...IDLE_COMMAND, attack: k % 2 === 0 });

/** Punches too, but runs back while the enemy winds up, then returns; steps aside while it charges a beam. */
const dodger: Player = (w, k) => {
  const [me, enemy] = w.fighters;
  if (enemy.attack.beam && enemy.attack.phase === 'windup') return { ...IDLE_COMMAND, strafe: 1 };
  if (enemy.attack.phase === 'windup') return { ...IDLE_COMMAND, forward: -1, run: true };
  const dist = Math.abs(enemy.body.position.z - me.body.position.z);
  const near = dist - FIGHTERS[enemy.kind].body.radius <= FIGHTERS.robot.attack.reach - 1;
  return { ...IDLE_COMMAND, forward: near ? 0 : 1, attack: near && k % 2 === 0 };
};

/** Empty flat board: robot at the origin facing −z, the enemy `distance` metres ahead, facing it. */
function arena(kind: EnemyKind, distance: number, vehicles: Vehicle[] = []): World {
  const board: BoardData = { ...board1, paths: [], buildings: [], vehicles, crates: { count: 0, minDistance: 0 } };
  return {
    ...createWorld(board),
    fighters: [createFighter('robot', { x: 0, z: 0 }, 0), createFighter(kind, { x: 0, z: -distance }, Math.PI)],
  };
}

/** Fights to the end with a player who cannot fall; returns the health it lost and how long it took. */
function fight(kind: EnemyKind, player: Player): { lost: number; seconds: number } {
  const spare = 1e6;
  let w = arena(kind, 20);
  w = { ...w, fighters: [{ ...w.fighters[0], health: spare }, w.fighters[1]] };
  let k = 0;
  for (; k < 60 * 120 && w.match.phase === 'fighting'; k++) w = stepWorld(w, player(w, k), SIM_DT);
  return { lost: spare - w.fighters[0].health, seconds: w.match.phase === 'won' ? k * SIM_DT : Infinity };
}

/** Expected health lost while trading blows on the spot: the enemy's damage per second × the time to defeat it. */
function threat(kind: EnemyKind): number {
  const enemy = FIGHTERS[kind];
  const robot = FIGHTERS.robot.attack;
  const perSecond = enemy.attack.damage / (enemy.attack.windup + enemy.attack.recover);
  return (perSecond * enemy.maxHealth * (robot.windup + robot.recover)) / robot.damage;
}

/** Whether a car thrown while looking at the middle of an enemy `distance` metres away hits it. */
function carHits(kind: EnemyKind, distance: number): boolean {
  const car: Vehicle = { kind: 'car', position: { x: 0, z: -6 }, rotation: Math.PI / 2, color: '#f00' };
  let w = arena(kind, 100, [car]);
  const press = (cmd: Partial<Command>) => (w = stepWorld(w, { ...IDLE_COMMAND, ...cmd }, SIM_DT));
  press({ grab: true });
  while (w.hand.phase !== 'holding') press({});
  // Only now bring the enemy to the tested distance, so it has no time to walk.
  w = { ...w, fighters: [w.fighters[0], createFighter(kind, { x: 0, z: -distance }, Math.PI)] };
  const drop = FIGHTERS.robot.body.eyeHeight - FIGHTERS[kind].body.height / 2;
  press({ pitchDelta: -Math.atan2(drop, distance) });
  press({ grab: true });
  for (let k = 0; k < 120; k++) press({});
  return w.fighters[1].health < FIGHTERS[kind].maxHealth;
}

describe('enemy balance', () => {
  it('every enemy has its place in the order, once', () => {
    const kinds = Object.keys(FIGHTERS).filter((k) => k !== 'robot');
    expect([...ENEMY_ORDER].sort()).toEqual(kinds.sort());
  });

  it('each enemy is a little stronger than the one before', () => {
    const rows = ENEMY_ORDER.map((kind, i) => {
      const stand = fight(kind, masher);
      const dodge = fight(kind, dodger);
      return {
        enemy: kind,
        threat: +threat(kind).toFixed(1),
        step: i === 0 ? null : +(threat(kind) / threat(ENEMY_ORDER[i - 1])).toFixed(2),
        'stand: lost': stand.lost,
        'stand: s': +stand.seconds.toFixed(1),
        'dodge: lost': dodge.lost,
        'dodge: s': +dodge.seconds.toFixed(1),
      };
    });
    if (process.env.BALANCE) console.table(rows);
    for (let i = 1; i < ENEMY_ORDER.length; i++) {
      const step = threat(ENEMY_ORDER[i]) / threat(ENEMY_ORDER[i - 1]);
      expect(step, ENEMY_ORDER[i]).toBeGreaterThanOrEqual(STEP.min);
      expect(step, ENEMY_ORDER[i]).toBeLessThanOrEqual(STEP_MAX[ENEMY_ORDER[i]] ?? STEP.max);
    }
  });

  it.each(ENEMY_ORDER)('%s can be beaten by stepping back from its blows', (kind) => {
    const { lost, seconds } = fight(kind, dodger);
    expect(seconds).toBeLessThan(60);
    expect(lost).toBeLessThanOrEqual(DODGER_MAX_LOSS);
  });

  it.each(ENEMY_ORDER)('a car thrown at %s hits', (kind) => {
    for (const d of THROW_DISTANCES) expect(carHits(kind, d), `${d} m`).toBe(true);
  });
});
