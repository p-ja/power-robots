import { board1 } from './boards/board1';
import { Controls } from './input/controls';
import { buildBoard } from './render/board';
import { CameraRig } from './render/cameras';
import { buildDetails } from './render/details';
import { createScene } from './render/scene';
import { FixedStepLoop } from './sim/loop';
import { createWorld, stepWorld } from './sim/world';

const canvas = document.querySelector<HTMLCanvasElement>('#game')!;
const { renderer, scene } = createScene(canvas);
scene.add(buildBoard(board1), buildDetails(board1));

const rig = new CameraRig(board1.bounds, window.innerWidth / window.innerHeight);
const controls = new Controls(canvas);
controls.onToggleView = () => rig.toggleTopView();
const sceneFog = scene.fog;

let world = createWorld(board1);
let prevRobot = world.robot;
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
    world = stepWorld(world, controls.takeCommand(), dt);
  });
  rig.updateFpp(prevRobot, world.robot, alpha, controls.pendingLook());

  // The top view looks from far above; fog would wash it out.
  scene.fog = rig.isTopView ? null : sceneFog;
  renderer.render(scene, rig.active);
});

if (import.meta.env.DEV) {
  // Debug handle for in-browser checks (screenshots, scripted walks).
  Object.assign(window, {
    __game: { renderer, scene, rig, controls, getWorld: () => world },
  });
}
