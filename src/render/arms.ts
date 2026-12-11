import * as THREE from 'three';
import { type AttackState, FIGHTERS } from '../sim/fighters';
import { ROBOT, type RobotState } from '../sim/robot';
import type { ArmPose } from './carry';
import { debrisPose, debrisSeed, type HalfSize, type PartPose } from './debris';

/** How long the fist takes to come back after a punch lands (s). */
const PUNCH_BACK = 0.25;

/** How far each fist is out, 0…1: forward during the wind-up, back after the strike. */
export function punchPose(a: AttackState, time: number): { left: number; right: number } {
  let out = 0;
  if (a.phase === 'windup') out = Math.min(1, (time - a.since) / FIGHTERS.robot.attack.windup);
  else if (time - a.struckAt < PUNCH_BACK) out = 1 - (time - a.struckAt) / PUNCH_BACK;
  out = Math.max(0, out);
  return a.side === 'left' ? { left: out, right: 0 } : { left: 0, right: out };
}

const METAL = '#7d93b5';
const ACCENT = '#ffc83d';
const DARK = '#64799e';

function part(w: number, h: number, d: number, color: string): THREE.Mesh {
  // Own materials: arms must not share state with board materials.
  return new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.05 }),
  );
}

function arm(side: 1 | -1): THREE.Group {
  const g = new THREE.Group();
  const forearm = part(1.0, 1.0, 3.4, METAL);
  forearm.position.z = -1.7;
  const band = part(1.1, 1.1, 0.45, ACCENT);
  band.position.z = -2.6;
  const hand = part(1.4, 1.1, 1.2, DARK);
  hand.position.z = -3.9;
  const thumb = part(0.4, 0.5, 0.7, DARK);
  thumb.position.set(-side * 0.75, 0.2, -3.7);
  g.add(forearm, band, hand, thumb);
  return g;
}

/** Chunky robot forearms fixed to the first-person camera, swinging with the stride and reaching for vehicles. */
export function createArms(): {
  group: THREE.Group;
  update(robot: RobotState, speed01: number, pose: ArmPose, punch?: { left: number; right: number }): void;
} {
  const group = new THREE.Group();
  const left = arm(-1);
  const right = arm(1);
  const base = { x: 3.1, y: -2.5, z: -0.4 };
  left.position.set(-base.x, base.y, base.z);
  right.position.set(base.x, base.y, base.z);
  // Angle the forearms slightly inwards and up so the hands enter the frame from the corners.
  left.rotation.set(0.12, -0.07, 0);
  right.rotation.set(0.12, 0.07, 0);
  group.add(left, right);
  group.scale.setScalar(0.8);

  return {
    group,
    update(robot, speed01, pose, punch = { left: 0, right: 0 }) {
      // In the air the arms rise and stop swinging; busy hands do not swing either.
      const busy = Math.max(pose.right, pose.both, pose.raise);
      const swing = (robot.grounded ? speed01 : 0) * (1 - busy);
      const airLift = robot.grounded ? 0 : 1;
      const s = Math.sin(robot.stridePhase * Math.PI * 2);
      const amp = 0.18 * swing;
      // Reaching: the arm goes forward and up; over the head: it points up and leaves the frame upwards.
      const reachR = Math.max(pose.right, pose.both) * (1 - pose.raise);
      const reachL = pose.both * (1 - pose.raise);
      const place = (a: THREE.Group, side: 1 | -1, reach: number, stride: number, fist: number) => {
        // A hand busy with a vehicle stays put in the air, so the vehicle (fixed to the camera) stays in it.
        const lift = airLift * (1 - Math.max(reach, pose.raise));
        a.position.x = side * (base.x - 0.3 * reach);
        a.position.z = base.z + stride * 0.6 * swing - 1.4 * reach - 2.5 * pose.swing * (side === 1 ? 1 : 0);
        a.position.y = base.y + 0.4 * lift + 0.5 * reach + 1.2 * pose.raise;
        a.rotation.x = 0.12 + 0.35 * lift + stride * amp + 0.15 * reach + 1.0 * pose.raise;
        a.rotation.x += side === 1 ? 0.9 * pose.swing : 0;
        a.rotation.y = side * (0.07 + 0.05 * reach);
        // Punch: the fist shoots forward towards the middle of the view.
        const p = fist * fist * (3 - 2 * fist);
        a.position.x -= side * 1.6 * p;
        a.position.y += 0.9 * p;
        a.position.z -= 3.2 * p;
        a.rotation.y -= side * 0.25 * p;
      };
      place(left, -1, reachL, s, punch.left);
      place(right, 1, reachR, -s, punch.right);
    },
  };
}

/**
 * Simple robot body. Seen in the top view; in first person it is not drawn
 * but still casts its shadow, which helps the player feel the robot's size.
 */
export function createRobotBody(): {
  group: THREE.Group;
  /** `brokenFor`: seconds since the robot was defeated (it falls apart), or null. */
  update(x: number, y: number, z: number, yaw: number, topView: boolean, brokenFor?: number | null): void;
} {
  const group = new THREE.Group();
  const materials: THREE.MeshStandardMaterial[] = [];
  const parts: { mesh: THREE.Mesh; rest: PartPose; half: HalfSize }[] = [];
  const add = (w: number, h: number, d: number, color: string, x: number, y: number, z: number) => {
    const m = part(w, h, d, color);
    m.rotation.order = 'YXZ';
    m.position.set(x, y, z);
    m.castShadow = true;
    materials.push(m.material as THREE.MeshStandardMaterial);
    parts.push({ mesh: m, rest: { x, y, z, rx: 0, ry: 0, rz: 0 }, half: { x: w / 2, y: h / 2, z: d / 2 } });
    group.add(m);
  };
  const H = ROBOT.height;
  add(1.6, 5, 2, DARK, -1.4, 2.5, 0); // legs
  add(1.6, 5, 2, DARK, 1.4, 2.5, 0);
  add(5, 4.5, 3, METAL, 0, 7.2, 0); // torso
  add(2.6, 1.8, 2.4, ACCENT, 0, H - 1.6, 0); // head
  add(1, 1.2, 0.4, ACCENT, 0, H - 0.2, 0); // antenna base (the line on the drawing)
  add(1.2, 4, 1.2, METAL, -3.2, 7, 0); // arms
  add(1.2, 4, 1.2, METAL, 3.2, 7, 0);
  add(3, 0.6, 0.4, '#5fe0ff', 0, H - 1.4, -1.25); // visor, facing −z (forward at yaw 0)

  return {
    group,
    update(x, y, z, yaw, topView, brokenFor = null) {
      group.position.set(x, y, z);
      group.rotation.y = yaw;
      const seen = topView || brokenFor !== null;
      for (const m of materials) {
        m.colorWrite = seen;
        m.depthWrite = seen;
      }
      parts.forEach((p, i) => {
        const q = brokenFor === null ? p.rest : debrisPose(p.rest, debrisSeed(2000, i), brokenFor, p.half);
        p.mesh.position.set(q.x, q.y, q.z);
        p.mesh.rotation.set(q.rx, q.ry, q.rz);
      });
    },
  };
}
