import { describe, expect, it } from 'vitest';
import { Music } from './music';
import type { Track } from './tracks';

const track = (name: string): Track => ({ name, url: name, loopStart: 0.25, loopEnd: 80 });
const settle = () => new Promise((r) => setTimeout(r));

/** Just enough of Web Audio to see what plays. */
function setup(muted = false) {
  const playing = new Set<string>();
  const sources: { loop: boolean; loopStart: number; loopEnd: number; offset: number }[] = [];
  const loads = new Map<string, { ok: () => void; fail: () => void }>();
  const ctx = {
    state: 'suspended',
    currentTime: 0,
    destination: {},
    resume: async () => void (ctx.state = 'running'),
    suspend: async () => void (ctx.state = 'suspended'),
    decodeAudioData: async (data: unknown) => ({ name: data }),
    createGain: () => ({
      gain: { value: 1, setValueAtTime() {}, linearRampToValueAtTime() {}, cancelScheduledValues() {} },
      connect() {},
      disconnect() {},
    }),
    createBufferSource: () => {
      const s = {
        buffer: null as unknown as { name: string },
        loop: false,
        loopStart: 0,
        loopEnd: 0,
        offset: 0,
        connect() {},
        start(_when: number, offset: number) {
          s.offset = offset;
          playing.add(s.buffer.name);
        },
        stop: () => void playing.delete(s.buffer.name),
      };
      sources.push(s);
      return s;
    },
  };
  let created = 0;
  const music = new Music(
    muted,
    () => {
      created++;
      return ctx as unknown as AudioContext;
    },
    (url) =>
      new Promise((resolve, reject) =>
        loads.set(url, { ok: () => resolve(url as unknown as ArrayBuffer), fail: () => reject(new Error('offline')) }),
      ),
  );
  return { music, ctx, playing, sources, loads, created: () => created };
}

describe('Music', () => {
  it('waits for the first gesture, then loops the track between its loop points', async () => {
    const s = setup();
    s.music.play(track('a'));
    expect(s.created()).toBe(0);
    s.music.unlock();
    s.loads.get('a')!.ok();
    await settle();
    expect(s.ctx.state).toBe('running');
    expect([...s.playing]).toEqual(['a']);
    expect(s.sources[0]).toMatchObject({ loop: true, loopStart: 0.25, loopEnd: 80, offset: 0.25 });
  });

  it('drops a track that loads after the next fight began', async () => {
    const s = setup();
    s.music.unlock();
    s.music.play(track('a'));
    s.music.play(track('b'));
    s.loads.get('b')!.ok();
    await settle();
    s.loads.get('a')!.ok();
    await settle();
    expect([...s.playing]).toEqual(['b']);
  });

  it('does not start a track that loads after its fight ended', async () => {
    const s = setup();
    s.music.unlock();
    s.music.play(track('a'));
    s.music.fadeOut();
    s.loads.get('a')!.ok();
    await settle();
    expect(s.playing.size).toBe(0);
  });

  it('plays one track at a time', async () => {
    const s = setup();
    s.music.unlock();
    for (const name of ['a', 'b']) {
      s.music.play(track(name));
      s.loads.get(name)!.ok();
      await settle();
    }
    expect([...s.playing]).toEqual(['b']);
  });

  it('stays silent while muted or hidden, also after more gestures', () => {
    const s = setup(true);
    s.music.play(track('a'));
    s.music.unlock();
    expect(s.ctx.state).toBe('suspended');
    s.music.setHidden(true);
    s.music.setHidden(false);
    expect(s.ctx.state).toBe('suspended');
    expect(s.music.toggleMuted()).toBe(false);
    expect(s.ctx.state).toBe('running');
    s.music.setHidden(true);
    s.music.unlock();
    expect(s.ctx.state).toBe('suspended');
  });

  it('survives a track that fails to load', async () => {
    const s = setup();
    s.music.unlock();
    s.music.play(track('a'));
    s.loads.get('a')!.fail();
    await settle();
    s.music.play(track('b'));
    s.loads.get('b')!.ok();
    await settle();
    expect([...s.playing]).toEqual(['b']);
  });
});
