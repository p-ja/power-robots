// Generates the vehicle and helicopter sounds with the ElevenLabs sound effects API and cuts them for the game.
// Run by hand: `npm run sounds` (all), `npm run sounds -- horn-car-1` (one), add `--new` to generate again.
// Needs ffmpeg and ELEVEN_LABS_API_KEY in .env; generating costs credits. Raw sounds stay in .music-cache/.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const engine = 'Steady constant speed, constant pitch, continuous, close-up, dry. No gear changes, no horn, no music, no voices.';
const horn = 'One single short press, then silence. Close-up, dry, outdoors, no echo, no engine, no traffic, no music, no voices.';
const SOUNDS = {
  'engine-car': { loop: true, seconds: 8, text: `Loud small petrol car engine, purring four-cylinder motor right next to the microphone, full volume. ${engine}` },
  'engine-truck': { loop: true, seconds: 8, text: `Big diesel truck engine rumbling, deep and heavy, at low revs. ${engine}` },
  helicopter: {
    loop: true,
    seconds: 8,
    text: 'Loud helicopter hovering nearby, strong rhythmic rotor blade chop, whop whop whop. Steady constant speed and volume, continuous, dry. No music, no voices, no wind.',
  },
  'horn-car-1': { seconds: 1.5, text: `Modern family car horn, two-tone, clear honk. ${horn}` },
  'horn-car-2': { seconds: 1.5, text: `Tiny city car horn, high-pitched cheerful beep. ${horn}` },
  'horn-car-3': { seconds: 1.5, text: `Old American car horn, low brassy honk. ${horn}` },
  'horn-car-4': { seconds: 1.5, text: `Funny vintage rubber bulb clown car horn, honk. ${horn}` },
  'horn-truck-1': { seconds: 2, text: `Big truck air horn, deep and powerful blast. ${horn}` },
  'horn-truck-2': { seconds: 2, text: `Heavy lorry double air horn, low two-note chord blast. ${horn}` },
};
const RATE = 44_100;
const LOOP = 5; // s
const CROSSFADE = 0.4; // s
/** Copy of the loop kept before and after it, so the silence MP3 adds at the ends stays out of the loop (s). */
const PAD = 0.25;
/** Horns: longest honk, and its fade-out (s). */
const HONK = { max: 0.9, fade: 0.08 };
/** Loudness of every file (RMS of full scale) and the highest peak allowed. */
const RMS = 0.16;
const PEAK = 0.89;
const DIR = 'src/audio/effects';
const LOOPS_FILE = 'src/audio/effects.json';

const ffmpeg = (args, input) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...args], { input, maxBuffer: 1 << 28 });

async function generate(name, file) {
  const key = process.env.ELEVEN_LABS_API_KEY;
  if (!key) throw new Error('ELEVEN_LABS_API_KEY is missing in .env');
  const { text, seconds, loop = false } = SOUNDS[name];
  const res = await fetch('https://api.elevenlabs.io/v1/sound-generation?output_format=mp3_44100_128', {
    method: 'POST',
    headers: { 'xi-api-key': key, 'content-type': 'application/json' },
    body: JSON.stringify({ model_id: 'eleven_text_to_sound_v3', text, duration_seconds: seconds, loop, prompt_influence: 0.6 }),
  });
  if (!res.ok) throw new Error(`${name}: ${res.status} ${await res.text()}`);
  writeFileSync(file, Buffer.from(await res.arrayBuffer()));
}

const rms = (pcm) => Math.sqrt(pcm.reduce((sum, x) => sum + x * x, 0) / pcm.length);

/** A stretch from the middle whose end blends into what led to its start. */
function cutLoop(pcm) {
  const n = LOOP * RATE;
  const fade = Math.round(CROSSFADE * RATE);
  const start = Math.round((pcm.length - n) / 2);
  if (start < fade) throw new Error('Too short for a loop');
  const loop = pcm.slice(start, start + n);
  for (let i = 0; i < fade; i++) {
    const t = ((i + 0.5) / fade) * (Math.PI / 2);
    const at = n - fade + i;
    loop[at] = loop[at] * Math.cos(t) + pcm[start - fade + i] * Math.sin(t);
  }
  const pad = PAD * RATE;
  const out = new Float32Array(n + 2 * pad);
  out.set(loop.subarray(n - pad));
  out.set(loop, pad);
  out.set(loop.subarray(0, pad), pad + n);
  return out;
}

/** The honk alone: from its attack until it dies away, at most HONK.max. */
function cutHonk(pcm) {
  const hop = RATE / 100;
  const level = [];
  for (let i = 0; i + hop <= pcm.length; i += hop) level.push(rms(pcm.subarray(i, i + hop)));
  const loud = Math.max(...level) * 0.15;
  const first = level.findIndex((l) => l > loud);
  let last = first;
  // A gap of up to 0.25 s still belongs to the honk (beep-beep).
  for (let i = first; i < level.length && i - last <= 25; i++) if (level[i] > loud) last = i;
  const from = Math.max(0, first - 1) * hop;
  const out = pcm.slice(from, Math.min((last + 2) * hop, from + HONK.max * RATE));
  const fade = HONK.fade * RATE;
  for (let i = 0; i < fade; i++) out[out.length - 1 - i] *= i / fade;
  return out;
}

if (existsSync('.env')) process.loadEnvFile('.env');
const args = process.argv.slice(2);
const names = args.filter((a) => a !== '--new');
for (const name of names) if (!SOUNDS[name]) throw new Error(`No such sound: ${name}`);
mkdirSync('.music-cache', { recursive: true });
mkdirSync(DIR, { recursive: true });
const loops = existsSync(LOOPS_FILE) ? JSON.parse(readFileSync(LOOPS_FILE, 'utf8')) : {};
for (const name of names.length ? names : Object.keys(SOUNDS)) {
  const source = `.music-cache/${name}.mp3`;
  if (args.includes('--new') || !existsSync(source)) await generate(name, source);
  const raw = ffmpeg(['-i', source, '-f', 'f32le', '-ar', `${RATE}`, '-ac', '1', '-']);
  const pcm = new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength));
  const cut = SOUNDS[name].loop ? cutLoop(pcm) : cutHonk(pcm);
  const peak = cut.reduce((max, x) => Math.max(max, Math.abs(x)), 0);
  const gain = Math.min(RMS / rms(cut), PEAK / peak);
  const wav = ['-f', 'f32le', '-ar', `${RATE}`, '-ac', '1', '-i', '-'];
  ffmpeg([...wav, '-map_metadata', '-1', '-b:a', '96k', `${DIR}/${name}.mp3`], Buffer.from(cut.map((x) => x * gain).buffer));
  if (SOUNDS[name].loop) loops[name] = { loopStart: PAD, loopEnd: PAD + LOOP };
  console.log(`${name}: ${(cut.length / RATE).toFixed(2)} s, rms ${(rms(cut) * gain).toFixed(3)}, peak ${(peak * gain).toFixed(2)}`);
}
writeFileSync(LOOPS_FILE, JSON.stringify(loops, null, 2) + '\n');
