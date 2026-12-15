import type { VehicleKind } from '../boards/types';
import { TRAFFIC } from '../sim/traffic';
import type { VehiclePose, VehicleState } from '../sim/vehicles';
import { VEHICLE_SOUNDS } from './effects';
import { createPanner, type Ear, movePanner, SMOOTH, SoundFiles, startLoop } from './spatial';
import { closingSpeed, dopplerRate, engineRate, engineRunning, type Horn, SILENT_HORN, stepHorn } from './traffic';

/** Engine volume standing and at top speed; horns. */
const VOLUME = { idle: 0.35, top: 0.7, horn: 1.1 } as const;
/** Full volume up to `near` metres (the robot's ears are 11 m up), then falling with distance. */
const DISTANCE = { near: 18, rolloff: 1.5 } as const;
/** Time constant of engines starting and stopping (s). */
const FADE = 0.12;

export interface TrafficFrame {
  time: number;
  vehicles: readonly VehicleState[];
  /** Where the vehicles are on screen, same order. */
  poses: readonly VehiclePose[];
  ear: Ear;
}

interface Voice {
  panner: PannerNode;
  engineGain: GainNode;
  engine: AudioBufferSourceNode | null;
  hornGain: GainNode;
  honk: AudioBufferSourceNode | null;
  horn: Horn;
  hornUrl: string;
}

/** Engines and horns of the vehicles in traffic, heard from the robot's head. */
export class TrafficSound {
  private readonly voices = new Map<number, Voice>();
  private readonly horns = new Map<string, AudioBuffer>();
  /** Vehicles of each kind heard so far; each takes the next horn, starting anywhere. */
  private readonly nextHorn: Record<VehicleKind, number>;

  constructor(
    private readonly kinds: readonly VehicleKind[],
    private readonly random: () => number = Math.random,
    private readonly files = new SoundFiles(),
  ) {
    const anyHorn = (kind: VehicleKind) => Math.floor(random() * VEHICLE_SOUNDS[kind].horns.length);
    this.nextHorn = { car: anyHorn('car'), truck: anyHorn('truck') };
  }

  /** Call every frame. `ctx` is null before the first gesture and suspended while the sound is off. */
  update(ctx: AudioContext | null, frame: TrafficFrame): void {
    // A suspended context's clock stands still: changes would only pile up in it.
    if (!ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    const { ear } = frame;

    frame.vehicles.forEach((v, i) => {
      const running = engineRunning(v);
      let voice = this.voices.get(i);
      if (!running) {
        if (!voice) return;
        voice.engineGain.gain.setTargetAtTime(0, now, FADE);
        voice.honk?.stop();
        voice.honk = null;
        voice.horn = SILENT_HORN;
        return;
      }
      if (!voice) this.voices.set(i, (voice = this.createVoice(ctx, this.kinds[i])));

      const { position, rotation } = frame.poses[i];
      const at = { x: position.x, y: 1, z: position.z };
      movePanner(voice.panner, at, now);

      const speed = v.drive!.speed;
      const topSpeed = TRAFFIC.speed[this.kinds[i]];
      const velocity = { x: -Math.sin(rotation) * speed, z: -Math.cos(rotation) * speed };
      const doppler = dopplerRate(closingSpeed(at, velocity, ear.position, ear.velocity));
      const volume = VOLUME.idle + (VOLUME.top - VOLUME.idle) * Math.min(1, speed / topSpeed);
      voice.engineGain.gain.setTargetAtTime(volume, now, FADE);
      voice.engine?.playbackRate.setTargetAtTime(engineRate(speed, topSpeed) * doppler, now, FADE);

      const horn = stepHorn(voice.horn, speed, frame.time, this.random);
      voice.horn = horn.horn;
      if (horn.honk) this.honk(ctx, voice);
      voice.honk?.playbackRate.setTargetAtTime(doppler, now, SMOOTH);
    });
  }

  private createVoice(ctx: AudioContext, kind: VehicleKind): Voice {
    const panner = createPanner(ctx, DISTANCE.near, DISTANCE.rolloff);
    const engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engineGain.connect(panner);
    const hornGain = ctx.createGain();
    hornGain.gain.value = VOLUME.horn;
    hornGain.connect(panner);

    const { engine, horns } = VEHICLE_SOUNDS[kind];
    const hornUrl = horns[this.nextHorn[kind]++ % horns.length];
    const voice: Voice = { panner, engineGain, engine: null, hornGain, honk: null, horn: SILENT_HORN, hornUrl };
    void this.files.get(ctx, hornUrl).then((buffer) => buffer && this.horns.set(hornUrl, buffer));
    void this.files.get(ctx, engine.url).then((buffer) => {
      if (!buffer) return;
      // Every vehicle starts elsewhere in the loop, or two side by side would sound like one.
      voice.engine = startLoop(ctx, buffer, engine, engineGain, this.random());
    });
    return voice;
  }

  private honk(ctx: AudioContext, voice: Voice): void {
    const buffer = this.horns.get(voice.hornUrl);
    if (!buffer) return;
    voice.honk?.stop();
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(voice.hornGain);
    source.onended = () => {
      source.disconnect();
      if (voice.honk === source) voice.honk = null;
    };
    source.start();
    voice.honk = source;
  }
}
