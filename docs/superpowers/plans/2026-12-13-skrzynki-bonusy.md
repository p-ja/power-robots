# Power-up Crates Implementation Plan

> **For agentic workers:** execute task by task in one session; steps use checkbox syntax.

**Goal:** crates on the board that give the robot a random 20-second boost.

**Architecture:** `src/sim/powerups.ts` owns crates (seeded places, pickup, respawn) and boost numbers. The active boost
lives on `Fighter`; `stepWorld` applies its multipliers to movement and blows. Rendering and HUD only read the state.

**Tech Stack:** TypeScript, Three.js, Vitest. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-13-skrzynki-bonusy-design.md`

## Global Constraints

- 3 crates; boost 20 s; respawn 20 s after pickup, at least 40 m from the robot, the other crates and the old place.
- Speed ×1.5 (walk and run); blow damage ×2; gravity ×0.5. Thrown vehicles are not changed.
- Monsters never collect crates and walk through them.
- `src/sim/` imports neither Three.js nor DOM; randomness comes from the seed; enemy places for a seed do not change.

## Review Focus

- Boost runs out in mid-air: the robot comes down and can jump again.
- Boost runs out during a wind-up: the blow deals normal damage.
- Crate collected while another boost is active: the new one replaces it, full 20 s.
- Robot flies over a crate or stands on a roof beside it: nothing is collected.
- No place meets the distance: the farthest allowed one is used, never a building or a road.

## Task 1: Crates and boosts in the simulation

Files: create `src/sim/powerups.ts`, `src/sim/powerups.test.ts`; modify `src/boards/types.ts`, `src/boards/board1.ts`,
`src/sim/fighters.ts`, `src/sim/world.ts`, `src/sim/balance.test.ts` (arena without crates)

Produces:

- `BoardData.crates: { count: number; minDistance: number }`
- `BoostKind = 'speed' | 'strength' | 'jump'`, `Boost = { kind: BoostKind; until: number }`, `Fighter.boost: Boost | null`
- `BOOST_TIME = 20`, `CRATE = { radius: 2, height: 3, respawnTime: 20 }`
- `BOOSTS: Record<BoostKind, { speed: number; damage: number; gravity: number }>`, `boostEffect(f: Fighter)`
- `Crate = { position: Vec2; respawnAt: number | null }` (null = on the board), `Crates = { list: Crate[]; rng: number }`
- `isFreeSpot(board, p): boolean`, `createCrates(board, seed): Crates`
- `stepCrates(crates, fighters, board, time, canCollect): { crates: Crates; fighters: Fighter[] }`
- `World.crates: Crates`

Steps:

- [x] Failing tests: places (same seed, allowed ground, distance), pickup, respawn elsewhere, each boost's effect alone,
      replacement, expiry, monsters, end of the fight, defeat, and every line of Review Focus
- [x] Implement; `npm test` and `npx tsc --noEmit` pass; `npm run balance` table is unchanged
- [x] Commit

## Task 2: Crate model and boost bar

Files: create `src/render/crates.ts`; modify `src/render/hud.ts`, `index.html`, `src/main.ts`, `CLAUDE.md`

Produces: `createCrateModels(count): { group: THREE.Group; update(crates: Crate[], time: number): void }`,
`HudState.boost: { kind: BoostKind; left: number } | null` (left 0…1), dev helper `__game.boost(kind)`

- [x] Model: round blue box, wider lid, purple zigzag stripes on the side, the rim and the top; slow turn
- [x] Bar under the health bar, icons 👟 💪 🦘, hidden without a boost
- [x] Screenshots: crate from the robot's eyes and from above against `docs/skrzynka.jpg`; bar on desktop and iPad size
- [x] `npm test`, `npm run build`, `npm run format:check` pass; commit
