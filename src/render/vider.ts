import * as THREE from 'three';
import { type BeamShot, type Fighter, FIGHTERS } from '../sim/fighters';
import type { EnemyModel } from './enemies';
import { createEnemyKit, limb, mergeBoxes, type Part, swing } from './enemyKit';

// Vider from the child's drawing (docs/vider.jpg): a wide black box of a head with three yellow holes around
// a yellow diamond, a flat body, a small box with a yellow underside, three long straight legs and four
// ringed tentacles, one of them lifted. Beams come out of two of the holes.
// Laid out in metres, 49 drawing pixels each. The origin is the centre of the fighter's circle; it faces −z,
// so the left side of the drawing is its right side (+x).

const BLACK = '#3b3842';
const HEAD = '#33303a';
const JOINT = '#5c5865';
const GREY = '#a9a6b0';
const YELLOW = '#ffd60a';
const BEAM = '#ffd21f';

const ATTACK = FIGHTERS.vider.attack;
const SHOT = FIGHTERS.vider.beam!;

/** Height of the health bar above the ground (m). */
const BAR_HEIGHT = 18.2;
/** Front of the head. */
const FACE = -2.1;
/** How long a beam is seen (s). */
const BEAM_TIME = 0.25;
/** Share of the wind-up spent raising the tentacles; the rest is the blow, so they land at the strike. */
const RAISE_PART = 0.78;
/** How long after the strike the tentacles take to hang down again (s). */
const RETURN_TIME = 0.6;
/** Rings and gaps of one tentacle, together. */
const SEGMENTS = 18;

/** The holes as drawn; the beams come out of the last two. */
const HOLES = [
  { x: 1.15, y: 16, w: 0.36, h: 0.66 },
  { x: -0.95, y: 15.95, w: 0.4, h: 0.72 },
  { x: -0.05, y: 14.65, w: 0.52, h: 0.52 },
];
const FIRING = [1, 2];

/** Tentacles at rest, from the body to the tip; the last one is the lifted one. `out`: where it strikes (yaw from −z). */
const TENTACLES: { points: [number, number, number][]; out: number; size: number }[] = [
  { points: [[2.2, 13.2, 0.9], [3, 10.6, 1.9], [3, 7.2, 2.3], [3, 4, 2.2], [3.9, 1, 2.3]], out: -2.35, size: 0.52 }, // prettier-ignore
  { points: [[1.1, 12.6, -0.9], [1.6, 10, -2], [1.2, 7, -2.4], [1.7, 4, -2.4], [2.1, 1.4, -2.6]], out: -0.78, size: 0.48 }, // prettier-ignore
  { points: [[-1.1, 12.8, -0.8], [-2.6, 11, -1.8], [-3.6, 7.8, -2.3], [-2.9, 4, -2.4], [-2.4, 1, -2.4]], out: 0.78, size: 0.52 }, // prettier-ignore
  { points: [[-2.5, 13.7, 0.9], [-4, 12.8, 2], [-5.2, 14.4, 2.8], [-5.9, 12.4, 3.2], [-6.1, 9.8, 3.2]], out: 2.35, size: 0.4 }, // prettier-ignore
];
/** The same five points along the direction it strikes: metres outwards and height, raised and at the strike. */
const RAISED = [[0, 0], [3, 14.6], [5.8, 16.4], [8, 18.6], [8.4, 21]]; // prettier-ignore
const STRUCK = [[0, 0], [4.2, 13.2], [7.4, 10.2], [10, 6.4], [12, 3.2]]; // prettier-ignore
/** How far the tentacles sweep around during the blow (rad): from the corners to the front, back and sides. */
const SWEEP = 0.78;

const NECK = new THREE.Vector3(0, 13.2, 0);
const X = new THREE.Vector3(1, 0, 0);
const Y = new THREE.Vector3(0, 1, 0);
const Z = new THREE.Vector3(0, 0, 1);

export function createVider(): EnemyModel {
  const kit = createEnemyKit(1, BAR_HEIGHT);
  const { group, model, add, box, detail, parts } = kit;
  /** The part made by the last `add`. */
  const last = () => parts[parts.length - 1];

  const head = box(8.8, 2.95, 4.2, HEAD, 0, 15.5, 0);
  const headPart = last();
  const body: Part[] = [];
  box(5.8, 1.4, 3.4, BLACK, 0, 13.4, 0);
  body.push(last());
  const belly = box(1.9, 1.3, 1.9, JOINT, 0, 12.1, 0);
  body.push(last());
  const glowing = [detail(belly, new THREE.BoxGeometry(1.6, 0.16, 1.6), YELLOW, 0, -0.7, 0)];

  const onFace = (g: THREE.BufferGeometry, x: number, y: number, color: string, rise: number) =>
    detail(head, g.rotateX(Math.PI / 2), color, x, y - 15.5, FACE - rise);
  const holes = HOLES.map(({ x, y, w, h }) => {
    onFace(new THREE.CylinderGeometry(1, 1, 0.1, 20).scale(w + 0.14, 1, h + 0.14), x, y, JOINT, 0);
    const hole = onFace(new THREE.CylinderGeometry(1, 1, 0.16, 20).scale(w, 1, h), x, y, YELLOW, 0.02);
    return hole;
  });
  onFace(new THREE.CylinderGeometry(0.5, 0.5, 0.12, 4), 0.1, 15.75, JOINT, 0);
  glowing.push(onFace(new THREE.CylinderGeometry(0.36, 0.36, 0.2, 4), 0.1, 15.75, YELLOW, 0));
  onFace(new THREE.CylinderGeometry(0.14, 0.14, 0.26, 4), 0.1, 15.75, HEAD, 0);

  // Side legs: a bent arm from the body, then straight down; they turn at the body.
  const legs = [1, -1].map((side, i) => {
    const hip = new THREE.Vector3(side * 2.6, 13.3, 0.2);
    const v = (x: number, y: number, z: number) => new THREE.Vector3(side * x, y, z).sub(hip);
    const bars = [
      limb(v(2.6, 13.3, 0.2), v(4, 12.4, 0), 0.6, 0.6, Z),
      limb(v(4, 12.4, 0), v(5.2, 11.2, -0.2), 0.6, 0.6, Z),
      limb(v(5.15, 11.9, -0.2), v(5.9, 0.35, -0.6), 0.85, 1.05, Z),
    ];
    return { mesh: add(mergeBoxes(bars), BLACK, hip.x, hip.y, hip.z), offset: i / 3 };
  });
  const middle = limb(new THREE.Vector3(0, 0, 0), new THREE.Vector3(-0.3, -11.2, 1.7), 0.75, 1.05);
  legs.push({ mesh: add(middle, BLACK, 0, 11.7, 0.1), offset: 2 / 3 });

  const tentacles = TENTACLES.map(({ points, out, size }) => {
    const rest = points.map((p) => new THREE.Vector3(...p));
    const curve = new THREE.CatmullRomCurve3(rest.map((p) => p.clone()));
    const length = curve.getLength() / SEGMENTS;
    const segments = Array.from({ length: SEGMENTS }, (_, i) => {
      // Grey skin with a wider dark ring on every other segment, thinner towards the tip.
      const r = size * (1 - 0.5 * (i / SEGMENTS) ** 2);
      const ring = i % 2 === 1;
      const g = new THREE.CylinderGeometry(ring ? r * 1.14 : r * 0.95, ring ? r * 1.14 : r, length * 1.12, 8);
      add(g, ring ? BLACK : GREY, 0, 0, 0);
      return last();
    });
    const tentacle = { rest, curve, out, length, segments };
    bend(tentacle);
    // Where the break-up starts from.
    for (const { mesh, rest: at } of segments) {
      at.x = mesh.position.x;
      at.y = mesh.position.y;
      at.z = mesh.position.z;
      at.rx = mesh.rotation.x;
      at.ry = mesh.rotation.y;
      at.rz = mesh.rotation.z;
    }
    return tentacle;
  });

  // Light around the firing holes and the beams themselves; not parts, so they never break off.
  const light = (color: string, opacity: number) =>
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, fog: false });
  const halos = FIRING.map((i) => {
    const halo = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), light(BEAM, 0.45));
    halo.position.set(HOLES[i].x, HOLES[i].y, FACE - 0.2);
    model.add(halo);
    return halo;
  });
  const beams = FIRING.map(() => {
    const beam = new THREE.Group();
    const bar = (r: number) => new THREE.CylinderGeometry(r, r, 1, 12, 1, true).rotateX(Math.PI / 2);
    beam.add(new THREE.Mesh(bar(0.5), light(BEAM, 0.6)), new THREE.Mesh(bar(0.2), light('#fffbe0', 1)));
    beam.visible = false;
    group.add(beam);
    return beam;
  });
  const hole = new THREE.Vector3();
  const end = new THREE.Vector3();

  /** The beams run from the holes to where the shot ended, and thin out. */
  const showBeams = (shot: BeamShot | null, time: number) => {
    const left = shot ? 1 - (time - shot.at) / BEAM_TIME : 0;
    beams.forEach((beam, k) => {
      beam.visible = shot !== null && left > 0 && left <= 1.1;
      if (!beam.visible || !shot) return;
      const { x, y } = HOLES[FIRING[k]];
      hole.set(x, y, FACE).applyEuler(model.rotation);
      end.set(shot.to.x, shot.to.y, shot.to.z).sub(group.position);
      beam.position.copy(hole).add(end).divideScalar(2);
      beam.quaternion.setFromUnitVectors(Z, end.clone().sub(hole).normalize());
      const thick = 0.3 + 0.7 * Math.min(1, left);
      beam.scale.set(thick, thick, end.distanceTo(hole));
    });
  };

  return {
    group,
    barAnchor: kit.barAnchor,
    update(prev, curr, alpha, time) {
      kit.place(prev, curr, alpha);
      const standing = curr.defeatedAt === null;
      const { charge, locked } = standing ? chargePose(curr, time) : { charge: 0, locked: false };
      for (const halo of halos) {
        halo.visible = charge > 0;
        halo.scale.setScalar(Math.max(0.01, 0.5 + 0.9 * charge + 0.06 * Math.sin(time * 40) * charge));
        (halo.material as THREE.MeshBasicMaterial).color.set(locked ? '#ffffff' : BEAM);
      }
      showBeams(standing ? curr.shot : null, time);
      if (kit.breakUp(curr, time)) return;
      kit.restore(); // the pose below is built anew from the resting one

      const c = curr.body;
      const moving = Math.min(1, Math.hypot(c.velocity.x, c.velocity.z) / FIGHTERS.vider.body.walkSpeed);
      const phase = c.stridePhase * Math.PI * 2;
      // Three legs take turns, a third of a stride apart.
      for (const { mesh, offset } of legs) mesh.rotation.x = 0.24 * moving * Math.sin(phase + offset * Math.PI * 2);
      model.position.y = 0.2 * moving * Math.abs(Math.cos(phase * 1.5));

      const { raise, strike } = whipPose(curr, time);
      tentacles.forEach((tentacle, i) => {
        // Sways more towards the tip, each tentacle in its own time.
        const sway = (k: number) => (k / 4) ** 2 * (1 - 0.8 * Math.max(raise, strike));
        const swayX = 0.5 * Math.sin(time * 1.5 + i * 1.7) + 0.5 * moving * Math.sin(phase + i);
        const swayZ = 0.4 * Math.cos(time * 1.2 + i * 2.3);
        const angle = tentacle.out - SWEEP * strike;
        bend(tentacle, (p, k) => {
          p.x += swayX * sway(k);
          p.z += swayZ * sway(k);
          if (k === 0) return;
          const reach = RAISED[k][0] * raise + STRUCK[k][0] * strike;
          const height = RAISED[k][1] * raise + STRUCK[k][1] * strike;
          const rest = 1 - raise - strike;
          p.multiplyScalar(rest);
          p.x -= Math.sin(angle) * reach;
          p.y += height;
          p.z -= Math.cos(angle) * reach;
        });
      });
      const turn = 0.03 * Math.sin(time * 1.1) * (1 - charge);
      swing(headPart, NECK, Y, turn);
      swing(headPart, NECK, X, 0.05 * raise - 0.06 * strike);

      kit.flash(curr, time);
      const shine = 0.45 + 0.1 * Math.sin(time * 3);
      for (const mesh of glowing) glow(mesh, shine, false);
      holes.forEach((mesh, i) => {
        const firing = FIRING.includes(i);
        glow(mesh, shine + (firing ? charge * 0.8 : 0), firing && locked);
      });
    },
  };
}

interface Tentacle {
  rest: THREE.Vector3[];
  curve: THREE.CatmullRomCurve3;
  out: number;
  /** Length of a segment at rest (m). */
  length: number;
  segments: Part[];
}

const from = new THREE.Vector3();
const to = new THREE.Vector3();

/** Lays the segments along the curve through the resting points, each first moved by `move`. */
function bend({ rest, curve, length, segments }: Tentacle, move?: (p: THREE.Vector3, index: number) => void): void {
  rest.forEach((p, k) => {
    curve.points[k].copy(p);
    move?.(curve.points[k], k);
  });
  curve.getPoint(0, from);
  segments.forEach(({ mesh }, i) => {
    curve.getPoint((i + 1) / segments.length, to);
    const gap = from.distanceTo(to);
    mesh.position.copy(from).add(to).divideScalar(2);
    mesh.quaternion.setFromUnitVectors(Y, to.clone().sub(from).normalize());
    mesh.scale.y = gap / length;
    from.copy(to);
  });
}

const YELLOW_LIGHT = new THREE.Color(YELLOW);
/** Makes a yellow piece shine, on top of the flash after a hit. */
function glow(mesh: THREE.Mesh, strength: number, white: boolean): void {
  const { emissive } = mesh.material as THREE.MeshStandardMaterial;
  emissive.r = Math.max(emissive.r, white ? 1 : YELLOW_LIGHT.r * strength);
  emissive.g = Math.max(emissive.g, white ? 1 : YELLOW_LIGHT.g * strength);
  emissive.b = Math.max(emissive.b, white ? 1 : YELLOW_LIGHT.b * strength);
}

/** The beam's charge 0…1 and whether its aim is locked (the moment to have stepped aside). */
function chargePose({ attack: a }: Fighter, time: number): { charge: number; locked: boolean } {
  if (!a.beam || a.phase !== 'windup') return { charge: 0, locked: false };
  return { charge: Math.min(1, Math.max(0, (time - a.since) / SHOT.windup)), locked: a.aim !== null };
}

/** The blow: all tentacles rise and spread, then whip down and around; how much of each pose there is now. */
function whipPose({ attack: a }: Fighter, time: number): { raise: number; strike: number } {
  if (a.phase === 'windup' && !a.beam) {
    const u = Math.min(1, Math.max(0, (time - a.since) / ATTACK.windup));
    if (u < RAISE_PART) return { raise: Math.sin(((u / RAISE_PART) * Math.PI) / 2), strike: 0 };
    const v = ((u - RAISE_PART) / (1 - RAISE_PART)) ** 2;
    return { raise: 1 - v, strike: v };
  }
  const back = Math.max(0, (time - a.struckAt) / RETURN_TIME);
  return { raise: 0, strike: back < 1 ? 1 - back * back * (3 - 2 * back) : 0 };
}
