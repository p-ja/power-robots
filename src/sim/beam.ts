import { type Solid, toLocal } from './collision';
import { applyDamage } from './combat';
import { type BeamSpec, type Fighter, FIGHTERS } from './fighters';
import { forwardFromYaw, type Vec3 } from './math';
import type { RobotState } from './robot';

// The beam: a straight line from the shooter's head, stopped by buildings and the ground.

/** Where the beam of a fighter standing like `body` starts. */
export function muzzle(body: RobotState, spec: BeamSpec): Vec3 {
  const f = forwardFromYaw(body.yaw);
  const { height, forward } = spec.muzzle;
  return { x: body.position.x + f.x * forward, y: body.y + height, z: body.position.z + f.z * forward };
}

const along = (from: Vec3, to: Vec3, t: number): Vec3 => ({
  x: from.x + (to.x - from.x) * t,
  y: from.y + (to.y - from.y) * t,
  z: from.z + (to.z - from.z) * t,
});

/** Share of the segment `from`–`to` before it enters a building or the ground; 1 = nothing in the way. */
function clearShare(from: Vec3, to: Vec3, solids: Solid[]): number {
  let share = to.y < 0 ? from.y / (from.y - to.y) : 1;
  for (const b of solids) {
    const p = toLocal(from, b);
    const q = toLocal(to, b);
    let enter = 0;
    let leave = 1;
    // The building is the overlap of three slabs: its width, its depth and its height.
    const slabs = [
      [p.x, q.x, -b.width / 2, b.width / 2],
      [p.z, q.z, -b.depth / 2, b.depth / 2],
      [from.y, to.y, 0, b.height],
    ];
    for (const [start, end, min, max] of slabs) {
      const d = end - start;
      if (Math.abs(d) < 1e-9) {
        if (start <= min || start >= max) leave = -1;
        continue;
      }
      const t0 = (min - start) / d;
      const t1 = (max - start) / d;
      enter = Math.max(enter, Math.min(t0, t1));
      leave = Math.min(leave, Math.max(t0, t1));
    }
    if (enter < leave) share = Math.min(share, enter);
  }
  return share;
}

/** Where a beam shot from `from` through `aim` ends: at a building, on the ground or after `range` metres. */
export function rayEnd(from: Vec3, aim: Vec3, range: number, solids: Solid[]): Vec3 {
  const length = Math.hypot(aim.x - from.x, aim.y - from.y, aim.z - from.z);
  const far = along(from, aim, range / Math.max(length, 1e-6));
  return along(from, far, clearShare(from, far, solids));
}

/** The point where a beam `radius` thick from `from` to `to` enters the target's body, or null when it misses. */
export function rayHits(from: Vec3, to: Vec3, radius: number, target: Fighter): Vec3 | null {
  const spec = FIGHTERS[target.kind].body;
  const { position, y } = target.body;
  const r = spec.radius + radius;
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const ox = from.x - position.x;
  const oz = from.z - position.z;
  // Seen from above: where the line is inside the circle.
  const a = dx * dx + dz * dz;
  const c = ox * ox + oz * oz - r * r;
  let t0 = 0;
  let t1 = 1;
  if (a < 1e-9) {
    if (c > 0) return null;
  } else {
    const b = ox * dx + oz * dz;
    const root = b * b - a * c;
    if (root <= 0) return null;
    t0 = Math.max(0, (-b - Math.sqrt(root)) / a);
    t1 = Math.min(1, (-b + Math.sqrt(root)) / a);
    if (t0 > t1) return null;
  }
  // From the side: whether it is between the feet and the head somewhere there.
  const enter = along(from, to, t0);
  const leave = along(from, to, t1);
  if (Math.max(enter.y, leave.y) < y - radius || Math.min(enter.y, leave.y) > y + spec.height + radius) return null;
  return enter;
}

/** The middle of a fighter's body: what beams are aimed at. */
const middle = (f: Fighter): Vec3 => ({
  x: f.body.position.x,
  y: f.body.y + FIGHTERS[f.kind].body.height / 2,
  z: f.body.position.z,
});

/** Whether no building stands between the shooter's muzzle and the middle of the target. */
export function seesTarget(shooter: Fighter, spec: BeamSpec, target: Fighter, solids: Solid[]): boolean {
  return clearShare(muzzle(shooter.body, spec), middle(target), solids) === 1;
}

/** Locks the aim of a charging beam on `target`, `lock` seconds before the shot; from then on it does not change. */
export function aimBeam(shooter: Fighter, target: Fighter, time: number): Fighter {
  const spec = FIGHTERS[shooter.kind].beam;
  const a = shooter.attack;
  if (!spec || !a.beam || a.phase !== 'windup' || a.aim || shooter.defeatedAt !== null) return shooter;
  if (time - a.since < spec.windup - spec.lock - 1e-9) return shooter;
  return { ...shooter, attack: { ...a, aim: middle(target) } };
}

/** Shoots the beam of fighter `index` at its locked aim: the first fighter in its way is hit and stops it. */
export function shootBeam(fighters: Fighter[], index: number, solids: Solid[], time: number): Fighter[] {
  const shooter = fighters[index];
  const spec = FIGHTERS[shooter.kind].beam;
  const aim = shooter.attack.aim;
  if (!spec || !aim || shooter.defeatedAt !== null) return fighters;
  const from = muzzle(shooter.body, spec);
  let to = rayEnd(from, aim, spec.maxRange, solids);
  let struck = -1;
  fighters.forEach((t, j) => {
    if (j === index || t.defeatedAt !== null) return;
    const at = rayHits(from, to, spec.radius, t);
    if (!at) return;
    to = at; // whoever stands farther is behind this one
    struck = j;
  });
  return fighters.map((f, j) => {
    if (j === index) return { ...f, shot: { from, to, at: time } };
    return j === struck ? applyDamage(f, spec.damage, shooter.body.position, spec.knockback, time) : f;
  });
}
