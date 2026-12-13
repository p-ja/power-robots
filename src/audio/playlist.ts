/** Track for the next fight: any but the last one. `random` is in [0, 1). */
export function pickTrack(names: readonly string[], last: string | null, random: number): string {
  const others = names.filter((name) => name !== last);
  const pool = others.length > 0 ? others : names;
  return pool[Math.floor(random * pool.length)];
}
