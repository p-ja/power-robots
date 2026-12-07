import * as THREE from 'three';
import type { BoardData, Building, Decoration, YieldMarking } from '../boards/types';
import { CAR, TRUCK } from '../boards/parking';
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
    if (b.use === 'school') g.add(buildSchoolEntrance(b));
  }
  for (const d of board.decorations) g.add(buildDecoration(d));
  for (const v of board.vehicles) {
    const m = carModel(v.color);
    if (v.kind === 'truck') m.scale.multiplyScalar(TRUCK.length / CAR.length);
    m.position.set(v.position.x, 0, v.position.z);
    m.rotation.y = v.rotation;
    g.add(shadowed(m));
  }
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
  const count = Math.max(1, Math.floor(m.width / 1.5));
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
  const d = b.depth * 0.7;
  const rows = 3;
  const rowDepth = (d / rows) * 0.75;
  const tilt = 0.35; // +z edge lower, panels face the sun
  const cols = 6;
  for (let r = 0; r < rows; r++) {
    const panel = new THREE.Group();
    panel.add(box(w, 0.25, rowDepth, '#24408e'));
    // Light grid lines across the panel.
    for (let i = 1; i < cols; i++) {
      const l = box(0.15, 0.27, rowDepth, '#9fc3ff');
      l.position.x = -w / 2 + (i * w) / cols;
      panel.add(l);
    }
    const mid = box(w, 0.27, 0.15, '#9fc3ff');
    panel.add(mid);
    panel.rotation.x = tilt;
    panel.position.set(0, 0.3 + (rowDepth / 2) * Math.sin(tilt), -d / 2 + (r + 0.5) * (d / rows));
    g.add(panel);
  }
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

function decorationModel(d: Decoration): THREE.Group {
  switch (d.kind) {
    case 'umbrella':
      return umbrella(d.color ?? '#ff5a5a');
    case 'lamp':
      return lamp();
    case 'bench':
      return bench();
    case 'bin':
      return bin();
    case 'box':
      return utilityBox(d.color ?? '#7a8a99');
    case 'flagpole':
      return flagpole();
    case 'schoolSign':
      return schoolSign();
    case 'bikeRack':
      return bikeRack();
    default: {
      const unknown: never = d.kind;
      throw new Error(`unknown decoration ${unknown}`);
    }
  }
}

function buildDecoration(d: Decoration): THREE.Group {
  const g = decorationModel(d);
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

/** Toy car, length along local z; modelled at 4.5 m and scaled up to the CAR footprint. */
function carModel(color: string): THREE.Group {
  const g = new THREE.Group();
  g.scale.setScalar(CAR.length / 4.5);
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

/** Front door with a canopy, steps and a clock, on the building's local −z wall. */
function buildSchoolEntrance(b: Building): THREE.Group {
  const g = new THREE.Group();
  g.position.set(b.center.x, 0, b.center.z);
  g.rotation.y = b.rotation ?? 0;
  const front = -b.depth / 2;
  // The door box covers the ground-floor window behind it.
  const door = box(4, 3.2, 0.4, '#2d4b7a');
  door.position.set(0, 1.6, front - 0.1);
  const frame = box(4.6, 3.6, 0.3, '#ffffff');
  frame.position.set(0, 1.8, front - 0.02);
  const canopy = box(7, 0.35, 2.6, '#ffffff');
  canopy.position.set(0, 3.8, front - 1.3);
  const steps = box(7, 0.3, 2.4, '#c9ced6');
  steps.position.set(0, 0.15, front - 1.2);
  g.add(frame, door, canopy, steps);
  for (const x of [-3.2, 3.2]) {
    const pillar = cyl(0.15, 0.15, 3.6, '#ffffff', 8);
    pillar.position.set(x, 1.8, front - 2.4);
    g.add(pillar);
  }
  // Clock between the two upper window rows.
  const clock = new THREE.Group();
  const faceDisc = cyl(0.8, 0.8, 0.15, '#ffffff', 32);
  faceDisc.rotation.x = Math.PI / 2;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.8, 0.08, 8, 32), mat('#2d4b7a'));
  const hour = box(0.1, 0.45, 0.05, '#222831');
  hour.position.set(0, 0.2, -0.1);
  const minute = box(0.08, 0.65, 0.05, '#222831');
  minute.rotation.z = -Math.PI / 2;
  minute.position.set(0.3, 0, -0.1);
  clock.add(faceDisc, rim, hour, minute);
  clock.position.set(0, 6.6, front - 0.1);
  g.add(clock);
  return shadowed(g);
}

/** Flagpole with the Polish flag (white over red), flag along local +x. */
function flagpole(): THREE.Group {
  const g = new THREE.Group();
  const base = cyl(0.5, 0.6, 0.4, '#c9ced6', 12);
  base.position.y = 0.2;
  const pole = cyl(0.1, 0.12, 9, '#eef1f5', 10);
  pole.position.y = 4.5;
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), mat('#ffd34d'));
  knob.position.y = 9.1;
  const white = box(2.6, 0.8, 0.06, '#ffffff');
  white.position.set(1.4, 8.4, 0);
  const red = box(2.6, 0.8, 0.06, '#e8283b');
  red.position.set(1.4, 7.6, 0);
  g.add(base, pole, knob, white, red);
  return g;
}

let signTexture: THREE.CanvasTexture | undefined;
/** "SZKOŁA" lettering drawn once on a canvas (no external textures). */
function schoolSignTexture(): THREE.CanvasTexture {
  if (signTexture) return signTexture;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#2f6fd6';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 88px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('SZKOŁA', canvas.width / 2, canvas.height / 2 + 4);
  signTexture = new THREE.CanvasTexture(canvas);
  signTexture.colorSpace = THREE.SRGBColorSpace;
  return signTexture;
}

/** Sign board on two posts; the lettering faces local −z. */
function schoolSign(): THREE.Group {
  const g = new THREE.Group();
  for (const x of [-3, 3]) {
    const post = cyl(0.15, 0.15, 4.2, '#4a5560', 8);
    post.position.set(x, 2.1, 0);
    g.add(post);
  }
  const plain = mat('#2f6fd6');
  const lettering = new THREE.MeshStandardMaterial({ map: schoolSignTexture(), roughness: 0.85 });
  // BoxGeometry material order: +x, −x, +y, −y, +z, −z.
  const board = new THREE.Mesh(new THREE.BoxGeometry(7, 1.75, 0.25), [plain, plain, plain, plain, lettering, lettering]);
  board.position.y = 3.4;
  g.add(board);
  return g;
}

/** Row of bike stands (inverted U loops) along local x. */
function bikeRack(): THREE.Group {
  const g = new THREE.Group();
  const rail = box(4.4, 0.1, 0.1, '#4a5560');
  rail.position.y = 0.05;
  g.add(rail);
  const loopGeo = new THREE.TorusGeometry(0.4, 0.05, 6, 12, Math.PI);
  for (let i = 0; i < 5; i++) {
    const loop = new THREE.Mesh(loopGeo, mat('#3f74d8'));
    // Half-torus stretched upwards so both legs reach the rail on the ground.
    loop.position.set(-1.8 + i * 0.9, 0.05, 0);
    loop.scale.y = 2;
    loop.rotation.y = Math.PI / 2;
    g.add(loop);
  }
  return g;
}
