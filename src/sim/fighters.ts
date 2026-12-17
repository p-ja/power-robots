import type { EnemyKind } from '../boards/types';
import type { Vec2 } from './math';
import type { Boost } from './powerups';
import { type BodySpec, ROBOT, type RobotState } from './robot';

// Everyone who fights: the player's robot and the enemies. Same body, health and blow for all,
// so a second player can later take over any of them.

export type FighterKind = 'robot' | EnemyKind;

/** A blow: a wind-up, the strike at its end, then a pause before the next one. */
export interface AttackSpec {
  /** Seconds from the press to the strike. */
  windup: number;
  /** Seconds after the strike before a new blow can start. */
  recover: number;
  damage: number;
  /** Farthest the target's circle may be from the attacker's centre (m). */
  reach: number;
  /** Widest angle between the attacker's view and the direction to the target (rad). */
  cone: number;
  /** Largest height difference between the two fighters' feet (m). */
  maxDrop: number;
  /** Speed the target is pushed away with (m/s). */
  knockback: number;
}

export interface FighterSpec {
  /** Shown to the player (Polish). */
  name: string;
  /** Shown when this fighter falls; spelled out, as the ending depends on the name's gender. */
  defeatedText: string;
  body: BodySpec;
  maxHealth: number;
  attack: AttackSpec;
  /** Health won back: `rate` per second, from `delay` seconds after the last blow taken; null = never. */
  regen: { delay: number; rate: number } | null;
  /** Fastest the computer turns this fighter (rad/s). */
  turnRate: number;
}

const DRAGON_BODY: BodySpec = {
  ...ROBOT,
  radius: 2.5,
  height: 5.5,
  eyeHeight: 5,
  walkSpeed: 8,
  runSpeed: 13,
  accel: 18,
  decel: 22,
  strideLength: 6,
  jumpSpeed: 0,
};

const TYRANNOSAURUS_BODY: BodySpec = {
  ...DRAGON_BODY,
  radius: 5,
  height: 13,
  eyeHeight: 12,
  strideLength: 11,
};

const GODZILA_BODY: BodySpec = {
  ...DRAGON_BODY,
  radius: 5.5,
  height: 15,
  eyeHeight: 13,
  strideLength: 12,
};

const POWER_MONSTER_BODY: BodySpec = {
  ...DRAGON_BODY,
  radius: 6,
  height: 16,
  eyeHeight: 13,
  strideLength: 13,
  jumpSpeed: ROBOT.jumpSpeed, // the only enemy that jumps: as high as the robot, so onto every roof
};

export const FIGHTERS: Record<FighterKind, FighterSpec> = {
  robot: {
    name: 'Robot',
    defeatedText: 'Robot pokonany',
    body: ROBOT,
    maxHealth: 100,
    attack: { windup: 0.15, recover: 0.35, damage: 15, reach: 9, cone: Math.PI / 4, maxDrop: 6, knockback: 6 },
    regen: { delay: 5, rate: 0.5 },
    turnRate: 3,
  },
  dragon: {
    name: 'Smok',
    defeatedText: 'Smok pokonany',
    body: DRAGON_BODY,
    maxHealth: 120,
    attack: { windup: 0.8, recover: 1, damage: 15, reach: 7, cone: Math.PI / 4, maxDrop: 6, knockback: 6 },
    regen: null,
    turnRate: 2,
  },
  // Bites harder than the dragon's paw, but less often.
  tyrannosaurus: {
    name: 'Tyranozaur',
    defeatedText: 'Tyranozaur pokonany',
    body: TYRANNOSAURUS_BODY,
    maxHealth: 130,
    attack: { windup: 0.9, recover: 1.3, damage: 20, reach: 10, cone: Math.PI / 4, maxDrop: 6, knockback: 6 },
    regen: null,
    turnRate: 2,
  },
  // Claws with one hand after the other: harder than the bite, and more often. From here on trading blows hurts.
  godzila: {
    name: 'Godzila',
    defeatedText: 'Godzila pokonana',
    body: GODZILA_BODY,
    maxHealth: 170,
    attack: { windup: 0.9, recover: 1.2, damage: 25, reach: 11, cone: Math.PI / 4, maxDrop: 6, knockback: 6 },
    regen: null,
    turnRate: 2,
  },
  // Jumps (ai.ts). Slams with both long arms at once: a little harder than Godzila, a little more often, and takes more to defeat.
  powerMonster: {
    name: 'Potwór mocy',
    defeatedText: 'Potwór mocy pokonany',
    body: POWER_MONSTER_BODY,
    maxHealth: 195,
    attack: { windup: 0.9, recover: 1.15, damage: 27, reach: 11, cone: Math.PI / 4, maxDrop: 6, knockback: 6 },
    regen: null,
    turnRate: 2,
  },
};

/** Enemies from the weakest to the strongest; each is only a little stronger than the one before (balance.test.ts). */
export const ENEMY_ORDER: readonly EnemyKind[] = ['dragon', 'tyrannosaurus', 'godzila', 'powerMonster'];

/** Who comes after `kind` is defeated: the next in the order, after the last the first again. */
export function nextEnemy<K>(kind: K, order: readonly K[]): K {
  return order[(order.indexOf(kind) + 1) % order.length];
}

export type AttackPhase = 'idle' | 'windup' | 'recover';

export interface AttackState {
  phase: AttackPhase;
  /** Simulation time the current phase started. */
  since: number;
  /** Whether `attack` was held in the previous step (so holding it does not repeat). */
  held: boolean;
  /** Which arm or paw the current or last blow uses; alternates. */
  side: 'left' | 'right';
  /** Time of the last strike (−∞ = never); drives the blow's animation. */
  struckAt: number;
}

export interface Fighter {
  kind: FighterKind;
  body: RobotState;
  health: number;
  attack: AttackState;
  /** Time of the last blow or hit taken (−∞ = never): flash, regeneration delay. */
  hitAt: number;
  /** Time health reached 0; null while fighting. */
  defeatedAt: number | null;
  /** The power-up in use; only robots collect them. */
  boost: Boost | null;
}

export function createFighter(kind: FighterKind, position: Vec2, yaw: number): Fighter {
  return {
    kind,
    body: {
      position: { ...position },
      velocity: { x: 0, z: 0 },
      yaw,
      pitch: 0,
      stridePhase: 0,
      y: 0,
      vy: 0,
      grounded: true,
      jumpHeld: false,
      landingSpeed: 0,
      sinceLanding: 10,
    },
    health: FIGHTERS[kind].maxHealth,
    attack: { phase: 'idle', since: 0, held: false, side: 'right', struckAt: -Infinity },
    hitAt: -Infinity,
    defeatedAt: null,
    boost: null,
  };
}
