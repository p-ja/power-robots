import * as THREE from 'three';
import type { Bounds } from '../boards/types';

const TOP_MARGIN = 20;

/** Owns the cameras and which one is active. First-person view is added in a later step. */
export class CameraRig {
  readonly top: THREE.OrthographicCamera;
  private topView = true;

  constructor(
    private readonly bounds: Bounds,
    aspect: number,
  ) {
    this.top = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 1000);
    const cx = (bounds.minX + bounds.maxX) / 2;
    const cz = (bounds.minZ + bounds.maxZ) / 2;
    this.top.position.set(cx, 500, cz);
    this.top.up.set(0, 0, -1); // top of the drawing (−z) is up on screen
    this.top.lookAt(cx, 0, cz);
    this.resize(aspect);
  }

  get active(): THREE.Camera {
    return this.top;
  }

  get isTopView(): boolean {
    return this.topView;
  }

  toggleTopView(): void {
    this.topView = !this.topView;
  }

  resize(aspect: number): void {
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
