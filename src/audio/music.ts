import type { Track } from './tracks';

/** Background level: engines and horns must be heard over the music. */
const VOLUME = 0.25;
/** How long the music takes to fall silent after a fight (s). */
const FADE_OUT = 1.5;

export async function loadFile(url: string): Promise<ArrayBuffer> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  return res.arrayBuffer();
}

/**
 * Background music: one looping track at a time. Owns the audio context, which the other sounds share, so muting
 * and hiding the game silence everything. Only the current track is kept decoded
 * (tens of MB each).
 */
export class Music {
  private ctx: AudioContext | null = null;
  private track: Track | null = null;
  private playing: { source: AudioBufferSourceNode; gain: GainNode } | null = null;
  /** Changes with every play and fade-out, so a track that loads too late is dropped. */
  private turn = 0;
  private hidden = false;

  constructor(
    private isMuted = false,
    private readonly createContext: () => AudioContext = () => new AudioContext(),
    private readonly load: (url: string) => Promise<ArrayBuffer> = loadFile,
  ) {}

  /** Null before the first gesture; suspended while muted or hidden. */
  get context(): AudioContext | null {
    return this.ctx;
  }

  get muted(): boolean {
    return this.isMuted;
  }

  /** Call on every user gesture: browsers allow sound only after one, and iPadOS may stop it later. */
  unlock(): void {
    if (!this.ctx) {
      this.ctx = this.createContext();
      if (this.track) void this.start(this.ctx, this.track);
    }
    this.sync();
  }

  /** Replaces whatever plays with `track`. */
  play(track: Track): void {
    this.turn++;
    this.playing?.source.stop();
    this.playing = null;
    this.track = track;
    if (this.ctx) void this.start(this.ctx, track);
  }

  fadeOut(): void {
    this.turn++;
    this.track = null;
    if (!this.ctx || !this.playing) return;
    const { source, gain } = this.playing;
    const now = this.ctx.currentTime;
    gain.gain.setValueAtTime(VOLUME, now);
    gain.gain.linearRampToValueAtTime(0, now + FADE_OUT);
    source.stop(now + FADE_OUT);
  }

  /** Mutes or unmutes all sound; returns whether it is muted now. */
  toggleMuted(): boolean {
    this.isMuted = !this.isMuted;
    this.sync();
    return this.isMuted;
  }

  /** All sound pauses while the game is not on screen. */
  setHidden(hidden: boolean): void {
    this.hidden = hidden;
    this.sync();
  }

  private sync(): void {
    if (!this.ctx) return;
    const change = this.isMuted || this.hidden ? this.ctx.suspend() : this.ctx.resume();
    change.catch(() => {}); // not allowed yet: the next gesture tries again
  }

  private async start(ctx: AudioContext, track: Track): Promise<void> {
    const turn = this.turn;
    try {
      const buffer = await ctx.decodeAudioData(await this.load(track.url));
      if (turn !== this.turn) return;
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      source.loopStart = track.loopStart;
      source.loopEnd = track.loopEnd;
      const gain = ctx.createGain();
      gain.gain.value = VOLUME;
      source.connect(gain);
      gain.connect(ctx.destination);
      source.start(0, track.loopStart);
      this.playing = { source, gain };
    } catch (e) {
      console.warn('Music unavailable:', e); // the game goes on without it
    }
  }
}
