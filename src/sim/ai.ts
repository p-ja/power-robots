import { canHit } from './combat';
import { pushOutOfRect, wallsAt } from './collision';
import { type Fighter, FIGHTERS } from './fighters';
import { clamp, forwardFromYaw } from './math';
import type { Command } from './robot';
import type { World } from './world';

export const IDLE_COMMAND: Command = {
  forward: 0,
  strafe: 0,
  run: false,
  jump: false,
  grab: false,
  attack: false,
  yawDelta: 0,
  pitchDelta: 0,
};

/** Beyond this distance (m) the computer runs towards the player. */
const RUN_BEYOND = 40;
/** Stops walking once the player's circle is within this share of its reach. */
const CLOSE_IN = 0.8;
/** Walks only while facing within this angle of the player (rad); otherwise turns first. */
const WALK_CONE = 1;

/** Jumps only while facing within this angle of the player (rad). */
const JUMP_CONE = 0.3;
/** Jumps at a wall this close ahead (m). */
const WALL_AHEAD = 3;
/** Seconds on the ground between two leaps towards a distant player. */
const LEAP_PAUSE = 3;

const wrapAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/**
 * Whether a fighter that can jump should do it now, while walking towards the player `gap` metres away: onto
 * a building in its way, or a leap across open ground that ends before the player, who can then still step back.
 */
function wantsJump(world: World, me: Fighter, player: Fighter, gap: number): boolean {
  const { body: spec, attack } = FIGHTERS[me.kind];
  const { position, velocity, yaw, y, sinceLanding } = me.body;
  const f = forwardFromYaw(yaw);
  const ahead = { x: position.x + f.x * WALL_AHEAD, z: position.z + f.z * WALL_AHEAD };
  if (wallsAt(world.colliders, y).some((b) => pushOutOfRect(ahead, spec.radius, b) !== null)) return true;
  const flight = (Math.hypot(velocity.x, velocity.z) * 2 * spec.jumpSpeed) / spec.gravity;
  return sinceLanding >= LEAP_PAUSE && player.body.y === y && gap - flight > attack.reach * CLOSE_IN;
}

/**
 * The computer's command for fighter `index`: turn to the player, walk up, strike when in reach.
 * One that can jump also gets over buildings, follows the player onto roofs and leaps closer.
 */
export function aiCommand(world: World, index: number, dt: number): Command {
  const me = world.fighters[index];
  const player = world.fighters[0];
  if (world.match.phase !== 'fighting' || me.defeatedAt !== null || player.defeatedAt !== null) return IDLE_COMMAND;
  const spec = FIGHTERS[me.kind];
  const dx = player.body.position.x - me.body.position.x;
  const dz = player.body.position.z - me.body.position.z;
  const dist = Math.hypot(dx, dz);
  const turn = dist > 1e-6 ? wrapAngle(Math.atan2(-dx, -dz) - me.body.yaw) : 0;
  const maxTurn = spec.turnRate * dt;
  const gap = dist - FIGHTERS[player.kind].body.radius;
  const jumper = spec.body.jumpSpeed > 0;
  // Standing close is no use below a player on a high roof (or above one on the ground).
  const outOfHeight =
    jumper && player.body.grounded && Math.abs(player.body.y - me.body.y) >= spec.attack.maxDrop && dist > 1;
  const approach = (outOfHeight || gap > spec.attack.reach * CLOSE_IN) && Math.abs(turn) < WALK_CONE;
  const ready = jumper && me.body.grounded && me.attack.phase === 'idle';
  return {
    ...IDLE_COMMAND,
    forward: approach ? 1 : 0,
    run: approach && dist > RUN_BEYOND,
    jump: ready && approach && Math.abs(turn) < JUMP_CONE && wantsJump(world, me, player, gap),
    // Re-pressed every other step at most: a fresh press is needed for each blow.
    attack: canHit(me, player) && !me.attack.held && me.body.grounded,
    yawDelta: clamp(turn, -maxTurn, maxTurn),
  };
}
