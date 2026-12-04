import * as THREE from 'three';
import type { HelicopterPose } from '../sim/helicopter';
import { mat } from './board';

const BODY = '#ff3b3b';
const TRIM = '#ffffff';
const GLASS = '#9fe3ff';
const DARK = '#333944';

/** Toy helicopter built from primitives; nose points to local −z. */
export function createHelicopter(): { group: THREE.Group; update(pose: HelicopterPose, t: number): void } {
  const group = new THREE.Group();

  const body = new THREE.Mesh(new THREE.CapsuleGeometry(2.4, 4.5, 8, 16), mat(BODY));
  body.rotation.x = Math.PI / 2;
  const glass = new THREE.Mesh(new THREE.SphereGeometry(2.1, 16, 12), mat(GLASS));
  glass.position.set(0, 0.5, -3.4);
  glass.scale.set(1, 0.85, 0.9);
  const stripe = new THREE.Mesh(new THREE.CylinderGeometry(2.45, 2.45, 0.8, 24), mat(TRIM));
  stripe.rotation.x = Math.PI / 2;
  stripe.position.z = 1.4;

  const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.8, 9, 10), mat(BODY));
  tail.rotation.x = Math.PI / 2;
  tail.position.set(0, 0.8, 8);
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.3, 2.6, 1.6), mat(TRIM));
  fin.position.set(0, 2, 12.2);

  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 1.2, 8), mat(DARK));
  mast.position.y = 2.9;
  const rotor = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.15, 13), mat(DARK));
    blade.position.z = 6.5;
    const arm = new THREE.Group();
    arm.rotation.y = (i * 2 * Math.PI) / 3;
    arm.add(blade);
    rotor.add(arm);
  }
  rotor.position.y = 3.5;

  const tailRotor = new THREE.Group();
  for (let i = 0; i < 2; i++) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.15, 3.2, 0.5), mat(DARK));
    b.rotation.x = (i * Math.PI) / 2;
    tailRotor.add(b);
  }
  tailRotor.position.set(0.5, 1.6, 12.4);

  const skids = new THREE.Group();
  for (const side of [-1, 1]) {
    const skid = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 7), mat(DARK));
    skid.position.set(side * 1.9, -3.2, -0.5);
    const strutA = new THREE.Mesh(new THREE.BoxGeometry(0.25, 1.3, 0.25), mat(DARK));
    strutA.position.set(side * 1.7, -2.6, -2);
    const strutB = strutA.clone();
    strutB.position.z = 1;
    skids.add(skid, strutA, strutB);
  }

  group.add(body, glass, stripe, tail, fin, mast, rotor, tailRotor, skids);
  group.traverse((o) => {
    if (o instanceof THREE.Mesh) o.castShadow = true;
  });

  return {
    group,
    update(pose, t) {
      group.position.set(pose.position.x, pose.position.y, pose.position.z);
      group.rotation.set(0, pose.yaw, 0);
      // Lean into the turn a little (the loop always turns the same way).
      group.rotateZ(0.12);
      group.rotateX(-0.08);
      rotor.rotation.y = t * 25;
      tailRotor.rotation.x = t * 40;
    },
  };
}
