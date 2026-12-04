import * as THREE from 'three';
import type { BoardData, Building, Decoration, YieldMarking } from '../boards/types';
import { mat } from './board';

const LINE_Y = 0.09;

/** Road markings, special roofs and small props, all from board data. */
export function buildDetails(board: BoardData): THREE.Group {
  const g = new THREE.Group();
  g.name = 'details';
  for (const m of board.yieldMarkings) g.add(buildYieldMarking(m, board));
  for (const b of board.buildings) {
    if (b.roof === 'solar') g.add(buildSolarRoof(b));
    if (b.roof === 'helipad') g.add(buildHelipad(b));
  }
  for (const d of board.decorations) g.add(buildDecoration(d));
  return g;
}

function shadowed<T extends THREE.Object3D>(o: T): T {
  o.traverse((c) => {
    if (c instanceof THREE.Mesh) {
      c.castShadow = true;
      c.receiveShadow = true;
    }
  });
  return o;
}

function box(w: number, h: number, d: number, color: THREE.ColorRepresentation): THREE.Mesh {
  return new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color));
}

function cyl(rTop: number, rBottom: number, h: number, color: THREE.ColorRepresentation, seg = 16): THREE.Mesh {
  return new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBottom, h, seg), mat(color));
}

/** Row of white "give way" triangles across the road, apexes pointing at the approaching driver. */
function buildYieldMarking(m: YieldMarking, board: BoardData): THREE.Group {
  const g = new THREE.Group();
  const c = board.roundabout.center;
  const out = { x: m.position.x - c.x, z: m.position.z - c.z };
  const len = Math.hypot(out.x, out.z) || 1;
  // Local +z of the group in world space.
  const localZ = { x: Math.sin(m.rotation), z: Math.cos(m.rotation) };
  const apexSign = localZ.x * out.x + localZ.z * out.z > 0 ? 1 : -1;

  const tri = new THREE.Shape();
  tri.moveTo(-0.6, 0);
  tri.lineTo(0.6, 0);
  tri.lineTo(0, -1.6);
  tri.closePath();
  const geo = new THREE.ShapeGeometry(tri);
  // Lay flat facing up: shape (x, y) → (x, 0, −y), so the apex ends up along local +z.
  geo.rotateX(-Math.PI / 2);
  const count = Math.floor(m.width / 1.7);
  for (let i = 0; i < count; i++) {
    const t = new THREE.Mesh(geo, mat('#ffffff'));
    t.position.x = -m.width / 2 + (i + 0.5) * (m.width / count);
    t.scale.z = apexSign;
    t.position.y = LINE_Y;
    t.receiveShadow = true;
    g.add(t);
  }
  // Sit just outside the ring, on the approach road.
  g.position.set(m.position.x + (out.x / len) * 2, 0, m.position.z + (out.z / len) * 2);
  g.rotation.y = m.rotation;
  return g;
}

function roofGroup(b: Building): THREE.Group {
  const g = new THREE.Group();
  g.position.set(b.center.x, b.height + 0.6, b.center.z);
  g.rotation.y = b.rotation ?? 0;
  return g;
}

function buildSolarRoof(b: Building): THREE.Group {
  const g = roofGroup(b);
  const w = b.width * 0.7;
  const d = b.depth * 0.6;
  const panel = new THREE.Group();
  const plate = box(w, 0.3, d, '#24408e');
  panel.add(plate);
  // Light grid lines on the panel.
  const cols = 6;
  const rows = 4;
  for (let i = 1; i < cols; i++) {
    const l = box(0.15, 0.32, d, '#9fc3ff');
    l.position.x = -w / 2 + (i * w) / cols;
    panel.add(l);
  }
  for (let i = 1; i < rows; i++) {
    const l = box(w, 0.32, 0.15, '#9fc3ff');
    l.position.z = -d / 2 + (i * d) / rows;
    panel.add(l);
  }
  const frame = box(w + 0.6, 0.2, d + 0.6, '#d8dde6');
  frame.position.y = -0.2;
  panel.add(frame);
  panel.position.y = 1.2;
  panel.rotation.x = -0.35; // tilted towards the sun side
  const legA = box(0.4, 1.6, 0.4, '#9aa3ad');
  legA.position.set(-w / 2 + 1, 0.8, d / 2 - 1);
  const legB = legA.clone();
  legB.position.x = w / 2 - 1;
  g.add(panel, legA, legB);
  return shadowed(g);
}

function buildHelipad(b: Building): THREE.Group {
  const g = roofGroup(b);
  const r = Math.min(b.width, b.depth) * 0.42;
  const pad = cyl(r, r, 0.2, '#3a3f47', 48);
  pad.position.y = 0.1;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(r * 0.82, 0.35, 8, 64), mat('#ffffff'));
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.25;
  const hSize = r * 0.9;
  const barW = hSize * 0.16;
  const left = box(barW, 0.15, hSize, '#ffffff');
  left.position.set(-hSize * 0.3, 0.28, 0);
  const right = left.clone();
  right.position.x = hSize * 0.3;
  const mid = box(hSize * 0.6, 0.15, barW, '#ffffff');
  mid.position.y = 0.28;
  // Orient the H so it reads upright in the top view (bars along z).
  g.add(pad, ring, left, right, mid);
  for (const m of [pad, ring, left, right, mid]) m.receiveShadow = true;
  return g;
}

function buildDecoration(d: Decoration): THREE.Group {
  const g =
    d.kind === 'umbrella'
      ? umbrella(d.color ?? '#ff5a5a')
      : d.kind === 'car'
        ? carModel(d.color ?? '#ff4d4d')
        : d.kind === 'lamp'
          ? lamp()
          : d.kind === 'bench'
            ? bench()
            : d.kind === 'bin'
              ? bin()
              : utilityBox(d.color ?? '#7a8a99');
  g.position.set(d.position.x, 0, d.position.z);
  g.rotation.y = d.rotation;
  return shadowed(g);
}

function umbrella(color: string): THREE.Group {
  const g = new THREE.Group();
  const pole = cyl(0.12, 0.12, 3, '#ffffff', 8);
  pole.position.y = 1.5;
  const canopy = cyl(0.15, 2.4, 1, color, 8);
  canopy.position.y = 3.2;
  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.25, 10, 8), mat('#ffffff'));
  tip.position.y = 3.75;
  const towel = box(1.4, 0.05, 2.6, '#ffffff');
  towel.position.set(1.8, 0.05, 0.6);
  g.add(pole, canopy, tip, towel);
  return g;
}

/** Toy car, length along local z (≈4.5 × 2 m). */
function carModel(color: string): THREE.Group {
  const g = new THREE.Group();
  const body = box(2, 1, 4.5, color);
  body.position.y = 0.8;
  const cabin = box(1.8, 0.8, 2.4, '#e9f4ff');
  cabin.position.set(0, 1.7, -0.2);
  const roof = box(1.85, 0.15, 2.3, color);
  roof.position.set(0, 2.15, -0.2);
  g.add(body, cabin, roof);
  for (const [x, z] of [
    [-1, -1.5],
    [1, -1.5],
    [-1, 1.5],
    [1, 1.5],
  ]) {
    const w = cyl(0.45, 0.45, 0.4, '#2b2b33', 12);
    w.rotation.z = Math.PI / 2;
    w.position.set(x, 0.45, z);
    g.add(w);
  }
  return g;
}

function lamp(): THREE.Group {
  const g = new THREE.Group();
  const pole = cyl(0.15, 0.2, 5, '#4a5560', 8);
  pole.position.y = 2.5;
  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.55, 12, 10),
    new THREE.MeshStandardMaterial({ color: '#fff3a0', emissive: '#ffe066', emissiveIntensity: 0.6 }),
  );
  head.position.y = 5.3;
  g.add(pole, head);
  return g;
}

function bench(): THREE.Group {
  const g = new THREE.Group();
  const seat = box(2.2, 0.15, 0.6, '#c47a3a');
  seat.position.y = 0.5;
  const back = box(2.2, 0.5, 0.12, '#c47a3a');
  back.position.set(0, 0.85, -0.28);
  const legL = box(0.12, 0.5, 0.5, '#4a5560');
  legL.position.set(-0.9, 0.25, 0);
  const legR = legL.clone();
  legR.position.x = 0.9;
  g.add(seat, back, legL, legR);
  return g;
}

function bin(): THREE.Group {
  const g = new THREE.Group();
  const b = cyl(0.4, 0.35, 1, '#3fae5a', 12);
  b.position.y = 0.5;
  g.add(b);
  return g;
}

function utilityBox(color: string): THREE.Group {
  const g = new THREE.Group();
  const b = box(1.2, 1.6, 0.8, color);
  b.position.y = 0.8;
  g.add(b);
  return g;
}
