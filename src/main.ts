import { board1 } from './boards/board1';
import { Controls } from './input/controls';
import { createArms, createRobotBody } from './render/arms';
import { buildBoard } from './render/board';
import { CameraRig } from './render/cameras';
import { buildDetails } from './render/details';
import { buildFields } from './render/fields';
import { createScene } from './render/scene';
import { armPose, holdMatrix, lift } from './render/carry';
import { createHelicopter } from './render/helicopter';
import { lerpPose } from './render/pose';
import { createVehicleModels } from './render/vehicles';
import { helicopterPose } from './sim/helicopter';
import { floorUnder } from './sim/collision';
import { FixedStepLoop, SIM_DT } from './sim/loop';
import { ROBOT } from './sim/robot';
import { createWorld, stepWorld } from './sim/world';
import * as THREE from 'three';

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
const sceneFog = scene.fog;
const heldMatrix = new THREE.Matrix4();

let world = createWorld(board1);
let prevRobot = world.robot;
let prevVehicles = world.vehicles;
const loop = new FixedStepLoop();
let lastTime = performance.now();

window.addEventListener('resize', () => {
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  rig.resize(window.innerWidth / window.innerHeight);
});

renderer.setAnimationLoop((now: number) => {
  const frameDt = (now - lastTime) / 1000;
  lastTime = now;
  const alpha = loop.advance(frameDt, (dt) => {
    prevRobot = world.robot;
    prevVehicles = world.vehicles;
    world = stepWorld(world, controls.takeCommand(), dt);
  });
  rig.updateFpp(prevRobot, world.robot, alpha, controls.pendingLook());
  const t = world.time + alpha * SIM_DT;
  helicopter.update(helicopterPose(board1.helicopterRoute, t), t);
  const hand = world.hand;
  const heldKind = hand.vehicle === null ? null : board1.vehicles[hand.vehicle].kind;
  let held = null;
  if (hand.vehicle !== null && heldKind !== null) {
    if (rig.isTopView) {
      // From above: where the simulation holds it, over the robot.
      const p = lerpPose(prevVehicles[hand.vehicle].pose, world.vehicles[hand.vehicle].pose, alpha);
      heldMatrix.compose(
        new THREE.Vector3(p.position.x, p.y ?? 0, p.position.z),
        new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), p.rotation),
        new THREE.Vector3(1, 1, 1),
      );
    } else holdMatrix(heldMatrix, rig.fpp, heldKind);
    held = { index: hand.vehicle, matrix: heldMatrix, lift: lift(hand, heldKind, t) };
  }
  vehicles.update(prevVehicles, world.vehicles, alpha, t, held);
  const r = world.robot;
  const speed01 = Math.min(1, Math.hypot(r.velocity.x, r.velocity.z) / ROBOT.walkSpeed);
  arms.update(r, speed01, armPose(hand, heldKind, t));
  arms.group.visible = !rig.isTopView;
  body.update(
    prevRobot.position.x + (r.position.x - prevRobot.position.x) * alpha,
    prevRobot.y + (r.y - prevRobot.y) * alpha,
    prevRobot.position.z + (r.position.z - prevRobot.position.z) * alpha,
    r.yaw,
    rig.isTopView,
  );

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
      getWorld: () => world,
      /** Puts the robot at (x, z), standing on whatever roof is there. */
      teleport(x: number, z: number, yaw: number, pitch = 0) {
        const position = { x, z };
        const y = floorUnder(position, Infinity, world.colliders, ROBOT.radius);
        world = {
          ...world,
          robot: { ...world.robot, position, velocity: { x: 0, z: 0 }, yaw, pitch, y, vy: 0, grounded: true },
        };
        prevRobot = world.robot;
        prevVehicles = world.vehicles;
      },
    },
  });
}
