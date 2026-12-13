import * as THREE from 'three';
import { type AttackState, FIGHTERS } from '../sim/fighters';
import type { EnemyModel } from './enemies';
import { createEnemyKit, mergeBoxes, type Part } from './enemyKit';

// The tyrannosaurus from the child's drawing (docs/tyranozaur.jpg): orange, upright on two long legs, the body
// sloping from the head down to a tail that curls up at its tip, three brown marks on the back, tiny
// three-clawed arms, a yellow eye with a slit pupil and wide-open jaws with long teeth.
// Laid out at 100 drawing pixels = 1 unit. The origin is the centre of the fighter's circle; it faces −z.

const SKIN = '#f19040';
const LIMB = '#e58236';
const MARK = '#7a3226';
const TOOTH = '#ffffff';
const EYE = '#f2dc2e';
const PUPIL = '#1b1b1b';

/** Makes the tyrannosaurus 13 m tall, a little taller than the robot (12 m). */
const SCALE = 1.45;
/** Height of the health bar above the ground (m). */
const BAR_HEIGHT = 10.2 * SCALE;
/** Share of the wind-up spent rearing up; the rest is the lunge, so the jaws shut as the bite lands. */
const REAR_PART = 0.8;
/** How long after the bite the body takes to come back (s). */
const RETURN_TIME = 0.5;

/** Points of the spine from the neck to the tip of the tail: z, y, width, height of the body there. */
const SPINE: [number, number, number, number][] = [
  [-1.2, 8.2, 1.3, 1.3],
  [-0.5, 6.95, 1.7, 1.7],
  [0.5, 5.85, 2.4, 2.6],
  [1.7, 4.75, 2.8, 2.9],
  [2.8, 3.75, 2.4, 2.2],
  [3.8, 2.95, 1.7, 1.5],
  [4.8, 1.85, 1.2, 1.1],
  [5.8, 0.85, 0.9, 0.9],
  [6.6, 0.6, 0.75, 0.75],
  [7.15, 1.05, 0.5, 0.5],
  [7.2, 1.8, 0.05, 0.05],
];
/** Segments from this one on are the tail. */
const TAIL_FROM = 4;
/** Where the brown marks sit: segment of the spine and how far along it. */
const MARKS: [number, number][] = [
  [1, 0.45],
  [2, 0.15],
  [2, 0.85],
];

/** Points the parts turn around (y, z). */
const HIPS = new THREE.Vector3(0, 3.8, 2.5);
const JAW_HINGE = new THREE.Vector3(0, 8, -1.9);
const X = new THREE.Vector3(1, 0, 0);
const Y = new THREE.Vector3(0, 1, 0);

export function createTyrannosaurus(): EnemyModel {
  const kit = createEnemyKit(SCALE, BAR_HEIGHT);
  const { group, model, material, add, parts } = kit;

  /** A block along z: `w0 × h0` at the front (−z), `w1 × h1` at the back. */
  const taper = (w0: number, h0: number, w1: number, h1: number, length: number) =>
    reshape(new THREE.BoxGeometry(1, 1, length), (v) => {
      v.x *= v.z < 0 ? w0 : w1;
      v.y *= v.z < 0 ? h0 : h1;
    });
  const detail = (
    parent: THREE.Mesh,
    geometry: THREE.BufferGeometry,
    color: string,
    x: number,
    y: number,
    z: number,
  ) => {
    const mesh = new THREE.Mesh(geometry, material(color));
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    parent.add(mesh);
    return mesh;
  };

  // Body and tail: one tapering block between each two points of the spine.
  const segments = SPINE.slice(1).map(([z1, y1, w1, h1], i) => {
    const [z0, y0, w0, h0] = SPINE[i];
    const length = Math.hypot(z1 - z0, y1 - y0);
    const rx = Math.atan2(y0 - y1, z1 - z0);
    const half = { x: (w0 + w1) / 4, y: (h0 + h1) / 4, z: length / 2 };
    // A little longer than the gap, to close the wedge on the outside of a bend.
    add(taper(w0, h0, w1, h1, length + 0.25), SKIN, 0, (y0 + y1) / 2, (z0 + z1) / 2, rx, 0, 0, half);
    return rx;
  });
  // Marks: bands over the back, narrowing towards their lower ends.
  for (const [i, u] of MARKS) {
    const [z, y, w, h] = SPINE[i].map((a, k) => a + (SPINE[i + 1][k] - a) * u);
    const rx = segments[i];
    const tall = h * 0.6;
    const g = reshape(new THREE.BoxGeometry(w + 0.2, tall, 0.6), (v) => {
      if (v.y < 0) v.z *= 0.4;
    });
    const up = h / 2 + 0.1 - tall / 2;
    const half = { x: w / 2, y: tall / 2, z: 0.3 };
    add(g, MARK, 0, y + up * Math.cos(rx), z + up * Math.sin(rx), rx, 0, 0, half);
  }

  // Head: the skull with the eyes, the snout with the upper teeth, the dropped lower jaw.
  const skull = add(taper(1.4, 1.1, 1.5, 1.5, 1.9), SKIN, 0, 8.4, -1.7, 0, 0, 0, { x: 0.75, y: 0.7, z: 0.95 });
  const snout = add(taper(0.8, 0.4, 1.4, 1, 1.6), SKIN, 0, 8.45, -3.3, 0, 0, 0, { x: 0.6, y: 0.4, z: 0.8 });
  const jaw = add(taper(0.7, 0.35, 1.2, 0.6, 2.2), SKIN, 0, 7.3, -2.7, -0.7, 0, 0, { x: 0.5, y: 0.25, z: 1.1 });
  for (const s of [-1, 1]) {
    const eye = detail(skull, new THREE.SphereGeometry(0.3, 12, 8), EYE, s * 0.74, 0.22, -0.4);
    eye.scale.set(0.35, 1.15, 0.85);
    detail(skull, new THREE.BoxGeometry(0.08, 0.42, 0.12), PUPIL, s * 0.85, 0.22, -0.42);
    // Teeth: the longest at the front, on both jaws; u runs from the front to the back.
    for (let k = 0; k < 5; k++) {
      const u = k / 4;
      const upper = 0.85 - 0.5 * u;
      const top = detail(
        snout,
        new THREE.ConeGeometry(0.12, upper, 4),
        TOOTH,
        s * (0.34 + 0.28 * u),
        -0.18 - 0.28 * u - upper / 2,
        -0.7 + 1.35 * u,
      );
      top.rotation.x = Math.PI;
      const lower = 0.6 - 0.3 * u;
      const y = 0.15 + 0.12 * u + lower / 2;
      detail(jaw, new THREE.ConeGeometry(0.11, lower, 4), TOOTH, s * (0.28 + 0.2 * u), y, -0.95 + 1.4 * u);
    }
  }

  // Tiny arms on the chest, three claws on each.
  for (const s of [-1, 1]) {
    const arm = add(new THREE.BoxGeometry(0.3, 0.3, 1.3), LIMB, s * 0.9, 5.5, -0.95, -0.15, 0, 0, {
      x: 0.15,
      y: 0.15,
      z: 0.65,
    });
    for (const k of [-1, 0, 1]) {
      const claw = detail(arm, new THREE.ConeGeometry(0.12, 0.5, 4), TOOTH, k * 0.16, k === 0 ? -0.1 : 0.05, -0.85);
      claw.rotation.set(-Math.PI / 2 - (k === 0 ? 0.5 : 0), 0, -k * 0.4);
    }
  }
  const upperBody = parts.filter((p) => !isTail(p));
  const tail = parts.filter(isTail);
  const jawPart = parts.find((p) => p.mesh === jaw)!;

  // Legs: pivot at the hip (geometry hangs down), animated by rotation.x; the foot and claws go with them.
  const legs = ([-1, 1] as const).map((side) => {
    const thigh = new THREE.BoxGeometry(0.95, 1.6, 1.3);
    thigh.translate(0, -0.5, 0);
    const shin = new THREE.BoxGeometry(0.65, HIPS.y, 0.7);
    shin.translate(0, -HIPS.y / 2, 0);
    const foot = new THREE.BoxGeometry(0.95, 0.4, 1.5);
    foot.translate(0, -HIPS.y + 0.2, -0.5);
    const mesh = add(mergeBoxes([thigh, shin, foot]), LIMB, side * 1.15, HIPS.y, HIPS.z);
    for (const c of [-0.32, 0, 0.32]) {
      const claw = detail(mesh, new THREE.ConeGeometry(0.15, 0.7, 4), TOOTH, c, -HIPS.y + 0.18, -1.55);
      claw.rotation.x = -Math.PI / 2;
    }
    return { mesh, side };
  });

  function isTail(p: Part): boolean {
    const i = parts.indexOf(p);
    return i >= TAIL_FROM && i < segments.length;
  }

  const q = new THREE.Quaternion();
  /** Turns a part, from wherever it is now, around `axis` through `pivot` (model coordinates). */
  const swing = ({ mesh }: Part, pivot: THREE.Vector3, axis: THREE.Vector3, angle: number) => {
    q.setFromAxisAngle(axis, angle);
    mesh.position.sub(pivot).applyQuaternion(q).add(pivot);
    mesh.quaternion.premultiply(q);
  };

  return {
    group,
    barAnchor: kit.barAnchor,
    update(prev, curr, alpha, time) {
      kit.place(prev, curr, alpha);
      if (kit.breakUp(curr, time)) return;
      kit.restore(); // the pose below is built anew from the resting one

      const c = curr.body;
      const spec = FIGHTERS.tyrannosaurus;
      const moving = Math.min(1, Math.hypot(c.velocity.x, c.velocity.z) / spec.body.walkSpeed);
      const phase = c.stridePhase * Math.PI * 2;
      for (const leg of legs) leg.mesh.rotation.x = 0.5 * moving * Math.sin(phase + (leg.side > 0 ? 0 : Math.PI));
      model.position.y = 0.12 * moving * Math.abs(Math.cos(phase));

      const { lean, gape } = bitePose(curr.attack, time);
      swing(jawPart, JAW_HINGE, X, gape);
      for (const p of upperBody) swing(p, HIPS, X, lean);
      const sway = 0.06 * Math.sin(time * 1.7) + 0.12 * moving * Math.sin(phase);
      for (const p of tail) {
        swing(p, HIPS, X, Math.min(0, lean)); // balances the lunge, but never digs into the ground
        swing(p, HIPS, Y, sway);
      }
      kit.flash(curr, time);
    },
  };
}

/**
 * The bite: the body rears up with the jaws opening wider, then lunges down and forward and the jaws
 * shut at the strike. `lean` turns the body around the hips (+ = up), `gape` the lower jaw (+ = shut).
 */
function bitePose(a: AttackState, time: number): { lean: number; gape: number } {
  const REAR = { lean: 0.28, gape: -0.3 };
  const SHUT = { lean: -0.38, gape: 0.5 };
  const mix = (from: typeof REAR, to: typeof REAR, u: number) => ({
    lean: from.lean + (to.lean - from.lean) * u,
    gape: from.gape + (to.gape - from.gape) * u,
  });
  const rest = { lean: 0, gape: 0 };
  if (a.phase === 'windup') {
    const u = Math.min(1, Math.max(0, (time - a.since) / FIGHTERS.tyrannosaurus.attack.windup));
    if (u < REAR_PART) return mix(rest, REAR, Math.sin(((u / REAR_PART) * Math.PI) / 2));
    return mix(REAR, SHUT, ((u - REAR_PART) / (1 - REAR_PART)) ** 2);
  }
  const back = Math.max(0, (time - a.struckAt) / RETURN_TIME);
  return back < 1 ? mix(SHUT, rest, back * back * (3 - 2 * back)) : rest;
}

/** Moves every vertex of a box and gives its faces flat normals again. */
function reshape(g: THREE.BufferGeometry, move: (v: THREE.Vector3) => void): THREE.BufferGeometry {
  const p = g.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    move(v.fromBufferAttribute(p, i));
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}
