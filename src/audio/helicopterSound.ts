import type { HelicopterRoute } from '../boards/types';
import { helicopterPose } from '../sim/helicopter';
import { HELICOPTER_SOUND } from './effects';
import { createPanner, type Ear, movePanner, SMOOTH, SoundFiles, startLoop } from './spatial';
import { closingSpeed, dopplerRate } from './traffic';

const VOLUME = 1;
/** It flies high and is loud: heard across most of the board. */
const DISTANCE = { near: 60, rolloff: 1.4 } as const;
/** Much faster than the vehicles (up to 36 m/s), so its Doppler effect needs little exaggeration. */
const EXAGGERATE = 1.5;

/** The helicopter's rotor. */
export class HelicopterSound {
  private panner: PannerNode | null = null;
  private rotor: AudioBufferSourceNode | null = null;

  constructor(
    private readonly route: HelicopterRoute,
    private readonly files = new SoundFiles(),
  ) {}

  /** Call every frame with the time shown on screen. */
  update(ctx: AudioContext | null, time: number, ear: Ear): void {
    if (!ctx || ctx.state !== 'running') return;
    this.panner ??= this.start(ctx);
    const at = helicopterPose(this.route, time).position;
    movePanner(this.panner, at, ctx.currentTime);
    const step = 0.05;
    const later = helicopterPose(this.route, time + step).position;
    const velocity = { x: (later.x - at.x) / step, z: (later.z - at.z) / step };
    const rate = dopplerRate(closingSpeed(at, velocity, ear.position, ear.velocity), EXAGGERATE);
    this.rotor?.playbackRate.setTargetAtTime(rate, ctx.currentTime, SMOOTH);
  }

  private start(ctx: AudioContext): PannerNode {
    const panner = createPanner(ctx, DISTANCE.near, DISTANCE.rolloff);
    const gain = ctx.createGain();
    gain.gain.value = VOLUME;
    gain.connect(panner);
    void this.files.get(ctx, HELICOPTER_SOUND.url).then((buffer) => {
      if (buffer) this.rotor = startLoop(ctx, buffer, HELICOPTER_SOUND, gain);
    });
    return panner;
  }
}
