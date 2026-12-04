import * as THREE from 'three';
import type { Bounds } from '../boards/types';
import { clamp, rightFromYaw } from '../sim/math';
import { ROBOT, type RobotState } from '../sim/robot';

const TOP_MARGIN = 20;
const BOB_VERTICAL = { walk: 0.35, run: 0.6 };
const BOB_SIDE = { walk: 0.15, run: 0.25 };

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
    const yaw = curr.yaw + look.yaw;
    const pitch = clamp(curr.pitch + look.pitch, -ROBOT.maxPitch, ROBOT.maxPitch);

    const speed = Math.hypot(curr.velocity.x, curr.velocity.z);
    const fadeIn = clamp(speed / ROBOT.walkSpeed, 0, 1);
    const runMix = clamp((speed - ROBOT.walkSpeed) / (ROBOT.runSpeed - ROBOT.walkSpeed), 0, 1);
    const ampV = fadeIn * (BOB_VERTICAL.walk + (BOB_VERTICAL.run - BOB_VERTICAL.walk) * runMix);
    const ampH = fadeIn * (BOB_SIDE.walk + (BOB_SIDE.run - BOB_SIDE.walk) * runMix);
    const phase = curr.stridePhase * Math.PI * 2;
    const side = ampH * Math.sin(phase);
    const right = rightFromYaw(yaw);

    this.fpp.position.set(
      x + right.x * side,
      ROBOT.eyeHeight + ampV * Math.abs(Math.sin(phase)),
      z + right.z * side,
    );
    this.fpp.rotation.set(pitch, yaw, 0);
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
