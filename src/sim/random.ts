// Deterministic randomness kept in the simulation state (same game, same result — needed for PvP).

/** mulberry32 as a pure step: the value in [0, 1) and the state to keep for the next draw. */
export function nextRandom(state: number): { value: number; state: number } {
  const a = (state + 0x6d2b79f5) >>> 0;
  let t = Math.imul(a ^ (a >>> 15), a | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return { value: ((t ^ (t >>> 14)) >>> 0) / 4294967296, state: a };
}
