import * as THREE from 'three';
import type { Bounds } from '../boards/types';
import { clamp, rightFromYaw } from '../sim/math';
import { SIM_DT } from '../sim/loop';
import { ROBOT, type RobotState } from '../sim/robot';

const TOP_MARGIN = 20;
const BOB_VERTICAL = { walk: 0.35, run: 0.6 };
const BOB_SIDE = { walk: 0.15, run: 0.25 };
/** Camera dip after a landing: depth per m/s of falling speed, its cap (m) and how long it lasts (s). */
const LANDING_DIP = { perSpeed: 0.1, max: 2.5, duration: 0.35 };
/** Camera after a defeat: how far back and up it ends (m) and how long it takes to get there (s). */
const DEFEAT_CAMERA = { back: 22, up: 12, time: 1.5 };

/** Owns the first-person and top-down cameras and which one is active. */
export class CameraRig {
  readonly fpp: THREE.PerspectiveCamera;
  readonly top: THREE.OrthographicCamera;
  private topView = false;

  constructor(
    private readonly bounds: Bounds,
    aspect: number,
  ) {
    this.fpp = new THREE.PerspectiveCamera(75, aspect, 0.5, 1200);
    this.fpp.rotation.order = 'YXZ';

    this.top = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 1000);
    const cx = (bounds.minX + bounds.maxX) / 2;
    const cz = (bounds.minZ + bounds.maxZ) / 2;
    this.top.position.set(cx, 500, cz);
    this.top.up.set(0, 0, -1); // top of the drawing (−z) is up on screen
    this.top.lookAt(cx, 0, cz);
    this.resize(aspect);
  }

  get active(): THREE.Camera {
    return this.topView ? this.top : this.fpp;
  }

  get isTopView(): boolean {
    return this.topView;
  }

  toggleTopView(): void {
    this.topView = !this.topView;
  }

  /**
   * Places the first-person camera between two simulation states, with head bob.
   * `look` is mouse movement the simulation has not consumed yet, so turning stays smooth between ticks.
   */
  updateFpp(prev: RobotState, curr: RobotState, alpha: number, look = { yaw: 0, pitch: 0 }): void {
    const x = prev.position.x + (curr.position.x - prev.position.x) * alpha;
    const z = prev.position.z + (curr.position.z - prev.position.z) * alpha;
    const feet = prev.y + (curr.y - prev.y) * alpha;
    const yaw = curr.yaw + look.yaw;
    const pitch = clamp(curr.pitch + look.pitch, -ROBOT.maxPitch, ROBOT.maxPitch);

    const speed = Math.hypot(curr.velocity.x, curr.velocity.z);
    const fadeIn = curr.grounded ? clamp(speed / ROBOT.walkSpeed, 0, 1) : 0;
    const runMix = clamp((speed - ROBOT.walkSpeed) / (ROBOT.runSpeed - ROBOT.walkSpeed), 0, 1);
    const ampV = fadeIn * (BOB_VERTICAL.walk + (BOB_VERTICAL.run - BOB_VERTICAL.walk) * runMix);
    const ampH = fadeIn * (BOB_SIDE.walk + (BOB_SIDE.run - BOB_SIDE.walk) * runMix);
    const phase = curr.stridePhase * Math.PI * 2;
    const side = ampH * Math.sin(phase);
    const right = rightFromYaw(yaw);

    this.fpp.position.set(
      x + right.x * side,
      feet + ROBOT.eyeHeight + ampV * Math.abs(Math.sin(phase)) - landingDip(curr, alpha),
      z + right.z * side,
    );
    this.fpp.rotation.set(pitch, yaw, 0);
  }

  /**
   * After the robot is defeated: the camera leaves its eyes, backs off and rises over `seconds`,
   * looking down at where the robot stood (so its body is seen falling apart).
   */
  updateDefeat(robot: RobotState, seconds: number): void {
    const u = clamp(seconds / DEFEAT_CAMERA.time, 0, 1);
    const k = u * u * (3 - 2 * u);
    const back = DEFEAT_CAMERA.back * k;
    const f = { x: -Math.sin(robot.yaw), z: -Math.cos(robot.yaw) };
    this.fpp.position.set(
      robot.position.x - f.x * back,
      robot.y + ROBOT.eyeHeight + DEFEAT_CAMERA.up * k,
      robot.position.z - f.z * back,
    );
    const target = new THREE.Vector3(
      robot.position.x + f.x * 6 * (1 - k),
      robot.y + 5 * k + ROBOT.eyeHeight * (1 - k),
      robot.position.z + f.z * 6 * (1 - k),
    );
    this.fpp.lookAt(target);
  }

  resize(aspect: number): void {
    this.fpp.aspect = aspect;
    this.fpp.updateProjectionMatrix();

    const w = this.bounds.maxX - this.bounds.minX + 2 * TOP_MARGIN;
    const h = this.bounds.maxZ - this.bounds.minZ + 2 * TOP_MARGIN;
    let halfW = w / 2;
    let halfH = h / 2;
    if (aspect > w / h) halfW = halfH * aspect;
    else halfH = halfW / aspect;
    Object.assign(this.top, { left: -halfW, right: halfW, top: halfH, bottom: -halfH });
    this.top.updateProjectionMatrix();
  }
}

/** How far the eyes sink right after a landing; computed from state, so no landing is missed between frames. */
function landingDip(robot: RobotState, alpha: number): number {
  const t = robot.sinceLanding + alpha * SIM_DT;
  if (t >= LANDING_DIP.duration) return 0;
  const depth = Math.min(LANDING_DIP.max, robot.landingSpeed * LANDING_DIP.perSpeed);
  return depth * Math.sin((Math.PI * t) / LANDING_DIP.duration);
}
