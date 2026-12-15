import type { Vec2 } from '../sim/math';
import type { LoopSound } from './effects';
import { loadFile } from './music';
import type { Point } from './traffic';

// Sounds with a place in the world, heard by the robot: volume and side come from Web Audio's PannerNode.

/** Where the robot's head is, which way it faces and how it moves. */
export interface Ear {
  position: Point;
  forward: Point;
  up: Point;
  velocity: Vec2;
}

/** Time constant that smooths movement between frames (s). */
export const SMOOTH = 0.03;

/** Moves the listener to `ear`; call every frame before the sounds. */
export function placeEar(ctx: AudioContext | null, ear: Ear): void {
  if (!ctx || ctx.state !== 'running') return;
  const { listener, currentTime: now } = ctx;
  const { position: p, forward: f, up: u } = ear;
  if (!listener.positionX) {
    // Older Firefox has only the deprecated setters.
    listener.setPosition(p.x, p.y, p.z);
    listener.setOrientation(f.x, f.y, f.z, u.x, u.y, u.z);
    return;
  }
  listener.positionX.setTargetAtTime(p.x, now, SMOOTH);
  listener.positionY.setTargetAtTime(p.y, now, SMOOTH);
  listener.positionZ.setTargetAtTime(p.z, now, SMOOTH);
  listener.forwardX.setTargetAtTime(f.x, now, SMOOTH);
  listener.forwardY.setTargetAtTime(f.y, now, SMOOTH);
  listener.forwardZ.setTargetAtTime(f.z, now, SMOOTH);
  listener.upX.setTargetAtTime(u.x, now, SMOOTH);
  listener.upY.setTargetAtTime(u.y, now, SMOOTH);
  listener.upZ.setTargetAtTime(u.z, now, SMOOTH);
}

/** Full volume up to `near` metres, then falling with distance. */
export function createPanner(ctx: AudioContext, near: number, rolloff: number): PannerNode {
  const panner = ctx.createPanner();
  panner.panningModel = 'equalpower'; // HRTF is too heavy for a tablet with this many sounds
  panner.distanceModel = 'inverse';
  panner.refDistance = near;
  panner.rolloffFactor = rolloff;
  panner.connect(ctx.destination);
  return panner;
}

export function movePanner(panner: PannerNode, at: Point, now: number): void {
  panner.positionX.setTargetAtTime(at.x, now, SMOOTH);
  panner.positionY.setTargetAtTime(at.y, now, SMOOTH);
  panner.positionZ.setTargetAtTime(at.z, now, SMOOTH);
}

/** Plays `sound` in a loop into `to`, starting at `offset` (0–1) of the loop. */
export function startLoop(
  ctx: AudioContext,
  buffer: AudioBuffer,
  sound: LoopSound,
  to: AudioNode,
  offset = 0,
): AudioBufferSourceNode {
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  source.loopStart = sound.loopStart;
  source.loopEnd = sound.loopEnd;
  source.connect(to);
  source.start(0, sound.loopStart + offset * (sound.loopEnd - sound.loopStart));
  return source;
}

/** Decoded files, each loaded once; null if unavailable (the game goes on without it). */
export class SoundFiles {
  private readonly files = new Map<string, Promise<AudioBuffer | null>>();

  constructor(private readonly load: (url: string) => Promise<ArrayBuffer> = loadFile) {}

  get(ctx: AudioContext, url: string): Promise<AudioBuffer | null> {
    let file = this.files.get(url);
    if (!file) {
      file = this.load(url)
        .then((data) => ctx.decodeAudioData(data))
        .catch((e: unknown) => {
          console.warn('Sound unavailable:', e);
          return null;
        });
      this.files.set(url, file);
    }
    return file;
  }
}
