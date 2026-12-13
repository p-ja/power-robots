import loops from './loops.json';
import breaker from './tracks/breaker.mp3';
import foundry from './tracks/foundry.mp3';
import titans from './tracks/titans.mp3';

/** A battle track; it repeats between `loopStart` and `loopEnd` (s). */
export interface Track {
  name: string;
  url: string;
  loopStart: number;
  loopEnd: number;
}

// The files and loops.json come from `npm run music` (scripts/generate-music.mjs).
export const TRACKS: readonly Track[] = [
  { name: 'foundry', url: foundry, ...loops.foundry },
  { name: 'breaker', url: breaker, ...loops.breaker },
  { name: 'titans', url: titans, ...loops.titans },
];
