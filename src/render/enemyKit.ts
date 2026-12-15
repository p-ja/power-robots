import * as THREE from 'three';
import type { Fighter } from '../sim/fighters';
import { debrisPose, debrisSeed, type HalfSize, type PartPose } from './debris';

// What every enemy's model shares: building it from simple parts, placing it between two simulation
// states, the flash when hit and the break-up after a defeat.

/** After defeat: parts lie still, then fade over this many seconds, starting at `FADE_AT`. */
const FADE_AT = 4;
const FADE_TIME = 1.5;

export interface Part {
  mesh: THREE.Mesh;
  rest: PartPose;
  half?: HalfSize;
}

/** `scale` shrinks the whole model; `barHeight` is how high above the ground the health bar hangs (m). */
export function createEnemyKit(scale: number, barHeight: number) {
  const group = new THREE.Group();
  const model = new THREE.Group(); // turned with the yaw; parts are its direct children
  model.scale.setScalar(scale);
  group.add(model);
  const parts: Part[] = [];
  const materials: THREE.MeshStandardMaterial[] = [];
  let broken = false;

  /** A material that flashes and fades with the model. */
  const material = (color: string) => {
    const m = new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0.05, transparent: true });
    materials.push(m);
    return m;
  };
  const add = (
    geometry: THREE.BufferGeometry,
    color: string,
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    rz = 0,
    half?: HalfSize,
  ) => {
    const mesh = new THREE.Mesh(geometry, material(color));
    mesh.rotation.order = 'YXZ';
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    mesh.castShadow = true;
    model.add(mesh);
    parts.push({ mesh, rest: { x, y, z, rx, ry, rz }, half });
    return mesh;
  };
  const box = (
    w: number,
    h: number,
    d: number,
    color: string,
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    rz = 0,
  ) => add(new THREE.BoxGeometry(w, h, d), color, x, y, z, rx, ry, rz, { x: w / 2, y: h / 2, z: d / 2 });
  const cone = (r: number, h: number, color: string, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) =>
    add(new THREE.ConeGeometry(r, h, 4), color, x, y, z, rx, ry, rz);

  /** A small piece fixed to a part (an eye, a claw), placed in the part's own coordinates. */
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

  /** Puts every part back where it was built. */
  const restore = () => {
    for (const { mesh, rest } of parts) {
      mesh.position.set(rest.x, rest.y, rest.z);
      mesh.rotation.set(rest.rx, rest.ry, rest.rz);
    }
  };

  return {
    group,
    model,
    parts,
    material,
    add,
    box,
    cone,
    detail,
    restore,
    barAnchor(out: THREE.Vector3): THREE.Vector3 {
      return out.set(group.position.x, group.position.y + barHeight, group.position.z);
    },
    /** Moves and turns the model to where the fighter is between two simulation states. */
    place(prev: Fighter, curr: Fighter, alpha: number): void {
      const p = prev.body;
      const c = curr.body;
      group.position.set(
        p.position.x + (c.position.x - p.position.x) * alpha,
        p.y + (c.y - p.y) * alpha,
        p.position.z + (c.position.z - p.position.z) * alpha,
      );
      const turn = c.yaw - p.yaw;
      model.rotation.y = p.yaw + Math.atan2(Math.sin(turn), Math.cos(turn)) * alpha;
    },
    /**
     * Defeated: every part flies off and lies down, then the whole model fades away; returns true.
     * Still fighting: makes sure the model is whole; returns false.
     */
    breakUp(curr: Fighter, time: number): boolean {
      if (curr.defeatedAt === null) {
        if (broken) restore();
        broken = false;
        group.visible = true;
        return false;
      }
      broken = true;
      const t = time - curr.defeatedAt;
      model.rotation.x = 0;
      parts.forEach((part, i) => {
        const q = debrisPose(part.rest, debrisSeed(1000, i), t, part.half);
        part.mesh.position.set(q.x, q.y, q.z);
        part.mesh.rotation.set(q.rx, q.ry, q.rz);
      });
      const opacity = 1 - Math.min(1, Math.max(0, (t - FADE_AT) / FADE_TIME));
      for (const m of materials) {
        m.opacity = opacity;
        m.emissive.setRGB(0, 0, 0);
      }
      group.visible = opacity > 0;
      return true;
    },
    /** A short bright flash after a blow or hit taken. */
    flash(curr: Fighter, time: number): void {
      const flash = Math.max(0, 1 - (time - curr.hitAt) / 0.2);
      for (const m of materials) {
        m.opacity = 1;
        m.emissive.setRGB(flash, flash * 0.6, flash * 0.6);
      }
    },
  };
}

/** Joins box geometries (non-indexed position + normal) into one. */
export function mergeBoxes(geometries: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const parts = geometries.map((g) => g.toNonIndexed());
  const count = parts.reduce((n, g) => n + g.attributes.position.count, 0);
  const position = new Float32Array(count * 3);
  const normal = new Float32Array(count * 3);
  let offset = 0;
  for (const g of parts) {
    position.set(g.attributes.position.array as Float32Array, offset * 3);
    normal.set(g.attributes.normal.array as Float32Array, offset * 3);
    offset += g.attributes.position.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(position, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  return out;
}

/** Moves every vertex of a faceted geometry and gives its faces flat normals again. */
export function reshape(g: THREE.BufferGeometry, move: (v: THREE.Vector3) => void): THREE.BufferGeometry {
  const p = g.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    move(v.fromBufferAttribute(p, i));
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

/** A block along z: `w0 × h0` at the front (−z), `w1 × h1` at the back. */
export function taper(w0: number, h0: number, w1: number, h1: number, length: number): THREE.BufferGeometry {
  return reshape(new THREE.BoxGeometry(1, 1, length), (v) => {
    v.x *= v.z < 0 ? w0 : w1;
    v.y *= v.z < 0 ? h0 : h1;
  });
}

/**
 * A square bar from `a` to `b`, `size0` thick at `a` and `size1` at `b`. Bars of one limb given the same `face`
 * (a direction across the limb) have their sides in line, so they meet without stray corners.
 */
export function limb(
  a: THREE.Vector3,
  b: THREE.Vector3,
  size0: number,
  size1 = size0,
  face?: THREE.Vector3,
): THREE.BufferGeometry {
  const along = b.clone().sub(a);
  const length = along.length();
  // Longer than the gap, to close the wedge where two bars meet at an angle.
  const g = taper(size0, size0, size1, size1, length + Math.min(size0, size1) * 0.6);
  along.divideScalar(length);
  if (face) {
    const x = face.clone().cross(along).normalize();
    g.applyMatrix4(new THREE.Matrix4().makeBasis(x, along.clone().cross(x), along));
  } else {
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), along));
  }
  const middle = a.clone().add(b).divideScalar(2);
  return g.translate(middle.x, middle.y, middle.z);
}

const turn = new THREE.Quaternion();
/** Turns a part, from wherever it is now, around `axis` through `pivot` (model coordinates). */
export function swing({ mesh }: Part, pivot: THREE.Vector3, axis: THREE.Vector3, angle: number): void {
  turn.setFromAxisAngle(axis, angle);
  mesh.position.sub(pivot).applyQuaternion(turn).add(pivot);
  mesh.quaternion.premultiply(turn);
}
