import { HelicopterSound } from './audio/helicopterSound';
import { Music } from './audio/music';
import { pickTrack } from './audio/playlist';
import { type Ear, placeEar } from './audio/spatial';
import { TRACKS } from './audio/tracks';
import { TrafficSound } from './audio/trafficSound';
import { board1 } from './boards/board1';
import type { EnemyKind } from './boards/types';
import { Controls } from './input/controls';
import { createArms, createRobotBody, punchPose } from './render/arms';
import { buildBoard } from './render/board';
import { CameraRig } from './render/cameras';
import { createCrateModels } from './render/crates';
import { buildDetails } from './render/details';
import { ENEMY_MODELS } from './render/enemies';
import { buildFields } from './render/fields';
import { Hud, type HudState } from './render/hud';
import { createScene } from './render/scene';
import { armPose, holdMatrix, lift } from './render/carry';
import { createHelicopter } from './render/helicopter';
import { lerpPose } from './render/pose';
import { createVehicleModels } from './render/vehicles';
import { helicopterPose } from './sim/helicopter';
import { applyDamage } from './sim/combat';
import { floorUnder } from './sim/collision';
import { createFighter, ENEMY_ORDER, FIGHTERS, nextEnemy } from './sim/fighters';
import { FixedStepLoop, SIM_DT } from './sim/loop';
import { BOOST_TIME, type BoostKind } from './sim/powerups';
import { ROBOT } from './sim/robot';
import { createWorld, stepWorld, withPlayerBody, type World } from './sim/world';
import * as THREE from 'three';

/** Seconds the victory text stays before the board resets. */
const VICTORY_TIME = 3;
/** Seconds after a defeat before the "try again" button shows. */
const RETRY_AFTER = 1.5;
/** How long the red flash lasts after the player is hit (s). */
const HURT_TIME = 0.4;

const canvas = document.querySelector<HTMLCanvasElement>('#game')!;
const { renderer, scene } = createScene(canvas);
scene.add(buildBoard(board1), buildFields(board1), buildDetails(board1));

const rig = new CameraRig(board1.bounds, window.innerWidth / window.innerHeight);
const controls = new Controls(canvas);
controls.onToggleView = () => rig.toggleTopView();

// Arms ride on the first-person camera, so the camera must be part of the scene.
const arms = createArms();
rig.fpp.add(arms.group);
scene.add(rig.fpp);
const body = createRobotBody();
scene.add(body.group);
const helicopter = createHelicopter();
scene.add(helicopter.group);
const vehicles = createVehicleModels(board1);
scene.add(vehicles.group);
const crates = createCrateModels(board1.crates.count);
scene.add(crates.group);
// One model per kind of enemy; only the one being fought is shown.
const enemyModels = new Map(ENEMY_ORDER.map((kind) => [kind, ENEMY_MODELS[kind]()]));
for (const m of enemyModels.values()) scene.add(m.group);
const sceneFog = scene.fog;
const heldMatrix = new THREE.Matrix4();
const anchor = new THREE.Vector3();

// Progress, kept in the browser between visits (if it lets us): defeated-enemy counts and whom to fight now.
const COUNT_KEY = (kind: EnemyKind) => `power-robots.defeated.${kind}`;
const ENEMY_KEY = 'power-robots.enemy';
function load(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function save(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Private mode or blocked storage: progress lives only until the page closes.
  }
}
const defeated = new Map(ENEMY_ORDER.map((kind) => [kind, Number(load(COUNT_KEY(kind))) || 0]));
/** The enemy of the next board reset: the same after a defeat, the next in the order after a win. */
let enemy: EnemyKind = ENEMY_ORDER.find((kind) => kind === load(ENEMY_KEY)) ?? ENEMY_ORDER[0];

// Background music: another track for every fight, also after a retry or a new visit.
const MUTED_KEY = 'power-robots.muted';
const TRACK_KEY = 'power-robots.track';
const music = new Music(load(MUTED_KEY) === '1');
let lastTrack = load(TRACK_KEY);
function playNextTrack(): void {
  const names = TRACKS.map((track) => track.name);
  lastTrack = pickTrack(names, lastTrack, Math.random());
  save(TRACK_KEY, lastTrack);
  music.play(TRACKS[names.indexOf(lastTrack)]);
}
playNextTrack();
document.body.classList.toggle('music-muted', music.muted);
controls.onToggleMusic = () => {
  const muted = music.toggleMuted();
  save(MUTED_KEY, muted ? '1' : '0');
  document.body.classList.toggle('music-muted', muted);
};
for (const gesture of ['pointerdown', 'pointerup', 'keydown']) window.addEventListener(gesture, () => music.unlock());
document.addEventListener('visibilitychange', () => music.setHidden(document.hidden));

const trafficSound = new TrafficSound(board1.vehicles.map((v) => v.kind));
const helicopterSound = new HelicopterSound(board1.helicopterRoute);
const earForward = new THREE.Vector3();
const earUp = new THREE.Vector3();

const newSeed = () => (Math.random() * 0x100000000) >>> 0;
let world: World = createWorld(board1, newSeed(), enemy);
let prev: World = world;
const loop = new FixedStepLoop();
let lastTime = performance.now();

function reset(seed: number): void {
  world = createWorld(board1, seed, enemy);
  prev = world;
  document.body.classList.remove('defeat');
  controls.lockAllowed = true;
  playNextTrack();
}

function retry(): void {
  if (world.match.phase !== 'lost') return;
  reset(world.seed); // same enemy, same spot
  // Keys held through the reset (Space, Enter) must not count as fresh presses for the new robot.
  controls.release();
}
const hud = new Hud(retry);
window.addEventListener('keydown', (e) => {
  if (
    (e.code === 'Enter' || e.code === 'Space') &&
    world.match.phase === 'lost' &&
    world.time - world.match.since >= RETRY_AFTER
  )
    retry();
});

window.addEventListener('resize', () => {
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  rig.resize(window.innerWidth / window.innerHeight);
});

renderer.setAnimationLoop((now: number) => {
  const frameDt = (now - lastTime) / 1000;
  lastTime = now;
  const alpha = loop.advance(frameDt, (dt) => {
    const before = world.match.phase;
    prev = world;
    world = stepWorld(world, controls.takeCommand(), dt);
    if (before === 'fighting' && world.match.phase !== 'fighting') music.fadeOut();
    if (before === 'fighting' && world.match.phase === 'won') {
      const count = (defeated.get(enemy) ?? 0) + 1;
      defeated.set(enemy, count);
      save(COUNT_KEY(enemy), String(count));
      enemy = nextEnemy(enemy, ENEMY_ORDER);
      save(ENEMY_KEY, enemy);
    }
    if (before === 'fighting' && world.match.phase === 'lost') {
      controls.lockAllowed = false;
      controls.release();
      document.body.classList.add('defeat');
    }
    if (world.match.phase === 'won' && world.time - world.match.since >= VICTORY_TIME) reset(newSeed());
  });
  const t = world.time + alpha * SIM_DT;
  const player = world.fighters[0];
  const prevPlayer = prev.fighters[0];
  const lost = world.match.phase === 'lost';
  const sinceLoss = lost ? t - world.match.since : 0;
  // A fallen robot is watched from outside, also when the enemy fell in the same step (the player still wins).
  const broken = player.defeatedAt !== null;
  if (broken) rig.updateDefeat(player.body, t - player.defeatedAt!);
  else rig.updateFpp(prevPlayer.body, player.body, alpha, controls.pendingLook());

  helicopter.update(helicopterPose(board1.helicopterRoute, t), t);
  const hand = world.hand;
  const heldKind = hand.vehicle === null ? null : board1.vehicles[hand.vehicle].kind;
  let held = null;
  if (hand.vehicle !== null && heldKind !== null) {
    if (rig.isTopView) {
      // From above: where the simulation holds it, over the robot.
      const p = lerpPose(prev.vehicles[hand.vehicle].pose, world.vehicles[hand.vehicle].pose, alpha);
      heldMatrix.compose(
        new THREE.Vector3(p.position.x, p.y ?? 0, p.position.z),
        new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), p.rotation),
        new THREE.Vector3(1, 1, 1),
      );
    } else holdMatrix(heldMatrix, rig.fpp, heldKind);
    held = { index: hand.vehicle, matrix: heldMatrix, lift: lift(hand, heldKind, t) };
  }
  vehicles.update(prev.vehicles, world.vehicles, alpha, t, held);
  crates.update(world.crates.list, t);
  // Heard from the robot's head, also in the top view (that camera is 500 m up).
  const ear: Ear = {
    position: rig.fpp.position,
    forward: earForward.set(0, 0, -1).applyQuaternion(rig.fpp.quaternion),
    up: earUp.set(0, 1, 0).applyQuaternion(rig.fpp.quaternion),
    velocity: broken ? { x: 0, z: 0 } : player.body.velocity,
  };
  placeEar(music.context, ear);
  helicopterSound.update(music.context, t, ear);
  trafficSound.update(music.context, {
    time: world.time,
    vehicles: world.vehicles,
    poses: world.vehicles.map((v, i) => lerpPose(prev.vehicles[i].pose, v.pose, alpha)),
    ear,
  });
  const r = player.body;
  const speed01 = Math.min(1, Math.hypot(r.velocity.x, r.velocity.z) / ROBOT.walkSpeed);
  arms.update(r, speed01, armPose(hand, heldKind, t), punchPose(player.attack, t));
  arms.group.visible = !rig.isTopView && !broken;
  body.update(
    prevPlayer.body.position.x + (r.position.x - prevPlayer.body.position.x) * alpha,
    prevPlayer.body.y + (r.y - prevPlayer.body.y) * alpha,
    prevPlayer.body.position.z + (r.position.z - prevPlayer.body.position.z) * alpha,
    r.yaw,
    rig.isTopView,
    player.defeatedAt === null ? null : t - player.defeatedAt,
  );

  // The enemy and its bar.
  let enemyBar: HudState['enemy'] = null;
  enemyModels.forEach((m, kind) => {
    const f = world.fighters[1];
    if (f.kind !== kind) {
      m.group.visible = false;
      return;
    }
    m.update(prev.fighters[1], f, alpha, t);
    if (f.defeatedAt !== null) return;
    m.barAnchor(anchor).project(rig.active);
    if (anchor.z > 1 || Math.abs(anchor.x) > 1.2 || Math.abs(anchor.y) > 1.2) return;
    enemyBar = {
      name: FIGHTERS[f.kind].name,
      health: f.health / FIGHTERS[f.kind].maxHealth,
      x: ((anchor.x + 1) / 2) * window.innerWidth,
      y: ((1 - anchor.y) / 2) * window.innerHeight,
    };
  });

  const won = world.match.phase === 'won';
  const winner = won ? world.fighters.find((f, i) => i > 0 && f.defeatedAt !== null) : undefined;
  hud.update({
    player: player.health / FIGHTERS.robot.maxHealth,
    boost: player.boost && { kind: player.boost.kind, left: (player.boost.until - t) / BOOST_TIME },
    defeated: [...defeated.values()].reduce((a, b) => a + b, 0),
    enemy: enemyBar,
    banner: winner ? FIGHTERS[winner.kind].defeatedText : null,
    red: lost ? Math.min(1, sinceLoss / 1) : 0,
    hurt: lost ? 0 : Math.max(0, 1 - (t - player.hitAt) / HURT_TIME),
    showRetry: lost && sinceLoss >= RETRY_AFTER,
  });

  // The top view looks from far above; fog would wash it out.
  scene.fog = rig.isTopView ? null : sceneFog;
  renderer.render(scene, rig.active);
});

if (import.meta.env.DEV) {
  // Debug handle for in-browser checks (screenshots, scripted walks).
  Object.assign(window, {
    __game: {
      renderer,
      scene,
      rig,
      controls,
      music,
      getWorld: () => world,
      /** Puts the robot at (x, z), standing on whatever roof is there. */
      teleport(x: number, z: number, yaw: number, pitch = 0) {
        const position = { x, z };
        const y = floorUnder(position, Infinity, world.colliders, ROBOT.radius);
        world = withPlayerBody(world, { position, velocity: { x: 0, z: 0 }, yaw, pitch, y, vy: 0, grounded: true });
        prev = world;
      },
      /** Puts enemy `index` (1 = the first) at (x, z) on the ground, facing `yaw`. */
      teleportEnemy(x: number, z: number, yaw: number, index = 1) {
        const fighters = world.fighters.slice();
        const f = fighters[index];
        fighters[index] = { ...createFighter(f.kind, { x, z }, yaw), health: f.health };
        world = { ...world, fighters };
        prev = world;
      },
      /** Takes `amount` health from fighter `index` (0 = the player). */
      damage(index: number, amount: number) {
        const fighters = world.fighters.slice();
        const f = fighters[index];
        fighters[index] = applyDamage(f, amount, f.body.position, 0, world.time);
        world = { ...world, fighters };
      },
      /** Gives the robot a power-up, as if it had collected a crate. */
      boost(kind: BoostKind) {
        const fighters = world.fighters.slice();
        fighters[0] = { ...fighters[0], boost: { kind, until: world.time + BOOST_TIME } };
        world = { ...world, fighters };
      },
      /** Resets the board; `kind` picks the enemy (default: whoever is next). */
      reset(seed = world.seed, kind = enemy) {
        enemy = kind;
        reset(seed);
      },
    },
  });
}
