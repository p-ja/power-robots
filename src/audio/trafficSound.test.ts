import { describe, expect, it } from 'vitest';
import type { VehicleKind } from '../boards/types';
import type { Drive, VehicleState } from '../sim/vehicles';
import { type TrafficFrame, TrafficSound } from './trafficSound';

const settle = () => new Promise((r) => setTimeout(r));
const param = (value = 1) => {
  const p = { value, calls: 0, setTargetAtTime: (v: number) => void ((p.value = v), p.calls++) };
  return p;
};

/** Just enough of Web Audio to see what plays. */
function setup(kinds: VehicleKind[] = ['car'], broken = '') {
  const sources: { buffer: { name: string }; loop: boolean; on: boolean; playbackRate: { value: number } }[] = [];
  const gains: ReturnType<typeof param>[] = [];
  const panners: { positionX: ReturnType<typeof param> }[] = [];
  const ctx = {
    state: 'running',
    currentTime: 0,
    destination: {},
    listener: Object.fromEntries(
      ['positionX', 'positionY', 'positionZ', 'forwardX', 'forwardY', 'forwardZ', 'upX', 'upY', 'upZ'].map((k) => [
        k,
        param(0),
      ]),
    ),
    decodeAudioData: async (name: unknown) => ({ name }),
    createGain: () => {
      const gain = param();
      gains.push(gain);
      return { gain, connect() {}, disconnect() {} };
    },
    createPanner: () => {
      const p = { positionX: param(0), positionY: param(0), positionZ: param(0), connect() {} };
      panners.push(p);
      return p;
    },
    createBufferSource: () => {
      const s = {
        buffer: { name: '' },
        loop: false,
        on: false,
        playbackRate: param(),
        onended: null as (() => void) | null,
        connect() {},
        disconnect() {},
        start: () => void (s.on = true),
        stop: () => void (s.on = false),
      };
      sources.push(s);
      return s;
    },
  };
  const sound = new TrafficSound(
    kinds,
    () => 0,
    async (url) => {
      if (broken && url.includes(broken)) throw new Error('offline');
      return url as unknown as ArrayBuffer;
    },
  );
  const frame = (time: number, vehicles: VehicleState[]): TrafficFrame => ({
    time,
    vehicles,
    poses: vehicles.map((v) => v.pose),
    ear: {
      position: { x: 0, y: 11, z: 0 },
      forward: { x: 0, y: 0, z: -1 },
      up: { x: 0, y: 1, z: 0 },
      velocity: { x: 0, z: 0 },
    },
  });
  const update = (time: number, ...vehicles: VehicleState[]) =>
    sound.update(ctx as unknown as AudioContext, frame(time, vehicles));
  const playing = (what: string) => sources.filter((s) => s.on && s.buffer.name.includes(what));
  return { ctx, sources, gains, panners, update, playing };
}

const vehicle = (speed: number, x = 0, patch: Partial<VehicleState> = {}): VehicleState => ({
  status: 'intact',
  changedAt: -Infinity,
  pose: { position: { x, z: 0 }, rotation: Math.PI / 2 }, // faces −x
  drive: { speed, away: false } as Drive,
  ...patch,
});

describe('TrafficSound', () => {
  it('loops an engine where the vehicle is, pitched by its movement', async () => {
    const s = setup();
    s.update(0, vehicle(10, 50));
    await settle();
    s.update(0.02, vehicle(10, 50));
    const [engine] = s.playing('engine-car');
    expect(engine.loop).toBe(true);
    expect(s.panners[0].positionX.value).toBe(50);
    const closing = engine.playbackRate.value;
    s.update(0.04, vehicle(10, -50));
    expect(engine.playbackRate.value).toBeLessThan(closing);
  });

  it('has nothing for parked vehicles and different horns for different vehicles', async () => {
    const s = setup(['car', 'car', 'truck', 'car']);
    const parked = vehicle(0, 0, { drive: null });
    s.update(0, vehicle(0), vehicle(0), vehicle(0), parked);
    await settle();
    for (let t = 0; t < 2.1; t += 0.02) s.update(t, vehicle(0), vehicle(0), vehicle(0), parked);
    expect(s.playing('engine')).toHaveLength(3);
    expect(new Set(s.playing('horn').map((h) => h.buffer.name)).size).toBe(3);
    expect(s.playing('horn-truck')).toHaveLength(1);
  });

  it('goes silent when the vehicle is wrecked in the middle of a honk', async () => {
    const s = setup();
    s.update(0, vehicle(0));
    await settle();
    for (let t = 0; t < 2.1; t += 0.02) s.update(t, vehicle(0));
    expect(s.playing('horn')).toHaveLength(1);
    expect(s.gains[0].value).toBeGreaterThan(0);
    s.update(2.12, vehicle(0, 0, { status: 'wrecked' }));
    expect(s.playing('horn')).toHaveLength(0);
    expect(s.gains[0].value).toBe(0);
  });

  it('does nothing while the sound is off', async () => {
    const s = setup();
    s.update(0, vehicle(0));
    await settle();
    s.update(0.02, vehicle(0));
    s.ctx.state = 'suspended';
    const calls = s.gains[0].calls;
    for (let t = 0; t < 30; t += 0.02) s.update(t, vehicle(0));
    expect(s.gains[0].calls).toBe(calls);
    expect(s.playing('horn')).toHaveLength(0);
  });

  it('plays the rest when a file is missing', async () => {
    const s = setup(['car'], 'engine-car');
    s.update(0, vehicle(0));
    await settle();
    for (let t = 0; t < 2.1; t += 0.02) s.update(t, vehicle(0));
    expect(s.playing('engine')).toHaveLength(0);
    expect(s.playing('horn')).toHaveLength(1);
  });
});
