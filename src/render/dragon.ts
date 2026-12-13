import * as THREE from 'three';
import { FIGHTERS } from '../sim/fighters';
import type { EnemyModel } from './enemies';
import { createEnemyKit, mergeBoxes } from './enemyKit';

// The dragon from the child's drawing (docs/smok.jpg): dark sea-green, on four legs, two jagged wings,
// a row of pale spikes along the back and tail, open jaws with white teeth, horns and a big eye.
// The model's origin is the centre of the fighter's circle (at the chest); it faces −z.

const SKIN = '#1e5a63';
const BELLY = '#2f7480';
const SPIKE = '#d8efe6';
const TOOTH = '#ffffff';
const EYE = '#1b1b1b';
const HORN = '#c9c2b0';

/** The parts below are laid out for a dragon about 12 m tall; the whole model is shrunk by this. */
const SCALE = 0.5;
/** Height of the health bar above the ground (m). */
const BAR_HEIGHT = 13 * SCALE;
/** How long after a strike the paw takes to come back (s). */
const SLAM_TIME = 0.3;

export function createDragon(): EnemyModel {
  const kit = createEnemyKit(SCALE, BAR_HEIGHT);
  const { group, model, material, add, box, cone } = kit;

  // Body: from the chest (z ≈ −2) back to the hips (z ≈ 7).
  box(4, 3.6, 9.5, SKIN, 0, 5.6, 2.5);
  box(3.2, 1, 8, BELLY, 0, 3.8, 2.5);
  // Neck rising forward and the head on it, jaws open.
  box(2.2, 4.2, 2.2, SKIN, 0, 8, -1.6, -0.5);
  box(2.6, 1.6, 3.4, SKIN, 0, 10.4, -3.8, -0.25); // skull and upper jaw
  box(2.2, 0.6, 3, SKIN, 0, 8.9, -4.2, 0.35); // lower jaw, dropped open
  for (const s of [-1, 1]) {
    for (let k = 0; k < 3; k++) {
      cone(0.22, 0.6, TOOTH, s * 0.9, 9.45, -4.4 - k * 0.8, Math.PI); // upper teeth, pointing down
      cone(0.2, 0.5, TOOTH, s * 0.75, 9.35, -4.6 - k * 0.7, 0.35); // lower teeth, pointing up
    }
    box(0.5, 0.7, 0.7, '#ffffff', s * 1.32, 10.8, -3.2); // eye white
    box(0.3, 0.45, 0.45, EYE, s * 1.5, 10.8, -3.3); // pupil
    // Horns: thin, swept back (the lines on the drawing).
    box(0.25, 0.25, 3.2, HORN, s * 0.7, 11.5, -1.6, 0.45, s * 0.25);
  }
  // Spikes: along the neck, back and tail.
  const spikes: [number, number][] = [
    [-2.3, 9.7],
    [-1.4, 8.6],
    [-0.6, 7.7],
    [0.6, 7.6],
    [1.8, 7.6],
    [3, 7.6],
    [4.2, 7.6],
    [5.4, 7.6],
    [6.6, 7.4],
  ];
  for (const [z, y] of spikes) cone(0.45, 1.2, SPIKE, 0, y, z);
  // Tail: segments sloping down and thinning.
  const tail = 5;
  for (let k = 0; k < tail; k++) {
    const u = k / (tail - 1);
    const size = 2.6 - 1.9 * u;
    const z = 8.4 + k * 1.9;
    const y = 5.6 - 3.8 * u;
    box(size, size, 2.2, SKIN, 0, y, z, 0.35);
    cone(0.4 - 0.2 * u, 1 - 0.4 * u, SPIKE, 0, y + size / 2 + 0.3, z);
  }
  // Wings: two jagged fans standing up from the back, slightly spread.
  for (const s of [-1, 1]) {
    for (let k = 0; k < 4; k++) {
      const len = 5.2 - k * 0.9;
      box(0.3, len, 1.4, SKIN, s * (1.6 + k * 0.15), 7.4 + len / 2, 1 + k * 1.1, -0.15 - k * 0.12, 0, s * -0.35);
    }
  }

  // Legs: pivot at the hip (geometry hangs down), animated by rotation.x; paws with claws as their own parts.
  const LEG_TOP = 4.6;
  const legs: { mesh: THREE.Mesh; front: boolean; side: 1 | -1 }[] = [];
  for (const front of [true, false]) {
    for (const side of [-1, 1] as const) {
      const g = new THREE.BoxGeometry(1.5, LEG_TOP, 1.7);
      g.translate(0, -LEG_TOP / 2, 0);
      // A paw with claws at the bottom of the same mesh, so it follows the leg.
      const paw = new THREE.BoxGeometry(1.9, 0.6, 2.4);
      paw.translate(0, -LEG_TOP + 0.3, -0.4);
      const merged = mergeBoxes([g, paw]);
      const mesh = add(merged, SKIN, side * 1.9, LEG_TOP, front ? -0.6 : 6.2);
      legs.push({ mesh, front, side });
      for (const c of [-0.6, 0, 0.6]) {
        const claw = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.7, 4), material(SPIKE));
        claw.rotation.x = -Math.PI / 2;
        claw.position.set(c, -LEG_TOP + 0.3, -1.85);
        mesh.add(claw);
      }
    }
  }

  return {
    group,
    barAnchor: kit.barAnchor,
    update(prev, curr, alpha, time) {
      kit.place(prev, curr, alpha);
      if (kit.breakUp(curr, time)) return;
      const c = curr.body;

      // Walk: legs swing in diagonal pairs with the stride.
      const speed = Math.hypot(c.velocity.x, c.velocity.z);
      const amp = 0.45 * Math.min(1, speed / FIGHTERS.dragon.body.walkSpeed);
      const phase = c.stridePhase * Math.PI * 2;
      // Blow: the paw on the blow's side rises during the wind-up and slams down at the strike.
      const a = curr.attack;
      const spec = FIGHTERS.dragon.attack;
      let raise = 0;
      if (a.phase === 'windup') raise = Math.min(1, (time - a.since) / spec.windup);
      else if (time - a.struckAt < SLAM_TIME) raise = 1 - (time - a.struckAt) / SLAM_TIME;
      const blowSide = a.side === 'right' ? 1 : -1;
      for (const leg of legs) {
        const diagonal = (leg.front ? 1 : -1) * leg.side;
        let rx = amp * Math.sin(phase + (diagonal > 0 ? 0 : Math.PI));
        if (leg.front && leg.side === blowSide) rx = rx * (1 - raise) + 1.5 * raise * raise;
        leg.mesh.rotation.x = rx;
      }
      // The head dips into the blow.
      model.rotation.x = -0.06 * raise;

      kit.flash(curr, time);
    },
  };
}
