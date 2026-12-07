import * as THREE from 'three';
import { parkingLayout, stallOffset, stalls } from '../boards/parking';
import type { Area, BoardData, Building, ParkingLot, PathKind, PathStrip, Roundabout } from '../boards/types';
import type { Vec2 } from '../sim/math';

// Flat layers are stacked with small y offsets to avoid z-fighting.
const Y = { ground: 0, area: 0.02, path: 0.04, ring: 0.05, parking: 0.06, line: 0.08 };

export const COLORS = {
  grass: '#7fd65a',
  berm: '#6cc94d',
  water: '#3cc0f0',
  sand: '#ffe2a1',
  plaza: '#d9dde3',
  asphalt: '#5d636e',
  sidewalk: '#c9ced6',
  path: '#e8c992',
  line: '#ffffff',
  curb: '#f2f2f2',
  island: '#8ee068',
  roof: 0.82, // roof cornice = wall colour × this
  window: '#3f5f86',
};

const matCache = new Map<string, THREE.MeshStandardMaterial>();
/** Shared flat-coloured toy material. */
export function mat(color: THREE.ColorRepresentation): THREE.MeshStandardMaterial {
  const key = new THREE.Color(color).getHexString();
  let m = matCache.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0 });
    matCache.set(key, m);
  }
  return m;
}

/** Ground-plane mesh at height y; geometry is built in XY and laid flat so that shape (x, −z) maps to world (x, z). */
function flat(geometry: THREE.BufferGeometry, color: string, y: number): THREE.Mesh {
  geometry.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(geometry, mat(color));
  m.position.y = y;
  m.receiveShadow = true;
  return m;
}

function polygonMesh(points: Vec2[], color: string, y: number): THREE.Mesh {
  const shape = new THREE.Shape(points.map((p) => new THREE.Vector2(p.x, -p.z)));
  return flat(new THREE.ShapeGeometry(shape), color, y);
}

const PATH_COLOR: Record<PathKind, string> = { road: COLORS.asphalt, sidewalk: COLORS.sidewalk, path: COLORS.path };

export function buildBoard(board: BoardData): THREE.Group {
  const g = new THREE.Group();
  g.name = 'board';
  g.add(buildGround(board));
  for (const a of board.areas) g.add(buildArea(a));
  g.add(buildBerm(board));
  for (const p of board.paths) g.add(buildPath(p));
  g.add(buildRoundabout(board.roundabout));
  for (const lot of board.parkingLots) g.add(buildParking(lot));
  for (const b of board.buildings) g.add(buildBuilding(b));
  return g;
}

function buildGround(board: BoardData): THREE.Mesh {
  const { minX, maxX, minZ, maxZ } = board.bounds;
  // Grass reaches far beyond the board so it fades into the horizon fog.
  const margin = 700;
  const w = maxX - minX + 2 * margin;
  const d = maxZ - minZ + 2 * margin;
  const m = flat(new THREE.PlaneGeometry(w, d), COLORS.grass, Y.ground);
  m.position.x = (minX + maxX) / 2;
  m.position.z = (minZ + maxZ) / 2;
  return m;
}

function buildArea(a: Area): THREE.Mesh {
  const color = a.kind === 'water' ? COLORS.water : a.kind === 'beach' ? COLORS.sand : COLORS.plaza;
  const m = polygonMesh(a.polygon, color, Y.area);
  if (a.kind === 'water') {
    const wm = new THREE.MeshStandardMaterial({ color: COLORS.water, roughness: 0.25, metalness: 0.1 });
    m.material = wm;
  }
  return m;
}

/** Low rolling grass hills just outside every edge that is not water. */
function buildBerm(board: BoardData): THREE.Group {
  const g = new THREE.Group();
  const { minX, maxX, minZ, maxZ } = board.bounds;
  const geo = new THREE.SphereGeometry(1, 20, 12);
  const add = (x: number, z: number, rx: number, rz: number, h: number) => {
    const m = new THREE.Mesh(geo, mat(COLORS.berm));
    m.scale.set(rx, h, rz);
    m.position.set(x, 0, z);
    m.receiveShadow = true;
    m.castShadow = true;
    g.add(m);
  };
  const step = 22;
  let i = 0;
  for (let x = minX + 8; x <= maxX + 10; x += step, i++) {
    const h = 4 + (i % 3);
    add(x, minZ - 9, 16, 10, h);
    add(x, maxZ + 9, 16, 10, h + ((i + 1) % 2));
  }
  for (let z = minZ; z <= maxZ; z += step, i++) {
    add(maxX + 9, z, 10, 16, 4 + (i % 3));
  }
  return g;
}

function buildPath(p: PathStrip): THREE.Group {
  const g = new THREE.Group();
  const color = PATH_COLOR[p.kind];
  const y = Y.path + (p.kind === 'road' ? 0.002 : 0);
  for (let i = 0; i < p.points.length - 1; i++) {
    const a = p.points[i];
    const b = p.points[i + 1];
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    const seg = flat(new THREE.PlaneGeometry(p.width, len), color, y);
    seg.position.set((a.x + b.x) / 2, y, (a.z + b.z) / 2);
    seg.rotation.y = Math.atan2(-(b.x - a.x), -(b.z - a.z));
    g.add(seg);
    if (p.kind === 'road') addDashes(g, a, b);
  }
  // Round joints so bends have no gaps.
  for (let i = 1; i < p.points.length - 1; i++) {
    const j = flat(new THREE.CircleGeometry(p.width / 2, 24), color, y);
    j.position.x = p.points[i].x;
    j.position.z = p.points[i].z;
    g.add(j);
  }
  return g;
}

function addDashes(g: THREE.Group, a: Vec2, b: Vec2): void {
  const len = Math.hypot(b.x - a.x, b.z - a.z);
  const dir = { x: (b.x - a.x) / len, z: (b.z - a.z) / len };
  const angle = Math.atan2(-dir.x, -dir.z);
  for (let s = 4; s < len - 3; s += 9) {
    const d = flat(new THREE.PlaneGeometry(0.5, 4), COLORS.line, Y.line);
    d.position.set(a.x + dir.x * (s + 2), Y.line, a.z + dir.z * (s + 2));
    d.rotation.y = angle;
    g.add(d);
  }
}

function buildRoundabout(r: Roundabout): THREE.Group {
  const g = new THREE.Group();
  const ring = flat(new THREE.RingGeometry(r.islandRadius, r.outerRadius, 64), COLORS.asphalt, Y.ring);
  g.add(ring);
  const curb = new THREE.Mesh(new THREE.CylinderGeometry(r.islandRadius, r.islandRadius, 0.5, 64), mat(COLORS.curb));
  curb.position.y = 0.25;
  curb.receiveShadow = true;
  const island = new THREE.Mesh(
    new THREE.CylinderGeometry(r.islandRadius - 0.8, r.islandRadius - 0.8, 0.6, 64),
    mat(COLORS.island),
  );
  island.position.y = 0.3;
  island.receiveShadow = true;
  g.add(curb, island);
  g.position.set(r.center.x, 0, r.center.z);
  return g;
}

function buildParking(lot: ParkingLot): THREE.Group {
  const g = new THREE.Group();
  g.add(flat(new THREE.PlaneGeometry(lot.width, lot.depth), COLORS.asphalt, Y.parking));
  // Stall dividers on both sides of every painted stall; driveway gaps stay unmarked.
  const { alongX, perRow } = parkingLayout(lot);
  const drawn = new Set<string>();
  for (const st of stalls(lot)) {
    const { across } = stallOffset(lot, st.row, st.index);
    for (const edge of [st.index, st.index + 1]) {
      const key = `${st.row}:${edge}`;
      if (drawn.has(key)) continue;
      drawn.add(key);
      const along = -(perRow * lot.stallWidth) / 2 + edge * lot.stallWidth;
      const line = flat(new THREE.PlaneGeometry(0.25, lot.stallDepth), COLORS.line, Y.line);
      if (alongX) line.position.set(along, Y.line, across);
      else {
        line.position.set(across, Y.line, along);
        line.rotation.y = Math.PI / 2;
      }
      g.add(line);
    }
  }
  g.position.set(lot.center.x, 0, lot.center.z);
  g.rotation.y = lot.rotation ?? 0;
  return g;
}

const windowGeo = new THREE.PlaneGeometry(1.6, 1.5);

export function buildBuilding(b: Building): THREE.Group {
  const g = new THREE.Group();
  g.name = 'building';
  const body = new THREE.Mesh(new THREE.BoxGeometry(b.width, b.height, b.depth), mat(b.color));
  body.position.y = b.height / 2;
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  const roofColor = new THREE.Color(b.color).multiplyScalar(COLORS.roof);
  const cornice = new THREE.Mesh(new THREE.BoxGeometry(b.width + 0.8, 0.6, b.depth + 0.8), mat(roofColor));
  cornice.position.y = b.height + 0.3;
  cornice.castShadow = true;
  cornice.receiveShadow = true;
  g.add(cornice);

  addWindows(g, b);
  g.position.set(b.center.x, 0, b.center.z);
  g.rotation.y = b.rotation ?? 0;
  return g;
}

function addWindows(g: THREE.Group, b: Building): void {
  const rows: number[] = [];
  for (let y = 1.8; y < b.height - 1; y += 3.2) rows.push(y);
  const faces = [
    { len: b.width, normal: new THREE.Vector3(0, 0, 1), offset: b.depth / 2 },
    { len: b.width, normal: new THREE.Vector3(0, 0, -1), offset: b.depth / 2 },
    { len: b.depth, normal: new THREE.Vector3(1, 0, 0), offset: b.width / 2 },
    { len: b.depth, normal: new THREE.Vector3(-1, 0, 0), offset: b.width / 2 },
  ];
  let count = 0;
  const placements: THREE.Matrix4[] = [];
  for (const f of faces) {
    const cols = Math.max(1, Math.floor((f.len - 2) / 4));
    const spacing = f.len / cols;
    const rotY = Math.atan2(f.normal.x, f.normal.z);
    for (const y of rows) {
      for (let c = 0; c < cols; c++) {
        const t = -f.len / 2 + spacing * (c + 0.5);
        const side = new THREE.Vector3(f.normal.z, 0, -f.normal.x).multiplyScalar(t);
        const pos = f.normal
          .clone()
          .multiplyScalar(f.offset + 0.03)
          .add(side)
          .setY(y);
        placements.push(
          new THREE.Matrix4().compose(
            pos,
            new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rotY),
            new THREE.Vector3(1, 1, 1),
          ),
        );
        count++;
      }
    }
  }
  if (count === 0) return;
  const inst = new THREE.InstancedMesh(windowGeo, mat(COLORS.window), count);
  placements.forEach((m, i) => inst.setMatrixAt(i, m));
  g.add(inst);
}
