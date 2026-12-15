import type { VehicleKind } from '../boards/types';
import type { Vec2 } from '../sim/math';
import { TRAFFIC } from '../sim/traffic';
import type { VehiclePose, VehicleState } from '../sim/vehicles';
import { VEHICLE_SOUNDS } from './effects';
import { loadFile } from './music';
import {
  closingSpeed,
  dopplerRate,
  engineRate,
  engineRunning,
  type Horn,
  type Point,
  SILENT_HORN,
  stepHorn,
} from './traffic';

/** Engine volume standing and at top speed; horns. */
const VOLUME = { idle: 0.35, top: 0.7, horn: 1.1 } as const;
/** Full volume up to `near` metres (the robot's ears are 11 m up), then falling with distance. */
const DISTANCE = { near: 18, rolloff: 1.5 } as const;
/** Time constants: smoothing between frames, and engines starting and stopping (s). */
const SMOOTH = 0.03;
const FADE = 0.12;

export interface TrafficFrame {
  time: number;
  vehicles: readonly VehicleState[];
  /** Where the vehicles are on screen, same order. */
  poses: readonly VehiclePose[];
  ear: { position: Point; forward: Point; up: Point; velocity: Vec2 };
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
  private readonly files = new Map<string, Promise<AudioBuffer | null>>();
  private readonly horns = new Map<string, AudioBuffer>();
  /** Vehicles of each kind heard so far; each takes the next horn, starting anywhere. */
  private readonly nextHorn: Record<VehicleKind, number>;

  constructor(
    private readonly kinds: readonly VehicleKind[],
    private readonly random: () => number = Math.random,
    private readonly load: (url: string) => Promise<ArrayBuffer> = loadFile,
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
    placeListener(ctx.listener, ear.position, ear.forward, ear.up, now);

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
      const { panner } = voice;
      panner.positionX.setTargetAtTime(at.x, now, SMOOTH);
      panner.positionY.setTargetAtTime(at.y, now, SMOOTH);
      panner.positionZ.setTargetAtTime(at.z, now, SMOOTH);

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
    const panner = ctx.createPanner();
    panner.panningModel = 'equalpower'; // HRTF is too heavy for a tablet with this many vehicles
    panner.distanceModel = 'inverse';
    panner.refDistance = DISTANCE.near;
    panner.rolloffFactor = DISTANCE.rolloff;
    panner.connect(ctx.destination);
    const engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engineGain.connect(panner);
    const hornGain = ctx.createGain();
    hornGain.gain.value = VOLUME.horn;
    hornGain.connect(panner);

    const { engine, horns } = VEHICLE_SOUNDS[kind];
    const hornUrl = horns[this.nextHorn[kind]++ % horns.length];
    const voice: Voice = { panner, engineGain, engine: null, hornGain, honk: null, horn: SILENT_HORN, hornUrl };
    void this.file(ctx, hornUrl).then((buffer) => buffer && this.horns.set(hornUrl, buffer));
    void this.file(ctx, engine.url).then((buffer) => {
      if (!buffer) return;
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      source.loopStart = engine.loopStart;
      source.loopEnd = engine.loopEnd;
      source.connect(engineGain);
      // Every vehicle starts elsewhere in the loop, or two side by side would sound like one.
      source.start(0, engine.loopStart + this.random() * (engine.loopEnd - engine.loopStart));
      voice.engine = source;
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

  /** Decoded file, loaded once; null if unavailable (the game goes on without it). */
  private file(ctx: AudioContext, url: string): Promise<AudioBuffer | null> {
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

function placeListener(listener: AudioListener, p: Point, f: Point, u: Point, now: number): void {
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
