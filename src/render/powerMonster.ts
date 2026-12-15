import * as THREE from 'three';
import { type AttackState, FIGHTERS } from '../sim/fighters';
import type { RobotState } from '../sim/robot';
import type { EnemyModel } from './enemies';
import { createEnemyKit, limb, mergeBoxes, type Part, reshape, swing, taper } from './enemyKit';

// The power monster from the child's drawing (docs/potwor-mocy.jpg): violet, no head, the body a triangle
// standing on its tip with four slanted blue slits, two long bent arms with three white-tipped fingers and
// three legs: two with a knee drawn out into a spike and a straight one under the tip.
// Laid out at 100 drawing pixels = 1 unit. The origin is the centre of the fighter's circle; it faces −z,
// so the left side of the drawing is its right side (+x).

const SKIN = '#7a63ee';
const LIMB = '#8a74f6';
const CLAW = '#f4f2ea';
const SLIT = '#45b8ea';
const SLIT_EDGE = '#241a5c';

/** Makes the monster 16 m tall, the tallest of all so far. */
const SCALE = 1.09;
/** Height of the health bar above the ground (m). */
const BAR_HEIGHT = 15.6 * SCALE;
/** Share of the wind-up spent raising the arms; the rest is the blow, so the claws land at the strike. */
const RAISE_PART = 0.8;
/** How long after the strike the body takes to come back (s). */
const RETURN_TIME = 0.5;
/** How long after a take-off the legs and arms take to spread (s). */
const SPREAD_TIME = 0.25;
/** How long after a landing the body takes to come back up (s). */
const LANDING_TIME = 0.45;

/** The body from the tip up: y, half of the width, half of the depth there. */
const BODY: [number, number, number][] = [
  [7.5, 0.3, 0.35],
  [8.5, 0.85, 0.8],
  [10.5, 2, 1.35],
  [12.6, 3.45, 1.85],
  [13.9, 4.4, 2.1],
  [14.6, 4.25, 1.9],
];

/** The slits as drawn (seen from the front): both ends and the width, in pixels of the original photo. */
const SLITS: { from: [number, number]; to: [number, number]; width: number }[] = [
  { from: [737, 300], to: [905, 592], width: 52 },
  { from: [860, 285], to: [965, 490], width: 36 },
  { from: [1072, 255], to: [1045, 468], width: 30 },
  { from: [1247, 255], to: [1115, 520], width: 48 },
];
/** The photo's pixel at x = 0, y = 0. */
const ORIGIN = { x: 985, y: 1640 };

/** Arms: shoulder, elbow, forearm and wrist of the right one (+x), each with its thickness; the left is thinner. */
const ARM: { at: THREE.Vector3; size: number }[] = [
  { at: new THREE.Vector3(3.3, 12.9, 0), size: 1.15 },
  { at: new THREE.Vector3(5.2, 11.8, -0.9), size: 1.25 },
  { at: new THREE.Vector3(6.4, 10, -2), size: 0.95 },
  { at: new THREE.Vector3(6.8, 8.4, -2.9), size: 0.6 },
];

/** Points the parts turn around. */
const WAIST = new THREE.Vector3(0, 8, 0);
const HIP = new THREE.Vector3(1.7, 10.6, 0);
const KNEE = new THREE.Vector3(5, 7.2, -1);
const X = new THREE.Vector3(1, 0, 0);
const Y = new THREE.Vector3(0, 1, 0);
const Z = new THREE.Vector3(0, 0, 1);

export function createPowerMonster(): EnemyModel {
  const kit = createEnemyKit(SCALE, BAR_HEIGHT);
  const { group, model, add, detail, parts } = kit;
  const body: Part[] = [];
  /** The part made by the last `add`. */
  const last = () => parts[parts.length - 1];

  // Body: one slab between each two heights.
  BODY.slice(1).forEach(([y1, w1, d1], i) => {
    const [y0, w0, d0] = BODY[i];
    const g = taper(w0 * 2, d0 * 2, w1 * 2, d1 * 2, y1 - y0).rotateX(-Math.PI / 2);
    add(g, SKIN, 0, (y0 + y1) / 2, 0, 0, 0, 0, { x: (w0 + w1) / 2, y: (y1 - y0) / 2, z: (d0 + d1) / 2 });
    body.push(last());
  });
  // The pointed upper corners.
  for (const s of [-1, 1]) {
    add(new THREE.ConeGeometry(0.4, 1, 4), SKIN, s * 3.85, 14.8, 0, 0, 0, -s * 0.35);
    body.push(last());
  }

  const slits = SLITS.map(({ from, to, width }) => {
    const a = fromPhoto(from);
    const b = fromPhoto(to);
    const centre = a.clone().add(b).divideScalar(2);
    const edge = add(slit(a, b, width / 100 + 0.16, 0.06, centre), SLIT_EDGE, centre.x, centre.y, 0);
    body.push(last());
    return detail(edge, slit(a, b, width / 100, 0.14, centre), SLIT, 0, 0, 0).material as THREE.MeshStandardMaterial;
  });
  const glow = new THREE.Color(SLIT);

  // Arms: pivot at the shoulder; the fingers with their claws go with them.
  const arms = ([-1, 1] as const).map((side) => {
    const thickness = side > 0 ? 1 : 0.8;
    const shoulder = onSide(ARM[0].at, side);
    const points = ARM.map(({ at }) => onSide(at, side).sub(shoulder));
    const bars = ARM.slice(1).map(({ size }, i) =>
      limb(points[i], points[i + 1], ARM[i].size * thickness, size * thickness, Z),
    );
    const wrist = points[points.length - 1];
    const tips: THREE.Vector3[] = [];
    for (const k of [-1, 0, 1]) {
      // Each finger first spreads out, then hangs down.
      const knuckle = wrist.clone().add(new THREE.Vector3(k * 0.75, k === 0 ? -0.6 : -0.5, k === 0 ? -0.35 : 0));
      const tip = knuckle.clone().add(new THREE.Vector3(k * 0.05, -0.95, -0.1));
      bars.push(limb(wrist, knuckle, 0.36, 0.36, Z), limb(knuckle, tip, 0.36, 0.3, Z));
      tips.push(tip);
    }
    const mesh = add(mergeBoxes(bars), LIMB, shoulder.x, shoulder.y, shoulder.z);
    const part = last();
    body.push(part);
    for (const tip of tips) {
      const claw = detail(mesh, new THREE.ConeGeometry(0.24, 0.65, 4), CLAW, tip.x, tip.y - 0.35, tip.z);
      claw.rotation.x = Math.PI;
    }
    return { part, side, shoulder };
  });

  // Bent legs: pivot at the hip; the shin goes on above the knee as a spike.
  const legs: { mesh: THREE.Mesh; offset: number; side: number }[] = ([-1, 1] as const).map((side) => {
    const thickness = side > 0 ? 1 : 0.8;
    const hip = onSide(HIP, side);
    const knee = onSide(KNEE, side).sub(hip);
    const foot = new THREE.Vector3(knee.x + side * 0.15, -HIP.y, knee.z);
    const top = new THREE.Vector3(knee.x, knee.y + 0.7, knee.z);
    const spike = new THREE.ConeGeometry(0.72 * thickness, 1.3, 4, 1).rotateY(Math.PI / 4);
    spike.translate(top.x, top.y + 0.65, top.z);
    const shin = taper(1.2 * thickness, 1.2 * thickness, 1.05 * thickness, 1.05 * thickness, top.y - foot.y);
    shin.rotateX(-Math.PI / 2).translate(knee.x, (top.y + foot.y) / 2, knee.z);
    const mesh = add(
      mergeBoxes([limb(new THREE.Vector3(), knee, 0.9 * thickness, 1.1 * thickness, Z), shin, spike]),
      LIMB,
      hip.x,
      hip.y,
      hip.z,
    );
    return { mesh, offset: side > 0 ? 0 : 1 / 3, side };
  });
  // The straight leg under the tip stands a little behind the other two, like the third leg of a stool.
  const straight = limb(new THREE.Vector3(), new THREE.Vector3(0, -WAIST.y + 0.2, 1.4), 0.65, 1);
  legs.push({ mesh: add(straight, LIMB, 0, WAIST.y, 0), offset: 2 / 3, side: 0 });

  return {
    group,
    barAnchor: kit.barAnchor,
    update(prev, curr, alpha, time) {
      kit.place(prev, curr, alpha);
      if (kit.breakUp(curr, time)) return;
      kit.restore(); // the pose below is built anew from the resting one

      const c = curr.body;
      const moving = Math.min(1, Math.hypot(c.velocity.x, c.velocity.z) / FIGHTERS.powerMonster.body.walkSpeed);
      const phase = c.stridePhase * Math.PI * 2;
      // Three legs take turns, a third of a stride apart.
      const { air, crouch } = jumpPose(c);
      const walk = moving * (1 - air);
      for (const { mesh, offset, side } of legs) {
        mesh.rotation.x = 0.26 * walk * Math.sin(phase + offset * Math.PI * 2) - (side === 0 ? 0.5 : 0.25) * air;
        mesh.rotation.z = 0.4 * side * air;
      }
      model.position.y = 0.2 * walk * Math.abs(Math.cos(phase * 1.5));

      const { arm, inward, lean, power } = slamPose(curr.attack, time);
      for (const { part, side, shoulder } of arms) {
        const idle = 0.05 * Math.sin(time * 1.8 + side) + 0.12 * moving * Math.sin(phase + (side > 0 ? Math.PI : 0));
        swing(part, shoulder, X, idle + arm + 0.5 * air);
        swing(part, shoulder, Z, 0.7 * side * air);
        swing(part, shoulder, Y, inward * side);
      }
      const sway = 0.03 * Math.sin(time * 1.3) + 0.05 * moving * Math.sin(phase);
      for (const p of body) {
        swing(p, WAIST, X, lean);
        swing(p, WAIST, Y, sway);
        p.mesh.position.y -= crouch; // the legs stay on the ground
      }

      kit.flash(curr, time);
      const shine = 0.35 + 0.08 * Math.sin(time * 3) + power;
      for (const m of slits) {
        m.emissive.r = Math.max(m.emissive.r, glow.r * shine);
        m.emissive.g = Math.max(m.emissive.g, glow.g * shine);
        m.emissive.b = Math.max(m.emissive.b, glow.b * shine);
      }
    },
  };
}

/** The jump: `air` 0…1 = legs and arms spread, `crouch` = how far the body sinks after a landing. */
function jumpPose({ grounded, vy, sinceLanding, landingSpeed }: RobotState): { air: number; crouch: number } {
  const { jumpSpeed, gravity } = FIGHTERS.powerMonster.body;
  if (!grounded) return { air: Math.min(1, Math.max(0, (jumpSpeed - vy) / gravity / SPREAD_TIME)), crouch: 0 };
  const u = Math.min(1, sinceLanding / LANDING_TIME);
  const strength = Math.min(1, landingSpeed / jumpSpeed);
  return { air: strength * (1 - Math.min(1, u * 3)), crouch: 1.1 * strength * Math.sin(Math.PI * Math.sqrt(u)) };
}

interface SlamPose {
  /** Turn of both arms at the shoulders (+ = forward and up). */
  arm: number;
  /** Turn of the arms towards each other. */
  inward: number;
  /** Turn of the body around its tip (+ = back). */
  lean: number;
  /** Extra glow of the slits. */
  power: number;
}

const REST: SlamPose = { arm: 0, inward: 0, lean: 0, power: 0 };
const RAISED: SlamPose = { arm: 2.1, inward: 0.1, lean: 0.14, power: 1.6 };
const STRUCK: SlamPose = { arm: 0.5, inward: 0.9, lean: -0.24, power: 0.6 };

const mix = (from: SlamPose, to: SlamPose, u: number): SlamPose => ({
  arm: from.arm + (to.arm - from.arm) * u,
  inward: from.inward + (to.inward - from.inward) * u,
  lean: from.lean + (to.lean - from.lean) * u,
  power: from.power + (to.power - from.power) * u,
});

/** The blow: both arms go up high while the slits light up, then slam down in front at the strike. */
function slamPose(a: AttackState, time: number): SlamPose {
  if (a.phase === 'windup') {
    const u = Math.min(1, Math.max(0, (time - a.since) / FIGHTERS.powerMonster.attack.windup));
    if (u < RAISE_PART) return mix(REST, RAISED, Math.sin(((u / RAISE_PART) * Math.PI) / 2));
    return mix(RAISED, STRUCK, ((u - RAISE_PART) / (1 - RAISE_PART)) ** 2);
  }
  const back = Math.max(0, (time - a.struckAt) / RETURN_TIME);
  return back < 1 ? mix(STRUCK, REST, back * back * (3 - 2 * back)) : REST;
}

const onSide = (v: THREE.Vector3, side: number) => new THREE.Vector3(v.x * side, v.y, v.z);

const fromPhoto = ([px, py]: [number, number]) => new THREE.Vector2((ORIGIN.x - px) / 100, (ORIGIN.y - py) / 100);

/** How far the front of the body is from its middle at height `y`. */
function frontDepth(y: number): number {
  const i = Math.max(
    1,
    BODY.findIndex(([top]) => top >= y),
  );
  const [y0, , d0] = BODY[i - 1];
  const [y1, , d1] = BODY[i];
  return d0 + ((d1 - d0) * (y - y0)) / (y1 - y0);
}

/** A pointed slit from `a` to `b`, lying on the front of the body and standing out by `rise`; x, y around `centre`. */
function slit(a: THREE.Vector2, b: THREE.Vector2, width: number, rise: number, centre: THREE.Vector2) {
  const along = b.clone().sub(a);
  const across = new THREE.Vector2(-along.y, along.x).normalize();
  const point = (t: number, side: number) =>
    a
      .clone()
      .addScaledVector(along, t)
      .addScaledVector(across, (side * width * Math.sin(Math.PI * t)) / 2);
  const steps = [0, 0.15, 0.3, 0.5, 0.7, 0.85];
  const outline = [...steps.map((t) => point(t, 1)), ...steps.map((t) => point(1 - t, -1))];
  const g = new THREE.ExtrudeGeometry(new THREE.Shape(outline), { depth: 0.3, bevelEnabled: false });
  return reshape(g, (v) => {
    v.z -= frontDepth(v.y) + rise;
    v.x -= centre.x;
    v.y -= centre.y;
  });
}
