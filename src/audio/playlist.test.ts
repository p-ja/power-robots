import { describe, expect, it } from 'vitest';
import { pickTrack } from './playlist';

const NAMES = ['a', 'b', 'c'];
const DRAWS = [0, 0.2, 0.4, 0.5, 0.7, 0.999999];

describe('pickTrack', () => {
  it('never repeats the last track', () => {
    for (const last of NAMES) for (const r of DRAWS) expect(pickTrack(NAMES, last, r)).not.toBe(last);
  });

  it('can pick every track at first and every other track later', () => {
    expect(new Set(DRAWS.map((r) => pickTrack(NAMES, null, r)))).toEqual(new Set(NAMES));
    expect(new Set(DRAWS.map((r) => pickTrack(NAMES, 'b', r)))).toEqual(new Set(['a', 'c']));
  });

  it('ignores a last track that no longer exists', () => {
    expect(new Set(DRAWS.map((r) => pickTrack(NAMES, 'gone', r)))).toEqual(new Set(NAMES));
  });

  it('repeats the only track there is', () => {
    expect(pickTrack(['a'], 'a', 0.5)).toBe('a');
  });
});
