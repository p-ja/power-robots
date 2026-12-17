# Vider (Fifth Enemy) Implementation Plan

**Goal:** A fifth enemy that hits all around with tentacles up close and shoots a dodgeable beam from afar.

**Architecture:** One attack state per fighter, as before; `AttackState.beam` says which attack it is and `aim` holds the
locked target point. Geometry lives in `src/sim/beam.ts`; the computer chooses the attack through `Command.beam`.

**Spec:** `docs/superpowers/specs/2026-12-17-przeciwnik-vider-design.md`

## Global Constraints

- `src/sim/` without Three.js or DOM; code and comments in English; Prettier on `src`.
- The other enemies behave exactly as before. No push: the author plays first.

## Review Focus

- The player directly behind Vider (angle exactly π): tentacles hit despite rounding.
- The player jumps over the beam: no damage.
- The player hides while the holes already glow: the beam stops at the building.
- Vider falls while charging or right after a shot: no beam or glow stays on the board.
- Board reset after a shot: no old beam, the first shot again after 4 s.

## Tasks

- [x] **1. Beam geometry.** `beam.ts`: `muzzle(body, spec)`, `rayEnd(from, aim, range, solids)`, `rayHits(from, to, width, target)`,
  `seesTarget(...)`. Tests first.
- [x] **2. Attack and AI.** `BeamSpec`, `AttackState.beam/aim`, `Fighter.shot`, `Command.beam?`; `world.ts`, `ai.ts`. Tests through `stepWorld`.
- [x] **3. Numbers.** `vider` in `FIGHTERS`, `ENEMY_ORDER`; the dodger in `balance.test.ts` steps aside from beams.
- [x] **4. Model.** `src/render/vider.ts`: parts from the drawing, tentacles along curves, glow, beams; `ENEMY_MODELS`.
- [x] **5. Docs and check.** Screenshots from the spec, `CLAUDE.md`, `README.md`, the `adding-enemies` skill, final numbers in the spec.
