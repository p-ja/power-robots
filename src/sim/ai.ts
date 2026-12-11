import { canHit } from './combat';
import { FIGHTERS } from './fighters';
import { clamp } from './math';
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

const wrapAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** The computer's command for fighter `index`: turn to the player, walk up, strike when in reach. */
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
  const approach = gap > spec.attack.reach * CLOSE_IN && Math.abs(turn) < WALK_CONE;
  return {
    ...IDLE_COMMAND,
    forward: approach ? 1 : 0,
    run: approach && dist > RUN_BEYOND,
    // Re-pressed every other step at most: a fresh press is needed for each blow.
    attack: canHit(me, player) && !me.attack.held,
    yawDelta: clamp(turn, -maxTurn, maxTurn),
  };
}
