import * as THREE from 'three';
import { CAR, VEHICLE_SIZE } from '../boards/parking';
import type { BoardData, Vehicle } from '../boards/types';
import { flightPosition } from '../sim/flight';
import { vehicleShown, vehicleVisibility, type VehicleState } from '../sim/vehicles';
import { lerpPose } from './pose';
import { debrisPose, debrisSeed, type HalfSize, type PartPose } from './debris';

const GLASS = '#e9f4ff';
const TYRE = '#2b2b33';
const TRIM = '#dddddd';
const CHASSIS = '#4a4f5c';
/** How long a respawned vehicle takes to pop back to full size (s). */
const POP_TIME = 0.3;
/** How long a thrown vehicle takes to blend from the hand into its flight path (s). */
const RELEASE_TIME = 0.15;
/** Tumble of a thrown vehicle, radians per second. */
const SPIN = 5;

/** The vehicle in the robot's hand: where the hand is (world transform of the vehicle's underside) and how far it is lifted. */
export interface HeldVehicle {
  index: number;
  matrix: THREE.Matrix4;
  lift: number;
}

interface Part {
  mesh: THREE.Mesh;
  rest: PartPose;
  half: HalfSize;
}

interface VehicleModel {
  group: THREE.Group;
  parts: Part[];
  materials: THREE.MeshStandardMaterial[];
  /** Transform when it left the ground (for the lift) or the hand (for the release). */
  from: { position: THREE.Vector3; quaternion: THREE.Quaternion };
  /** Status shown in the last frame. */
  shown: VehicleState['status'];
}

const UP = new THREE.Vector3(0, 1, 0);
const SIDE = new THREE.Vector3(1, 0, 0);
const tmpPos = new THREE.Vector3();
const tmpQuat = new THREE.Quaternion();
const tmpScale = new THREE.Vector3();
const spinQuat = new THREE.Quaternion();
const smooth = (u: number) => u * u * (3 - 2 * u);

/** Moves the model from where it left (`m.from`) towards a target by `u` (0…1). */
function blend(m: VehicleModel, position: THREE.Vector3, quaternion: THREE.Quaternion, u: number): void {
  m.group.position.copy(m.from.position).lerp(position, u);
  m.group.quaternion.copy(m.from.quaternion).slerp(quaternion, u);
}

/** Toy vehicles built from parts that fly apart when wrecked; one model per board vehicle. */
export function createVehicleModels(board: BoardData): {
  group: THREE.Group;
  /** `prev` and `states`: the last two sim steps; `alpha`: how far between them this frame is. */
  update(prev: VehicleState[], states: VehicleState[], alpha: number, time: number, held: HeldVehicle | null): void;
} {
  const group = new THREE.Group();
  group.name = 'vehicles';
  const models = board.vehicles.map((v) => {
    const m = buildModel(v);
    m.group.position.set(v.position.x, 0, v.position.z);
    m.group.rotation.y = v.rotation;
    group.add(m.group);
    return m;
  });

  return {
    group,
    update(prev, states, alpha, time, held) {
      models.forEach((m, i) => {
        const s = states[i];
        m.group.visible = vehicleShown(s, time);
        if (!m.group.visible) return;
        if (s.status !== m.shown) {
          // Leaving the ground or the hand: remember where from, so the move starts there.
          m.from.position.copy(m.group.position);
          m.from.quaternion.copy(m.group.quaternion);
          m.shown = s.status;
        }
        const opacity = vehicleVisibility(s, time);
        const pose = lerpPose(prev[i].pose, s.pose, alpha);
        if (s.status === 'held' && held?.index === i) {
          held.matrix.decompose(tmpPos, tmpQuat, tmpScale);
          blend(m, tmpPos, tmpQuat, smooth(held.lift));
        } else if (s.status === 'thrown' && s.flight) {
          // Tumbles about its own middle while it follows the arc.
          const p = flightPosition(s.flight, time);
          const half = VEHICLE_SIZE[board.vehicles[i].kind].height / 2;
          const dir = debrisSeed(i, 0) % 2 === 0 ? 1 : -1;
          spinQuat.setFromAxisAngle(SIDE, dir * SPIN * (time - s.flight.at));
          tmpQuat.setFromAxisAngle(UP, pose.rotation).multiply(spinQuat);
          const centre = UP.clone().multiplyScalar(half);
          tmpPos.set(p.x, p.y, p.z).add(centre.clone().applyQuaternion(tmpQuat).negate()).add(centre);
          blend(m, tmpPos, tmpQuat, smooth(Math.min(1, (time - s.flight.at) / RELEASE_TIME)));
        } else {
          // A wreck stays on the ground: its parts carry the height it broke up at.
          m.group.position.set(pose.position.x, s.status === 'wrecked' ? 0 : (pose.y ?? 0), pose.position.z);
          m.group.quaternion.setFromAxisAngle(UP, pose.rotation);
        }
        for (const mat of m.materials) {
          const fading = opacity < 1;
          if (mat.transparent !== fading) {
            mat.transparent = fading;
            mat.depthWrite = !fading;
            mat.needsUpdate = true;
          }
          mat.opacity = opacity;
        }
        // A shadow cannot fade; drop it once the parts are mostly see-through.
        const shadow = opacity > 0.4;
        if (m.parts[0].mesh.castShadow !== shadow) for (const p of m.parts) p.mesh.castShadow = shadow;
        const since = time - s.changedAt;
        if (s.status === 'wrecked') {
          m.group.scale.setScalar(1);
          // A vehicle wrecked in the air (against a wall, on a roof) breaks up at that height and falls.
          const y = s.pose.y ?? 0;
          m.parts.forEach((p, k) =>
            place(p.mesh, debrisPose({ ...p.rest, y: p.rest.y + y }, debrisSeed(i, k), since, p.half)),
          );
        } else {
          const popping = s.status === 'intact' && since < POP_TIME;
          m.group.scale.setScalar(popping ? popScale(since / POP_TIME) : 1);
          for (const p of m.parts) place(p.mesh, p.rest);
        }
      });
    },
  };
}

function place(mesh: THREE.Mesh, p: PartPose): void {
  mesh.position.set(p.x, p.y, p.z);
  mesh.rotation.set(p.rx, p.ry, p.rz);
}

/** 0 → 1 with a small overshoot, so a respawn reads as a "pop". */
function popScale(u: number): number {
  const c = 1.7;
  const v = u - 1;
  return Math.max(0, 1 + (c + 1) * v * v * v + c * v * v);
}

function buildModel(v: Vehicle): VehicleModel {
  const group = new THREE.Group();
  const parts: Part[] = [];
  const materials: THREE.MeshStandardMaterial[] = [];

  const add = (geometry: THREE.BufferGeometry, color: string, half: HalfSize, rest: Partial<PartPose>) => {
    // Own material per part: each vehicle fades on its own.
    const material = new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.05 });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.rotation.order = 'YXZ'; // debrisPose tumbles parts about x and z, then spins them about y
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    const pose = { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, ...rest };
    place(mesh, pose);
    group.add(mesh);
    parts.push({ mesh, rest: pose, half });
    materials.push(material);
  };
  const box = (w: number, h: number, d: number, color: string, x: number, y: number, z: number) =>
    add(new THREE.BoxGeometry(w, h, d), color, { x: w / 2, y: h / 2, z: d / 2 }, { x, y, z });
  const wheel = (r: number, w: number, x: number, z: number) =>
    add(new THREE.CylinderGeometry(r, r, w, 12), TYRE, { x: r, y: w / 2, z: r }, { x, y: r, z, rz: Math.PI / 2 });

  if (v.kind === 'car') {
    // Modelled at 4.5 m long, scaled to the CAR footprint; nose towards local −z.
    const k = CAR.length / 4.5;
    box(2 * k, 1 * k, 4.5 * k, v.color, 0, 0.8 * k, 0);
    box(1.8 * k, 0.8 * k, 2.4 * k, GLASS, 0, 1.7 * k, -0.2 * k);
    box(1.85 * k, 0.15 * k, 2.3 * k, v.color, 0, 2.15 * k, -0.2 * k);
    box(2.05 * k, 0.3 * k, 0.25 * k, TRIM, 0, 0.55 * k, -2.3 * k);
    box(2.05 * k, 0.3 * k, 0.25 * k, TRIM, 0, 0.55 * k, 2.3 * k);
    for (const [x, z] of [
      [-1, -1.5],
      [1, -1.5],
      [-1, 1.5],
      [1, 1.5],
    ]) {
      wheel(0.45 * k, 0.4 * k, x * k, z * k);
    }
  } else {
    // Truck, 12 × 3.6 m, 5 m tall: cab in front (−z), cargo box behind.
    box(3.0, 0.5, 11.4, CHASSIS, 0, 0.9, 0);
    box(3.4, 3.0, 3.0, v.color, 0, 2.6, -4.3);
    box(3.0, 1.2, 0.1, GLASS, 0, 3.2, -5.85);
    box(3.6, 0.5, 0.4, TRIM, 0, 0.9, -5.9);
    box(3.6, 3.8, 8.0, '#f6f6f2', 0, 3.1, 1.8);
    box(3.65, 0.7, 7.6, v.color, 0, 3.2, 1.8);
    for (const z of [-4.2, 2.0, 4.4]) {
      for (const x of [-1.55, 1.55]) wheel(0.75, 0.6, x, z);
    }
  }
  return {
    group,
    parts,
    materials,
    from: { position: new THREE.Vector3(), quaternion: new THREE.Quaternion() },
    shown: 'intact',
  };
}
