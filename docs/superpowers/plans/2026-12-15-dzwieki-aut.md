# Vehicle Sounds Implementation Plan

**Goal:** Engines and horns for driving vehicles, with distance, direction and Doppler.

**Architecture:** Pure rules in `src/audio/traffic.ts`; `TrafficSound` applies them to Web Audio nodes every frame,
in the `AudioContext` owned by `Music`. Sound files are generated once by a script.

**Spec:** `docs/superpowers/specs/2026-12-15-dzwieki-aut-design.md`

## Global Constraints

- `src/sim/` unchanged; code and comments in English; Prettier on `src`.
- No push: the author listens first.

## Review Focus

- World reset (time jumps back to 0): old horn timers must not silence vehicles.
- Muted for minutes: no automation events or overdue honks pile up.
- A vehicle leaves the board and returns elsewhere: silent while away.
- A vehicle is wrecked mid-honk: the horn stops.
- A file fails to load: the rest still plays.

## Tasks

- [x] **1. Sound files.** `scripts/generate-sounds.mjs`, `npm run sounds`; `src/audio/effects/` = `engine-car`,
  `engine-truck`, `horn-car-1..4`, `horn-truck-1..2`; `effects.json` with `{loopStart, loopEnd}` of the engines. Check spectra and loop seams.
- [x] **2. Rules.** `traffic.ts`: `engineRunning(state)`, `engineRate(speed, topSpeed)`, `dopplerRate(closingSpeed)`,
  `closingSpeed(source, sourceVelocity, listener, listenerVelocity)`, `stepHorn(horn, speed, time, random) → {horn, honk}`. Tests first.
- [x] **3. Playback.** `Music.context`; `TrafficSound.update(ctx, frame)`; test with a fake context (all Review Focus lines).
- [x] **4. Game.** `main.ts`, help text and README (`M` = all sound), `CLAUDE.md`. Check in the browser, `npm test`, `npm run build`.
