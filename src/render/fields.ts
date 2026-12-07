import * as THREE from 'three';
import type { BoardData, SportsField } from '../boards/types';
import { mat } from './board';

// Above the plaza (0.02) and paths, below road lines.
const SURFACE_Y = 0.03;
const LINE_Y = 0.05;
const LINE_W = 0.25;

const FOOTBALL = { turf: '#4fb848', stripe: '#5cc455' };
const BASKETBALL = { floor: '#ec8f4f', key: '#3f74d8' };

/** Sports fields from board data; each field's long axis runs along its local z. */
export function buildFields(board: BoardData): THREE.Group {
  const g = new THREE.Group();
  g.name = 'fields';
  for (const f of board.fields) g.add(f.kind === 'football' ? footballPitch(f) : basketballCourt(f));
  return g;
}

function placed(f: SportsField): THREE.Group {
  const g = new THREE.Group();
  g.position.set(f.center.x, 0, f.center.z);
  g.rotation.y = f.rotation ?? 0;
  return g;
}

/** Flat plane of w × d centred at local (x, z). */
function patch(w: number, d: number, color: string, y: number, x = 0, z = 0): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(w, d);
  geo.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(geo, mat(color));
  m.position.set(x, y, z);
  m.receiveShadow = true;
  return m;
}

/** Outline of a w × d rectangle centred at local (x, z). */
function outline(g: THREE.Group, w: number, d: number, x = 0, z = 0): void {
  g.add(patch(w + LINE_W, LINE_W, '#ffffff', LINE_Y, x, z - d / 2));
  g.add(patch(w + LINE_W, LINE_W, '#ffffff', LINE_Y, x, z + d / 2));
  g.add(patch(LINE_W, d, '#ffffff', LINE_Y, x - w / 2, z));
  g.add(patch(LINE_W, d, '#ffffff', LINE_Y, x + w / 2, z));
}

/** Flat white ring (or arc) lying on the ground. */
function ring(r: number, y: number, z = 0, thetaStart = 0, thetaLength = Math.PI * 2): THREE.Mesh {
  const geo = new THREE.RingGeometry(r - LINE_W / 2, r + LINE_W / 2, 48, 1, thetaStart, thetaLength);
  geo.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(geo, mat('#ffffff'));
  m.position.set(0, y, z);
  return m;
}

function footballPitch(f: SportsField): THREE.Group {
  const g = placed(f);
  const w = f.width;
  const l = f.depth;
  g.add(patch(w + 2, l + 2, FOOTBALL.turf, SURFACE_Y));
  // Mown stripes across the pitch.
  const stripes = 8;
  for (let i = 0; i < stripes; i += 2) {
    g.add(
      patch(
        w + 2,
        (l + 2) / stripes,
        FOOTBALL.stripe,
        SURFACE_Y + 0.005,
        0,
        -(l + 2) / 2 + (i + 0.5) * ((l + 2) / stripes),
      ),
    );
  }
  outline(g, w, l);
  g.add(patch(w, LINE_W, '#ffffff', LINE_Y)); // halfway line
  g.add(ring(3, LINE_Y));
  for (const end of [-1, 1]) {
    // Penalty box opening towards the centre.
    outline(g, 10, 5, 0, end * (l / 2 - 2.5));
    const goal = footballGoal();
    goal.position.z = end * (l / 2);
    goal.rotation.y = end > 0 ? 0 : Math.PI;
    g.add(goal);
  }
  return g;
}

/** 5 × 2.2 m goal; the mouth faces local −z, the net hangs behind it on +z. */
function footballGoal(): THREE.Group {
  const g = new THREE.Group();
  const white = mat('#ffffff');
  const post = (x: number, z: number, h: number) => {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, h, 8), white);
    p.position.set(x, h / 2, z);
    p.castShadow = true;
    return p;
  };
  const bar = (len: number, x: number, y: number, z: number, alongZ = false) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(alongZ ? 0.18 : len, 0.18, alongZ ? len : 0.18), white);
    b.position.set(x, y, z);
    b.castShadow = true;
    return b;
  };
  g.add(post(-2.5, 0, 2.2), post(2.5, 0, 2.2), bar(5.2, 0, 2.2, 0));
  g.add(post(-2.5, 1.5, 2.2), post(2.5, 1.5, 2.2), bar(1.5, -2.5, 2.2, 0.75, true), bar(1.5, 2.5, 2.2, 0.75, true));
  const net = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    transparent: true,
    opacity: 0.35,
    side: THREE.DoubleSide,
  });
  const back = new THREE.Mesh(new THREE.PlaneGeometry(5, 2.2), net);
  back.position.set(0, 1.1, 1.5);
  const top = new THREE.Mesh(new THREE.PlaneGeometry(5, 1.5), net);
  top.rotation.x = Math.PI / 2;
  top.position.set(0, 2.2, 0.75);
  g.add(back, top);
  for (const side of [-1, 1]) {
    const s = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 2.2), net);
    s.rotation.y = Math.PI / 2;
    s.position.set(side * 2.5, 1.1, 0.75);
    g.add(s);
  }
  return g;
}

function basketballCourt(f: SportsField): THREE.Group {
  const g = placed(f);
  const w = f.width;
  const l = f.depth;
  g.add(patch(w + 2, l + 2, BASKETBALL.floor, SURFACE_Y));
  outline(g, w, l);
  g.add(patch(w, LINE_W, '#ffffff', LINE_Y));
  g.add(ring(1.8, LINE_Y));
  for (const end of [-1, 1]) {
    const zEnd = end * (l / 2);
    // Painted key and its outline.
    g.add(patch(4.9, 5.8, BASKETBALL.key, SURFACE_Y + 0.005, 0, zEnd - end * 2.9));
    outline(g, 4.9, 5.8, 0, zEnd - end * 2.9);
    // Three-point arc around the hoop, opening towards the end line.
    const hoopZ = zEnd - end * 1.6;
    g.add(ring(6, LINE_Y, hoopZ, end > 0 ? 0 : Math.PI, Math.PI));
    const hoop = basketballHoop();
    hoop.position.z = zEnd;
    hoop.rotation.y = end > 0 ? 0 : Math.PI;
    g.add(hoop);
  }
  return g;
}

/** Hoop on a pole standing just behind the end line (+z); the ring reaches towards −z. */
function basketballHoop(): THREE.Group {
  const g = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 3.6, 10), mat('#4a5560'));
  pole.position.set(0, 1.8, 0.6);
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 1.2), mat('#4a5560'));
  arm.position.set(0, 3.5, 0);
  const board = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.05, 0.08), mat('#ffffff'));
  board.position.set(0, 3.5, -0.6);
  const square = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.45, 0.1), mat('#ff4d4d'));
  square.position.set(0, 3.3, -0.6);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.04, 6, 20), mat('#ff7a1a'));
  rim.rotation.x = Math.PI / 2;
  rim.position.set(0, 3.05, -1.1);
  g.add(pole, arm, board, square, rim);
  g.traverse((o) => {
    if (o instanceof THREE.Mesh) o.castShadow = true;
  });
  return g;
}
