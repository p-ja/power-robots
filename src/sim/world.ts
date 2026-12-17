import type { BoardData, EnemyKind } from '../boards/types';
import { aiCommand } from './ai';
import { aimBeam, shootBeam } from './beam';
import { createHand, type Hand, holdSpeedScale, stepCarry } from './carry';
import type { Solid } from './collision';
import { applyDamage, canHit, regenerate, separate, stepAttack } from './combat';
import { createFighter, ENEMY_ORDER, type Fighter, FIGHTERS } from './fighters';
import { stepFlights } from './flight';
import { buildLanes, type LaneGraph } from './lanes';
import { boostEffect, type Crates, createCrates, expireBoost, stepCrates } from './powerups';
import { type Command, type RobotState, stepRobot } from './robot';
import { spawnPoint } from './spawn';
import { stepTraffic } from './traffic';
import { createVehicles, stepVehicles, type VehicleState, wreckVehicle } from './vehicles';

export type MatchPhase = 'fighting' | 'won' | 'lost';

export interface World {
  board: BoardData;
  /** Buildings: walls below their roofs, floors on top. */
  colliders: Solid[];
  /** Lanes vehicles drive on, derived from the board. */
  lanes: LaneGraph;
  /** Index 0 is the player's robot; the rest are enemies (one at a time so far). */
  fighters: Fighter[];
  /** The player's hand: what it is grabbing or holding. */
  hand: Hand;
  /** One per `board.vehicles`, same order. */
  vehicles: VehicleState[];
  /** Power-up crates. */
  crates: Crates;
  /** Seconds of simulated time. */
  time: number;
  /** The seed the world was made from (where the enemy appears). */
  seed: number;
  /** `won`: every enemy defeated; `lost`: the player defeated. `since`: time of the change. */
  match: { phase: MatchPhase; since: number };
}

/** The start of a fight on `board` against one `enemy`. */
export function createWorld(board: BoardData, seed = 1, enemy: EnemyKind = ENEMY_ORDER[0]): World {
  const lanes = buildLanes(board);
  const robot = createFighter('robot', board.robotStart.position, board.robotStart.yaw);
  const spot = spawnPoint(board, seed, FIGHTERS[enemy].body.radius, board.enemyDistance);
  return {
    board,
    colliders: board.buildings,
    lanes,
    fighters: [robot, createFighter(enemy, spot.position, spot.yaw)],
    hand: createHand(),
    vehicles: createVehicles(board, lanes),
    crates: createCrates(board, seed),
    time: 0,
    seed,
    match: { phase: 'fighting', since: 0 },
  };
}

/** The player's robot body. */
export const playerBody = (w: World): RobotState => w.fighters[0].body;

/** The world with the player's robot body changed. */
export function withPlayerBody(w: World, patch: Partial<RobotState>): World {
  const fighters = w.fighters.slice();
  fighters[0] = { ...fighters[0], body: { ...fighters[0].body, ...patch } };
  return { ...w, fighters };
}

/** One step: `cmd` drives the player; the computer drives the enemies. */
export function stepWorld(world: World, cmd: Command, dt: number): World {
  const time = world.time + dt;
  const { board } = world;
  const cmds = world.fighters.map((_, i) => (i === 0 ? cmd : aiCommand(world, i, dt)));

  // Move and swing.
  const strikes: boolean[] = [];
  let fighters = world.fighters.map((fighter, i) => {
    const f = expireBoost(fighter, time);
    strikes.push(false);
    if (f.defeatedAt !== null) return f;
    const spec = FIGHTERS[f.kind];
    const c = cmds[i];
    const boost = boostEffect(f);
    const speedScale = boost.speed * (i === 0 ? holdSpeedScale(world.hand, board) : 1);
    const bodySpec = { ...spec.body, gravity: spec.body.gravity * boost.gravity };
    const body = stepRobot(f.body, c, dt, world.colliders, board.bounds, speedScale, bodySpec);
    const free = i !== 0 || world.hand.phase === 'idle';
    // One attack at a time: which one is decided when it starts.
    const idle = f.attack.phase === 'idle';
    const beam = (idle ? c.beam && !c.attack : f.attack.beam) ? spec.beam : undefined;
    const swing = stepAttack(f.attack, beam ?? spec.attack, beam ? !!c.beam : c.attack, time, free);
    strikes[i] = swing.strike;
    const attack = { ...swing.attack, beam: beam !== undefined && swing.attack.phase !== 'idle' };
    if (beam) attack.struckAt = f.attack.struckAt; // a shot is no blow
    if (idle) attack.aim = null;
    return { ...f, body, attack };
  });
  // Enemies aim at the player.
  fighters = fighters.map((f, i) => (i === 0 ? f : aimBeam(f, fighters[0], time)));

  // Blows land, beams are shot.
  fighters.forEach((f, i) => {
    if (!strikes[i]) return;
    if (f.attack.beam) {
      fighters = shootBeam(fighters, i, world.colliders, time);
      return;
    }
    const spec = FIGHTERS[f.kind].attack;
    const damage = spec.damage * boostEffect(f).damage;
    fighters = fighters.map((t, j) =>
      j !== i && canHit(f, t) ? applyDamage(t, damage, f.body.position, spec.knockback, time) : t,
    );
  });

  // Nobody walks through anybody.
  for (let i = 0; i < fighters.length; i++)
    for (let j = i + 1; j < fighters.length; j++) [fighters[i], fighters[j]] = separate(fighters[i], fighters[j]);

  // The hand: no grabbing during a blow; a defeated robot drops what it has.
  const player = fighters[0];
  let hand = world.hand;
  let vehicles = world.vehicles;
  if (player.defeatedAt !== null) {
    if (hand.vehicle !== null) vehicles = wreckVehicle(vehicles, hand.vehicle, time);
    if (hand.phase !== 'idle') hand = { ...createHand(), grabHeld: hand.grabHeld };
  } else {
    const handCmd = player.attack.phase === 'idle' ? cmd : { ...cmd, grab: false };
    const carried = stepCarry(hand, vehicles, player.body, handCmd, board, time);
    hand = carried.hand;
    vehicles = carried.vehicles;
  }

  // Thrown vehicles fly and may hit fighters.
  const flown = stepFlights(
    vehicles,
    board,
    world.colliders,
    time,
    fighters.map((f) => {
      const b = FIGHTERS[f.kind].body;
      return {
        position: f.body.position,
        y: f.body.y,
        radius: b.radius,
        height: b.height,
        alive: f.defeatedAt === null,
      };
    }),
  );
  for (const h of flown.hits) {
    fighters[h.fighter] = applyDamage(fighters[h.fighter], h.damage, h.from, FIGHTERS.robot.attack.knockback, time);
  }

  fighters = fighters.map((f) => regenerate(f, dt, time));

  const actors = fighters
    .filter((f) => f.defeatedAt === null)
    .map((f) => ({ position: f.body.position, y: f.body.y, radius: FIGHTERS[f.kind].body.radius }));

  // No draws: if the last enemy falls, the player wins, even when the robot falls in the same step.
  let match = world.match;
  if (match.phase === 'fighting') {
    const enemies = fighters.slice(1);
    if (enemies.length > 0 && enemies.every((f) => f.defeatedAt !== null)) match = { phase: 'won', since: time };
    else if (fighters[0].defeatedAt !== null) match = { phase: 'lost', since: time };
  }

  const collected = stepCrates(world.crates, fighters, board, time, match.phase === 'fighting');

  return {
    ...world,
    time,
    fighters: collected.fighters,
    crates: collected.crates,
    hand,
    match,
    vehicles: stepVehicles(
      stepTraffic(flown.vehicles, board, world.lanes, actors, time, dt),
      board,
      world.lanes,
      actors,
      time,
    ),
  };
}
