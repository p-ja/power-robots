import { board1 } from './boards/board1';
import { buildBoard } from './render/board';
import { CameraRig } from './render/cameras';
import { createScene } from './render/scene';

const canvas = document.querySelector<HTMLCanvasElement>('#game')!;
const { renderer, scene } = createScene(canvas);
scene.add(buildBoard(board1));

const rig = new CameraRig(board1.bounds, window.innerWidth / window.innerHeight);
const sceneFog = scene.fog;

window.addEventListener('resize', () => {
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  rig.resize(window.innerWidth / window.innerHeight);
});

renderer.setAnimationLoop(() => {
  // The top view looks from far above; fog would wash it out.
  scene.fog = rig.isTopView ? null : sceneFog;
  renderer.render(scene, rig.active);
});
