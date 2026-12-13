// Generates the battle music with the ElevenLabs Music API and cuts it into seamless loops.
// Run by hand: `npm run music` (all tracks), `npm run music -- foundry` (one), add `--new` to compose again.
// Needs ffmpeg and ELEVEN_LABS_API_KEY in .env; composing costs credits. Raw songs stay in .music-cache/.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const STYLE =
  'Underneath, short palm-muted distorted electric guitar riffs. Driving, heroic, motivating, aggressive but fun. ' +
  'Strict constant tempo, 4/4, minor key. Starts at full energy on the first beat, keeps the same intensity throughout, ' +
  'no intro, no breakdown, no outro, no fade-out. ' +
  'No vocals, no choir, no folk or sea-shanty melodies, no accordion, no fiddle.';
const intro = 'Instrumental battle music for a video game about giant robots fighting.';
const SONGS = {
  foundry: `${intro} Robot factory: industrial metal percussion up front, hammers on sheet metal, anvils, clanking steel, deep explosive impacts. 140 BPM. ${STYLE}`,
  breaker: `${intro} Fast breakbeat drums up front, rattling chains, metallic clangs and sharp explosion hits. 165 BPM, the fastest and most frantic. ${STYLE}`,
  titans: `${intro} Huge pounding war drums and massive explosions up front, struck steel plates, very low heavy guitar riff. 150 BPM. ${STYLE}`,
};
const LENGTH_MS = 115_000;
const RATE = 48_000;
const CHANNELS = 2;
const HOP = RATE / 100; // feature frames of 10 ms
const CROSSFADE = 0.04; // s
/** Copy of the loop kept before and after it, so the silence MP3 adds at the ends stays out of the loop (s). */
const PAD = 0.25;
const LOUDNESS = -14; // LUFS
const LOOPS_FILE = 'src/audio/loops.json';

const ffmpeg = (args, input) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...args], { input, maxBuffer: 1 << 30 });

async function compose(name, file) {
  const key = process.env.ELEVEN_LABS_API_KEY;
  if (!key) throw new Error('ELEVEN_LABS_API_KEY is missing in .env');
  const res = await fetch('https://api.elevenlabs.io/v1/music?output_format=mp3_48000_192', {
    method: 'POST',
    headers: { 'xi-api-key': key, 'content-type': 'application/json' },
    body: JSON.stringify({
      model_id: 'music_v2_5',
      prompt: SONGS[name],
      music_length_ms: LENGTH_MS,
      force_instrumental: true,
    }),
  });
  if (!res.ok) throw new Error(`${name}: ${res.status} ${await res.text()}`);
  writeFileSync(file, Buffer.from(await res.arrayBuffer()));
}

/** Loudness rises per 10 ms frame in a few frequency bands: the rhythm, regardless of exact waveforms. */
function features(pcm, frames) {
  const cuts = [120, 400, 1200, 4000, 10000];
  const k = cuts.map((hz) => 1 - Math.exp((-2 * Math.PI * hz) / RATE));
  const low = cuts.map(() => 0);
  const n = Math.floor(frames / HOP);
  const bands = cuts.length + 1;
  const out = new Float32Array(n * bands);
  const prev = new Float32Array(bands);
  for (let f = 0; f < n; f++) {
    const sum = new Float64Array(bands);
    for (let i = f * HOP; i < (f + 1) * HOP; i++) {
      const x = (pcm[i * 2] + pcm[i * 2 + 1]) / 2;
      let below = 0;
      for (let b = 0; b < cuts.length; b++) {
        low[b] += k[b] * (x - low[b]);
        sum[b] += (low[b] - below) ** 2;
        below = low[b];
      }
      sum[bands - 1] += (x - below) ** 2;
    }
    for (let b = 0; b < bands; b++) {
      const e = Math.log(sum[b] / HOP + 1e-6);
      out[f * bands + b] = Math.max(0, e - prev[b]);
      prev[b] = e;
    }
  }
  return { out, n, bands };
}

/** The two moments (samples) whose surroundings sound most alike: the song can jump from `end` to `start`. */
function findLoop(pcm, frames) {
  const { out, n, bands } = features(pcm, frames);
  const WINDOW = 400; // 4 s on both sides
  const onset = (f) => {
    let s = 0;
    for (let b = 0; b < bands; b++) s += out[f * bands + b];
    return s;
  };
  const similarity = (a, c) => {
    let ac = 0;
    let aa = 1e-9;
    let cc = 1e-9;
    for (let i = -WINDOW * bands; i < WINDOW * bands; i++) {
      const x = out[a * bands + i];
      const y = out[c * bands + i];
      ac += x * y;
      aa += x * x;
      cc += y * y;
    }
    return ac / Math.sqrt(aa * cc);
  };
  // Only cut right before a clear hit.
  const starts = [];
  for (let f = WINDOW; f < 2000; f++)
    if (onset(f) > onset(f - 1) && onset(f) >= onset(f + 1)) starts.push({ f, o: onset(f) });
  starts.sort((a, b) => b.o - a.o);
  let best = { score: -1, start: 0, end: 0 };
  for (const { f } of starts.slice(0, 24))
    for (let e = n - 3000; e < n - WINDOW; e++) {
      const score = similarity(f, e);
      if (score > best.score) best = { score, start: f, end: e };
    }
  // Line up the hits themselves to well under a frame.
  const start = best.start * HOP - 240;
  const span = RATE / 5;
  let top = { c: -Infinity, shift: 0 };
  const env = (at) => Math.abs(pcm[at * 2] + pcm[at * 2 + 1]);
  for (let shift = -HOP; shift <= HOP; shift += 4) {
    let c = 0;
    for (let i = 0; i < span; i += 4) c += env(start + i) * env(best.end * HOP - 240 + shift + i);
    if (c > top.c) top = { c, shift };
  }
  return { start, end: best.end * HOP - 240 + top.shift, score: best.score };
}

function cutLoop(name, source) {
  const raw = ffmpeg(['-i', source, '-f', 'f32le', '-ar', `${RATE}`, '-ac', `${CHANNELS}`, '-']);
  const pcm = new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength));
  const { start, end, score } = findLoop(pcm, pcm.length / CHANNELS);
  const loop = pcm.slice(start * CHANNELS, end * CHANNELS);
  // The end of the loop blends into what originally led to its start.
  const fade = Math.round(CROSSFADE * RATE);
  for (let i = 0; i < fade; i++) {
    const t = ((i + 0.5) / fade) * (Math.PI / 2);
    for (let c = 0; c < CHANNELS; c++) {
      const at = loop.length - (fade - i) * CHANNELS + c;
      loop[at] = loop[at] * Math.cos(t) + pcm[(start - fade + i) * CHANNELS + c] * Math.sin(t);
    }
  }
  const pad = PAD * RATE * CHANNELS;
  const padded = new Float32Array(loop.length + 2 * pad);
  padded.set(loop.subarray(loop.length - pad));
  padded.set(loop, pad);
  padded.set(loop.subarray(0, pad), pad + loop.length);

  const wav = ['-f', 'f32le', '-ar', `${RATE}`, '-ac', `${CHANNELS}`, '-i', '-'];
  const bytes = Buffer.from(padded.buffer);
  const gain = LOUDNESS - loudness(wav, bytes);
  const file = `src/audio/tracks/${name}.mp3`;
  const filter = `volume=${gain.toFixed(2)}dB,alimiter=limit=0.89:level=false:latency=true`;
  ffmpeg([...wav, '-af', filter, '-map_metadata', '-1', '-b:a', '128k', file], bytes);
  const length = loop.length / CHANNELS / RATE;
  console.log(
    `${name}: ${(start / RATE).toFixed(2)}–${(end / RATE).toFixed(2)} s, loop ${length.toFixed(2)} s, ` +
      `match ${score.toFixed(2)}, gain ${gain.toFixed(1)} dB`,
  );
  return { loopStart: PAD, loopEnd: PAD + length };
}

/** Integrated loudness (LUFS), measured by ffmpeg. */
function loudness(inputArgs, input) {
  const log = ffmpeg(
    [...inputArgs, '-af', 'ebur128=metadata=1,ametadata=print:key=lavfi.r128.I:file=-', '-f', 'null', '/dev/null'],
    input,
  );
  return Number(log.toString().trim().split('=').pop());
}

if (existsSync('.env')) process.loadEnvFile('.env');
const args = process.argv.slice(2);
const names = args.filter((a) => a !== '--new');
for (const name of names) if (!SONGS[name]) throw new Error(`No such track: ${name}`);
mkdirSync('.music-cache', { recursive: true });
mkdirSync('src/audio/tracks', { recursive: true });
const loops = existsSync(LOOPS_FILE) ? JSON.parse(readFileSync(LOOPS_FILE, 'utf8')) : {};
for (const name of names.length ? names : Object.keys(SONGS)) {
  const source = `.music-cache/${name}.mp3`;
  if (args.includes('--new') || !existsSync(source)) await compose(name, source);
  loops[name] = cutLoop(name, source);
  writeFileSync(LOOPS_FILE, JSON.stringify(loops, null, 2) + '\n');
}
