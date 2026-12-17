import { type AttackSpec, type AttackState, type Fighter, FIGHTERS } from './fighters';
import { forwardFromYaw, type Vec2 } from './math';

/** One step of a blow: a fresh press (when `canStart`) begins the wind-up; `strike` is true on the step the blow lands. */
export function stepAttack(
  a: AttackState,
  spec: Pick<AttackSpec, 'windup' | 'recover'>,
  attack: boolean,
  time: number,
  canStart: boolean,
): { attack: AttackState; strike: boolean } {
  const pressed = attack && !a.held;
  let next: AttackState = { ...a, held: attack };
  let strike = false;
  if (a.phase === 'idle' && pressed && canStart) {
    next = { ...next, phase: 'windup', since: time, side: a.side === 'right' ? 'left' : 'right' };
  } else if (a.phase === 'windup' && time - a.since >= spec.windup - 1e-9) {
    next = { ...next, phase: 'recover', since: time, struckAt: time };
    strike = true;
  } else if (a.phase === 'recover' && time - a.since >= spec.recover - 1e-9) {
    next = { ...next, phase: 'idle', since: time };
  }
  return { attack: next, strike };
}

/** Whether `target` is where `attacker`'s blow lands: in reach, in front, at about the same height. */
export function canHit(attacker: Fighter, target: Fighter): boolean {
  if (attacker.defeatedAt !== null || target.defeatedAt !== null) return false;
  const spec = FIGHTERS[attacker.kind].attack;
  const a = attacker.body;
  const t = target.body;
  if (Math.abs(a.y - t.y) >= spec.maxDrop) return false;
  const dx = t.position.x - a.position.x;
  const dz = t.position.z - a.position.z;
  const dist = Math.hypot(dx, dz);
  if (dist - FIGHTERS[target.kind].body.radius > spec.reach) return false;
  if (dist < 1e-6 || spec.cone >= Math.PI) return true;
  const f = forwardFromYaw(a.yaw);
  return (dx * f.x + dz * f.z) / dist >= Math.cos(spec.cone);
}

/** Takes `amount` health from `target`, pushing it away from `from` at `knockback` m/s; at 0 it is defeated. */
export function applyDamage(target: Fighter, amount: number, from: Vec2, knockback: number, time: number): Fighter {
  if (target.defeatedAt !== null) return target;
  const health = Math.max(0, target.health - amount);
  const dx = target.body.position.x - from.x;
  const dz = target.body.position.z - from.z;
  const d = Math.hypot(dx, dz);
  const push = d > 1e-6 ? { x: (dx / d) * knockback, z: (dz / d) * knockback } : { x: 0, z: 0 };
  return {
    ...target,
    health,
    hitAt: time,
    defeatedAt: health === 0 ? time : null,
    body: { ...target.body, velocity: { x: target.body.velocity.x + push.x, z: target.body.velocity.z + push.z } },
  };
}

/** Slowly wins health back, once enough time has passed since the last blow taken. */
export function regenerate(f: Fighter, dt: number, time: number): Fighter {
  const spec = FIGHTERS[f.kind];
  if (!spec.regen || f.defeatedAt !== null || f.health >= spec.maxHealth) return f;
  if (time - f.hitAt < spec.regen.delay) return f;
  return { ...f, health: Math.min(spec.maxHealth, f.health + spec.regen.rate * dt) };
}

/** Pushes two fighters apart so their circles do not overlap (each moves half), when they are at about the same height. */
export function separate(a: Fighter, b: Fighter): [Fighter, Fighter] {
  if (a.defeatedAt !== null || b.defeatedAt !== null) return [a, b];
  const sa = FIGHTERS[a.kind].body;
  const sb = FIGHTERS[b.kind].body;
  if (Math.abs(a.body.y - b.body.y) >= Math.min(sa.height, sb.height)) return [a, b];
  const dx = b.body.position.x - a.body.position.x;
  const dz = b.body.position.z - a.body.position.z;
  const d = Math.hypot(dx, dz);
  const overlap = sa.radius + sb.radius - d;
  if (overlap <= 0) return [a, b];
  const nx = d > 1e-6 ? dx / d : 1;
  const nz = d > 1e-6 ? dz / d : 0;
  const h = overlap / 2;
  const move = (f: Fighter, s: number): Fighter => ({
    ...f,
    body: { ...f.body, position: { x: f.body.position.x + nx * h * s, z: f.body.position.z + nz * h * s } },
  });
  return [move(a, -1), move(b, 1)];
}
