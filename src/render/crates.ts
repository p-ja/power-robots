import * as THREE from 'three';
import { type Crate, CRATE } from '../sim/powerups';
import { mat } from './board';

// Power-up crate from the child's drawing (docs/skrzynka.jpg): a round blue box with a wider lid,
// purple stripes zigzagging over the side, the rim and the top.

const COLORS = { box: '#35a7dc', lid: '#4bb8e8', stripe: '#5a35b5' };
const LID_HEIGHT = 0.85;
const BOX = { radius: CRATE.radius - 0.22, height: CRATE.height - LID_HEIGHT };
const STRIPE_WIDTH = 0.34;
/** How far stripes stand out of the surface (m). */
const LIFT = 0.03;
/** Turning speed (rad/s). */
const SPIN = 0.5;

type Point = [number, number];

/** Zigzags round the box and the rim: [share of the way round, share of the height]; the first point repeats at 1. */
const SIDE_STRIPES: Point[][] = [
  closed([
    [0, 0.75],
    [0.1, 0.15],
    [0.21, 0.8],
    [0.32, 0.1],
    [0.45, 0.7],
    [0.55, 0.2],
    [0.68, 0.85],
    [0.8, 0.15],
    [0.9, 0.6],
  ]),
  [
    [0.12, 1],
    [0.12, 0.7],
    [0.21, 0],
  ],
  [
    [0.4, 1],
    [0.4, 0.75],
    [0.5, 0],
  ],
  [
    [0.74, 1],
    [0.74, 0.7],
    [0.88, 0],
  ],
];
const RIM_STRIPES: Point[][] = [
  closed([
    [0, 0.1],
    [0.12, 0.9],
    [0.25, 0.1],
    [0.37, 0.9],
    [0.5, 0.1],
    [0.63, 0.9],
    [0.75, 0.1],
    [0.88, 0.9],
  ]),
  [
    [0.04, 1],
    [0.09, 0],
  ],
  [
    [0.54, 1],
    [0.59, 0],
  ],
];
/** Stripes on the lid, in shares of its radius (x right, z down, as in the drawing). */
const TOP_STRIPES: Point[][] = [
  [
    [-1.1, 0.6],
    [0.3, -0.5],
    [1.1, -0.2],
  ],
  [
    [0.9, -0.72],
    [-0.5, -0.65],
    [0, -0.28],
  ],
  [
    [-0.95, -0.5],
    [-0.7, 0.05],
    [-0.4, 0.1],
    [1.1, 0.4],
  ],
  [
    [0.15, -0.15],
    [0, 0.2],
    [0.75, 0.95],
  ],
];

export interface CrateModels {
  group: THREE.Group;
  update(crates: Crate[], time: number): void;
}

/** One model per crate; collected crates are hidden. */
export function createCrateModels(count: number): CrateModels {
  const group = new THREE.Group();
  group.name = 'crates';
  const stripes = stripeGeometry();
  const models = Array.from({ length: count }, () => {
    const g = new THREE.Group();
    g.add(
      cylinder(BOX.radius, BOX.height, BOX.height / 2, COLORS.box),
      cylinder(CRATE.radius, LID_HEIGHT, BOX.height + LID_HEIGHT / 2, COLORS.lid),
      new THREE.Mesh(stripes, mat(COLORS.stripe)),
    );
    group.add(g);
    return g;
  });
  return {
    group,
    update(crates, time) {
      models.forEach((m, i) => {
        const { position, respawnAt } = crates[i];
        m.visible = respawnAt === null;
        m.position.set(position.x, 0, position.z);
        m.rotation.y = time * SPIN + i;
      });
    },
  };
}

function closed(points: Point[]): Point[] {
  return [...points, [1, points[0][1]]];
}

function cylinder(radius: number, height: number, y: number, color: string): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, height, 48), mat(color));
  m.position.y = y;
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/** All stripes of a crate as one geometry. */
function stripeGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const onCylinder = (radius: number, bottom: number, height: number) => (u: number, v: number) => {
    const a = u / radius;
    const r = radius + LIFT;
    return {
      point: [Math.sin(a) * r, bottom + Math.min(height, Math.max(0, v)), Math.cos(a) * r],
      normal: [Math.sin(a), 0, Math.cos(a)],
    };
  };
  const onTop = (u: number, v: number) => {
    const s = Math.min(1, CRATE.radius / Math.hypot(u, v));
    return { point: [u * s, CRATE.height + LIFT, -v * s], normal: [0, 1, 0] };
  };
  const add = (line: Point[], scaleU: number, scaleV: number, surface: ReturnType<typeof onCylinder>) => {
    for (const [u, v] of ribbon(line.map(([a, b]) => [a * scaleU, b * scaleV]))) {
      const { point, normal } = surface(u, v);
      positions.push(...point);
      normals.push(...normal);
    }
  };
  const around = (radius: number) => 2 * Math.PI * radius;
  for (const s of SIDE_STRIPES) add(s, around(BOX.radius), BOX.height, onCylinder(BOX.radius, 0, BOX.height));
  for (const s of RIM_STRIPES)
    add(s, around(CRATE.radius), LID_HEIGHT, onCylinder(CRATE.radius, BOX.height, LID_HEIGHT));
  for (const s of TOP_STRIPES) add(s, CRATE.radius, -CRATE.radius, onTop);

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  return geometry;
}

/** Triangles (counter-clockwise, u right, v up) of a strip along a polyline, cut finely so that it can be bent. */
function ribbon(line: Point[]): Point[] {
  const out: Point[] = [];
  const h = STRIPE_WIDTH / 2;
  for (let i = 1; i < line.length; i++) {
    const [u0, v0] = line[i - 1];
    const [u1, v1] = line[i];
    const length = Math.hypot(u1 - u0, v1 - v0);
    const du = (u1 - u0) / length;
    const dv = (v1 - v0) / length;
    // Along the segment by `s`, sideways by `t`; a little longer than the segment, so that corners close.
    const at = (s: number, t: number): Point => [u0 + du * s - dv * t, v0 + dv * s + du * t];
    const steps = Math.ceil(length / 0.15);
    const cut = (k: number) => -h / 2 + ((length + h) * k) / steps;
    for (let k = 0; k < steps; k++) {
      const [a, b, c, d] = [at(cut(k), -h), at(cut(k + 1), -h), at(cut(k + 1), h), at(cut(k), h)];
      out.push(a, b, c, a, c, d);
    }
  }
  return out;
}
