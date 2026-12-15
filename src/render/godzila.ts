import * as THREE from 'three';
import { type AttackState, FIGHTERS } from '../sim/fighters';
import type { EnemyModel } from './enemies';
import { createEnemyKit, mergeBoxes, type Part, reshape, swing, taper } from './enemyKit';

// Godzila from the child's drawing (docs/godzila.jpg): dark blue-green, the body sloping from the head down to
// a long thick tail, uneven red spikes from the head to the tip of the tail, pointed toothless jaws wide open,
// a yellow eye, two long arms with three big claws and two long thin legs.
// Laid out at 100 drawing pixels = 1 unit. The origin is the centre of the fighter's circle; it faces −z.

const SKIN = '#2f7f90';
const LIMB = '#3b8fa0';
const SPIKE = '#ff5f55';
const CLAW = '#f1efe6';
const EYE = '#f2dc2e';
const PUPIL = '#1b1b1b';

/** Makes Godzila 15 m tall, taller than the robot (12 m) and the tyrannosaurus (13 m). */
const SCALE = 2.04;
/** Height of the health bar above the ground (m). */
const BAR_HEIGHT = 7.8 * SCALE;
/** Share of the wind-up spent raising the arm; the rest is the blow, so the claws land at the strike. */
const RAISE_PART = 0.8;
/** How long after the strike the body takes to come back (s). */
const RETURN_TIME = 0.5;

/** Points of the spine from the head to the tip of the tail: z, y, width, height of the body there. */
const SPINE: [number, number, number, number][] = [
  [-1.6, 6.2, 0.8, 0.7],
  [-0.9, 5.7, 1.1, 1],
  [-0.15, 5.05, 1.8, 1.65],
  [0.65, 4.25, 2.1, 2],
  [1.4, 3.4, 1.7, 1.6],
  [2, 2.45, 1.2, 1.2],
  [2.65, 1.6, 0.9, 0.9],
  [3.4, 0.85, 0.65, 0.6],
  [4, 0.45, 0.45, 0.45],
  [4.4, 0.42, 0.25, 0.3],
];
/** Segments from this one on are the tail. */
const TAIL_FROM = 4;

/** Outlines of the spikes in drawing pixels; the first and the last point lie on the back, the sharpest tip is `tip`. */
const SPIKES: { outline: [number, number][]; tip: number }[] = [
  { outline: [[112, 350], [165, 260], [180, 350]], tip: 1 }, // prettier-ignore
  { outline: [[185, 355], [233, 280], [235, 378]], tip: 1 }, // prettier-ignore
  { outline: [[237, 378], [315, 312], [320, 415]], tip: 1 }, // prettier-ignore
  { outline: [[330, 425], [410, 363], [422, 433], [453, 440], [450, 490]], tip: 1 }, // prettier-ignore
  { outline: [[455, 490], [563, 458], [512, 555]], tip: 1 }, // prettier-ignore
  { outline: [[512, 555], [590, 590], [512, 632]], tip: 1 }, // prettier-ignore
  { outline: [[515, 636], [592, 645], [550, 755]], tip: 1 }, // prettier-ignore
  { outline: [[560, 780], [647, 753], [600, 850]], tip: 1 }, // prettier-ignore
  { outline: [[605, 855], [645, 826], [632, 890]], tip: 1 }, // prettier-ignore
  { outline: [[645, 905], [668, 868], [678, 892], [692, 890], [690, 915]], tip: 1 }, // prettier-ignore
];
/** Spikes from this one on sit on the tail. */
const TAIL_SPIKES_FROM = 6;
/** Width of a spike at its base; it narrows to an edge at the tip. */
const SPIKE_WIDTH = 0.55;
/** How deep a spike's base sinks into the back. */
const SPIKE_ROOT = 0.3;
/** The drawing's pixel at z = 0, y = 0. */
const ORIGIN = { x: 300, y: 980 };

/** Points the parts turn around. */
const HIPS = new THREE.Vector3(0, 3.6, 0.6);
const JAW_HINGE = new THREE.Vector3(0, 6.25, -1.9);
const SHOULDER = new THREE.Vector3(0.95, 5, -0.6);
const X = new THREE.Vector3(1, 0, 0);
const Y = new THREE.Vector3(0, 1, 0);

export function createGodzila(): EnemyModel {
  const kit = createEnemyKit(SCALE, BAR_HEIGHT);
  const { group, model, add, detail, parts } = kit;
  const upperBody: Part[] = [];
  const tail: Part[] = [];
  /** The part made by the last `add`. */
  const last = () => parts[parts.length - 1];

  // Body and tail: one tapering block between each two points of the spine.
  SPINE.slice(1).forEach(([z1, y1, w1, h1], i) => {
    const [z0, y0, w0, h0] = SPINE[i];
    const length = Math.hypot(z1 - z0, y1 - y0);
    const half = { x: (w0 + w1) / 4, y: (h0 + h1) / 4, z: length / 2 };
    // A little longer than the gap, to close the wedge on the outside of a bend.
    const g = taper(w0, h0, w1, h1, length + 0.2);
    add(g, SKIN, 0, (y0 + y1) / 2, (z0 + z1) / 2, Math.atan2(y0 - y1, z1 - z0), 0, 0, half);
    (i >= TAIL_FROM ? tail : upperBody).push(last());
  });

  SPIKES.forEach(({ outline, tip }, i) => {
    const { geometry, y, z, half } = spike(outline, tip);
    add(geometry, SPIKE, 0, y, z, 0, 0, 0, half);
    (i >= TAIL_SPIKES_FROM ? tail : upperBody).push(last());
  });

  // Head: a small skull with the eyes and two long pointed jaws, wide open.
  const skull = add(taper(0.75, 0.7, 0.85, 0.75, 0.7), SKIN, 0, 6.25, -1.8, 0, 0, 0, { x: 0.4, y: 0.35, z: 0.35 });
  upperBody.push(last());
  for (const s of [-1, 1]) {
    const eye = detail(skull, new THREE.SphereGeometry(0.2, 12, 8), EYE, s * 0.39, 0.14, -0.1);
    eye.scale.set(0.45, 1.1, 0.8);
    detail(skull, new THREE.BoxGeometry(0.06, 0.2, 0.08), PUPIL, s * 0.47, 0.14, -0.12);
  }
  const jaw = (length: number, height: number, rx: number): Part => {
    const g = taper(0.1, 0.06, 0.78, height, length);
    g.translate(0, 0, -length / 2);
    add(g, SKIN, 0, JAW_HINGE.y, JAW_HINGE.z, rx, 0, 0, { x: 0.3, y: 0.2, z: length / 2 });
    upperBody.push(last());
    return last();
  };
  const upperJaw = jaw(1.4, 0.55, 0.9);
  const lowerJaw = jaw(1.4, 0.65, -0.9);

  // Long arms held out in front: pivot at the shoulder; the hand's three claws go with them.
  const arms = ([-1, 1] as const).map((side) => {
    const elbow = new THREE.Vector3(side * 0.2, -0.75, -0.75);
    const wrist = new THREE.Vector3(side * 0.1, -0.75, -1.9);
    const g = mergeBoxes([limb(new THREE.Vector3(), elbow, 0.42), limb(elbow, wrist, 0.34)]);
    const mesh = add(g, LIMB, side * SHOULDER.x, SHOULDER.y, SHOULDER.z);
    upperBody.push(last());
    for (const k of [-1, 0, 1]) {
      const finger = detail(mesh, new THREE.BoxGeometry(0.2, 0.2, 0.45), LIMB, wrist.x + k * 0.2, wrist.y, wrist.z);
      finger.geometry.translate(0, 0, -0.2);
      finger.rotation.set(k === 0 ? 0.2 : -0.15, -k * 0.6, 0);
      const claw = detail(finger, new THREE.ConeGeometry(0.16, 0.5, 4), CLAW, 0, 0, -0.62);
      claw.rotation.x = -Math.PI / 2;
    }
    return { part: last(), side };
  });

  // Legs: pivot at the hip (geometry hangs down), animated by rotation.x; the foot and claws go with them.
  const legs = ([-1, 1] as const).map((side) => {
    const thigh = new THREE.BoxGeometry(0.65, 1.1, 0.8);
    thigh.translate(0, -0.4, 0);
    const shin = new THREE.BoxGeometry(0.42, HIPS.y, 0.45);
    shin.translate(0, -HIPS.y / 2, 0);
    const foot = new THREE.BoxGeometry(0.62, 0.28, 0.85);
    foot.translate(0, -HIPS.y + 0.14, -0.25);
    const mesh = add(mergeBoxes([thigh, shin, foot]), LIMB, side * 0.95, HIPS.y, HIPS.z);
    for (const k of [-1, 0, 1]) {
      const claw = detail(mesh, new THREE.ConeGeometry(0.12, 0.5, 4), CLAW, k * 0.21, -HIPS.y + 0.13, -0.88);
      claw.rotation.set(-Math.PI / 2, 0, -k * 0.3);
    }
    return { mesh, side };
  });

  return {
    group,
    barAnchor: kit.barAnchor,
    update(prev, curr, alpha, time) {
      kit.place(prev, curr, alpha);
      if (kit.breakUp(curr, time)) return;
      kit.restore(); // the pose below is built anew from the resting one

      const c = curr.body;
      const moving = Math.min(1, Math.hypot(c.velocity.x, c.velocity.z) / FIGHTERS.godzila.body.walkSpeed);
      const phase = c.stridePhase * Math.PI * 2;
      for (const leg of legs) leg.mesh.rotation.x = 0.45 * moving * Math.sin(phase + (leg.side > 0 ? 0 : Math.PI));
      model.position.y = 0.15 * moving * Math.abs(Math.cos(phase));

      const { arm, lean, twist, gape } = clawPose(curr.attack, time);
      const blowSide = curr.attack.side === 'right' ? 1 : -1;
      for (const { part, side } of arms) {
        const idle = 0.08 * Math.sin(time * 2 + side) + 0.15 * moving * Math.sin(phase + (side > 0 ? Math.PI : 0));
        part.mesh.rotation.x = side === blowSide ? idle + arm : idle;
      }
      swing(upperJaw, JAW_HINGE, X, gape);
      swing(lowerJaw, JAW_HINGE, X, -gape);
      for (const p of upperBody) {
        swing(p, HIPS, X, lean);
        swing(p, HIPS, Y, twist * blowSide);
      }
      const sway = 0.06 * Math.sin(time * 1.5) + 0.1 * moving * Math.sin(phase);
      for (const p of tail) {
        swing(p, HIPS, X, Math.min(0, lean)); // balances the blow, but never digs into the ground
        swing(p, HIPS, Y, sway);
      }
      kit.flash(curr, time);
    },
  };
}

interface ClawPose {
  /** Turn of the striking arm at the shoulder (+ = up). */
  arm: number;
  /** Turn of the body around the hips (+ = back). */
  lean: number;
  /** Turn of the body towards the blow (− = the striking shoulder drawn back, for the right arm). */
  twist: number;
  /** Extra opening of each jaw. */
  gape: number;
}

const REST: ClawPose = { arm: 0, lean: 0, twist: 0, gape: 0 };
const RAISED: ClawPose = { arm: 1.7, lean: 0.14, twist: -0.3, gape: 0.12 };
const STRUCK: ClawPose = { arm: -0.35, lean: -0.22, twist: 0.35, gape: -0.45 };

const mix = (from: ClawPose, to: ClawPose, u: number): ClawPose => ({
  arm: from.arm + (to.arm - from.arm) * u,
  lean: from.lean + (to.lean - from.lean) * u,
  twist: from.twist + (to.twist - from.twist) * u,
  gape: from.gape + (to.gape - from.gape) * u,
});

/** The blow: one arm goes up high with the body drawn back, then the claws come down at the strike. */
function clawPose(a: AttackState, time: number): ClawPose {
  if (a.phase === 'windup') {
    const u = Math.min(1, Math.max(0, (time - a.since) / FIGHTERS.godzila.attack.windup));
    if (u < RAISE_PART) return mix(REST, RAISED, Math.sin(((u / RAISE_PART) * Math.PI) / 2));
    return mix(RAISED, STRUCK, ((u - RAISE_PART) / (1 - RAISE_PART)) ** 2);
  }
  const back = Math.max(0, (time - a.struckAt) / RETURN_TIME);
  return back < 1 ? mix(STRUCK, REST, back * back * (3 - 2 * back)) : REST;
}

/** A square bar of thickness `size` from `a` to `b`. */
function limb(a: THREE.Vector3, b: THREE.Vector3, size: number): THREE.BufferGeometry {
  const along = b.clone().sub(a);
  const length = along.length();
  const g = new THREE.BoxGeometry(size, size, length + size * 0.6);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), along.divideScalar(length)));
  const middle = a.clone().add(b).divideScalar(2);
  return g.translate(middle.x, middle.y, middle.z);
}

/** A spike traced from the drawing: wide where it grows out of the back, thin at the tip. */
function spike(outline: [number, number][], tip: number) {
  const points = outline.map(([px, py]) => new THREE.Vector2((px - ORIGIN.x) / 100, (ORIGIN.y - py) / 100));
  const top = points[tip].clone();
  // Two more points sink the base into the back, straight away from the tip.
  const first = points[0];
  const end = points[points.length - 1];
  const root = first.clone().add(end).divideScalar(2).sub(top).normalize().multiplyScalar(SPIKE_ROOT);
  points.push(end.clone().add(root), first.clone().add(root));
  const centre = points.reduce((sum, p) => sum.add(p), new THREE.Vector2()).divideScalar(points.length);
  const reach = Math.max(...points.map((p) => p.distanceTo(top)));
  const shape = new THREE.Shape(points.map((p) => p.clone().sub(centre)));
  const flat = new THREE.ExtrudeGeometry(shape, { depth: SPIKE_WIDTH, bevelEnabled: false });
  flat.translate(0, 0, -SPIKE_WIDTH / 2);
  // The outline is drawn in x, y: turn it so that the drawing's x runs along z.
  flat.rotateY(-Math.PI / 2);
  const geometry = reshape(flat, (v) => {
    v.x *= Math.hypot(v.z + centre.x - top.x, v.y + centre.y - top.y) / reach;
  });
  return { geometry, y: centre.y, z: centre.x, half: { x: SPIKE_WIDTH / 2, y: 0.4, z: 0.4 } };
}
