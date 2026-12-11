import type { Command } from '../sim/robot';

/** Touch tuning: stick sizes in CSS pixels, thresholds as shares of the stick radius. */
export const TOUCH = {
  stickRadius: 60,
  deadZone: 0.15,
  /** Pushing the stick this far (or further) runs. */
  runAt: 0.9,
  /** Radians of turn per pixel of finger drag. */
  lookSensitivity: 0.006,
} as const;

export type TouchRole = 'stick' | 'look' | 'jump' | 'grab' | 'attack';

interface Point {
  x: number;
  y: number;
}

/** Where a new finger lands decides its role: left half moves, right half looks. */
export function roleForPoint(x: number, width: number): 'stick' | 'look' {
  return x < width / 2 ? 'stick' : 'look';
}

const clamp1 = (v: number) => Math.max(-1, Math.min(1, v));

/** Adds two commands (keyboard + touch): movement clamped to −1…1, buttons OR-ed, look summed. */
export function mergeCommands(a: Command, b: Command): Command {
  return {
    forward: clamp1(a.forward + b.forward),
    strafe: clamp1(a.strafe + b.strafe),
    run: a.run || b.run,
    jump: a.jump || b.jump,
    grab: a.grab || b.grab,
    attack: a.attack || b.attack,
    yawDelta: a.yawDelta + b.yawDelta,
    pitchDelta: a.pitchDelta + b.pitchDelta,
  };
}

/**
 * Fingers on the screen, by pointer id. Each finger keeps the role it got when it touched down
 * until it lifts. No DOM here, so it is testable.
 */
export class TouchState {
  private stickId: number | null = null;
  private stickOrigin: Point = { x: 0, y: 0 };
  private stickPos: Point = { x: 0, y: 0 };
  private lookFingers = new Map<number, Point>();
  private jumpFingers = new Set<number>();
  private grabFingers = new Set<number>();
  private attackFingers = new Set<number>();
  private lookDx = 0;
  private lookDy = 0;

  down(id: number, x: number, y: number, role: TouchRole): void {
    if (role === 'stick') {
      if (this.stickId !== null) return; // one stick at a time; extra fingers are ignored
      this.stickId = id;
      this.stickOrigin = { x, y };
      this.stickPos = { x, y };
    } else if (role === 'look') {
      this.lookFingers.set(id, { x, y });
    } else if (role === 'jump') {
      this.jumpFingers.add(id);
    } else if (role === 'grab') {
      this.grabFingers.add(id);
    } else {
      this.attackFingers.add(id);
    }
  }

  move(id: number, x: number, y: number): void {
    if (id === this.stickId) {
      this.stickPos = { x, y };
      return;
    }
    const last = this.lookFingers.get(id);
    if (!last) return;
    this.lookDx += x - last.x;
    this.lookDy += y - last.y;
    this.lookFingers.set(id, { x, y });
  }

  /** A finger lifted or cancelled. */
  up(id: number): void {
    if (id === this.stickId) this.stickId = null;
    this.lookFingers.delete(id);
    this.jumpFingers.delete(id);
    this.grabFingers.delete(id);
    this.attackFingers.delete(id);
  }

  clear(): void {
    this.stickId = null;
    this.lookFingers.clear();
    this.jumpFingers.clear();
    this.grabFingers.clear();
    this.attackFingers.clear();
    this.lookDx = 0;
    this.lookDy = 0;
  }

  /** The stick to draw, or null when no finger holds it; the knob stays within the radius. */
  stick(): { origin: Point; knob: Point } | null {
    if (this.stickId === null) return null;
    const dx = this.stickPos.x - this.stickOrigin.x;
    const dy = this.stickPos.y - this.stickOrigin.y;
    const len = Math.hypot(dx, dy);
    const k = len > TOUCH.stickRadius ? TOUCH.stickRadius / len : 1;
    return {
      origin: { ...this.stickOrigin },
      knob: { x: this.stickOrigin.x + dx * k, y: this.stickOrigin.y + dy * k },
    };
  }

  /** Command for one simulation step; look movement is consumed by the call. */
  takeCommand(): Command {
    const cmd: Command = {
      ...this.move2d(),
      jump: this.jumpFingers.size > 0,
      grab: this.grabFingers.size > 0,
      attack: this.attackFingers.size > 0,
      ...this.lookDeltas(),
    };
    this.lookDx = 0;
    this.lookDy = 0;
    return cmd;
  }

  /** Look not yet consumed by the simulation, so the camera can turn every frame. */
  pendingLook(): { yaw: number; pitch: number } {
    const { yawDelta, pitchDelta } = this.lookDeltas();
    return { yaw: yawDelta, pitch: pitchDelta };
  }

  private lookDeltas(): { yawDelta: number; pitchDelta: number } {
    // `0 - x` rather than `-x`, so no drag gives +0, not −0.
    return {
      yawDelta: (0 - this.lookDx) * TOUCH.lookSensitivity,
      pitchDelta: (0 - this.lookDy) * TOUCH.lookSensitivity,
    };
  }

  private move2d(): { forward: number; strafe: number; run: boolean } {
    if (this.stickId === null) return { forward: 0, strafe: 0, run: false };
    const vx = (this.stickPos.x - this.stickOrigin.x) / TOUCH.stickRadius;
    const vy = (this.stickPos.y - this.stickOrigin.y) / TOUCH.stickRadius;
    const len = Math.hypot(vx, vy);
    const m = Math.min(1, len);
    if (m < TOUCH.deadZone) return { forward: 0, strafe: 0, run: false };
    const scale = (m - TOUCH.deadZone) / (1 - TOUCH.deadZone) / len;
    return { forward: 0 - vy * scale, strafe: vx * scale, run: len >= TOUCH.runAt };
  }
}
