import { describe, expect, it } from 'vitest';
import { helicopterPose } from '../sim/helicopter';
import { HelicopterSound } from './helicopterSound';
import { SoundFiles } from './spatial';

const route = { center: { x: 0, z: 0 }, radiusX: 100, radiusZ: 100, altitude: 40, period: 30, phase: 0 };
const param = () => {
  const p = { value: 1, setTargetAtTime: (v: number) => void (p.value = v) };
  return p;
};

describe('HelicopterSound', () => {
  it('loops one rotor that follows the helicopter, higher when closing in than when leaving', async () => {
    const sources: { loop: boolean; playbackRate: { value: number } }[] = [];
    const panner = { positionX: param(), positionY: param(), positionZ: param(), connect() {} };
    const ctx = {
      state: 'suspended',
      currentTime: 0,
      destination: {},
      decodeAudioData: async () => ({}),
      createGain: () => ({ gain: param(), connect() {} }),
      createPanner: () => panner,
      createBufferSource: () => {
        const s = { loop: false, playbackRate: param(), connect() {}, start() {} };
        sources.push(s);
        return s;
      },
    };
    const sound = new HelicopterSound(route, new SoundFiles(async () => new ArrayBuffer(0)));
    // Beside the point reached at 7.5 s: closing in before, leaving after.
    const { x, z } = helicopterPose(route, 7.5).position;
    const up = { x: 0, y: 1, z: 0 };
    const ear = { position: { x, y: 11, z }, forward: { x: 0, y: 0, z: -1 }, up, velocity: { x: 0, z: 0 } };
    const update = (t: number) => sound.update(ctx as unknown as AudioContext, t, ear);

    update(4);
    await new Promise((r) => setTimeout(r));
    expect(sources).toHaveLength(0); // sound off
    ctx.state = 'running';
    update(4);
    await new Promise((r) => setTimeout(r));
    update(4);
    expect(sources).toHaveLength(1);
    expect(sources[0].loop).toBe(true);
    expect(panner.positionX.value).toBeCloseTo(helicopterPose(route, 4).position.x);
    expect(sources[0].playbackRate.value).toBeGreaterThan(1.05);
    update(11);
    expect(sources[0].playbackRate.value).toBeLessThan(0.95);
  });
});
