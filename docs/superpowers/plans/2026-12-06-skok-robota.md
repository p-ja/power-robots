# Skok robota — plan wdrożenia

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Cel:** Spacja = skok; robot ląduje na dachach budynków, chodzi po nich i z nich spada.

**Architektura:** Wysokość stóp `y` i prędkość pionowa `vy` w `RobotState` (`src/sim/`, bez Three.js).
Budynek jest ścianą tylko, gdy jego dach jest wyżej niż stopy; podłoże to najwyższy dach pod środkiem
robota, nie wyżej niż stopy. Render czyta `y` (kamera, bryła, ugięcie przy lądowaniu).

**Stack:** TypeScript, Three.js, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-06-skok-robota-design.md`

## Global Constraints

- `src/sim/` nie importuje Three.js ani DOM.
- Stały krok 60 Hz (`SIM_DT`), render interpoluje `y` jak pozycję.
- Kod, nazwy, komentarze, commity po angielsku; tekst w UI po polsku.
- Szczyt skoku ok. 11 m nad podłożem; g = 30 m/s² → `jumpSpeed = √(2·30·11) ≈ 25.7 m/s`.
- Sterowanie w powietrzu: 30% przyspieszenia/hamowania z ziemi.
- Skok tylko z podłoża i tylko po ponownym wciśnięciu Spacji (trzymanie nie skacze w kółko).

## Review Focus

1. Lądowanie na krawędzi dachu (środek tuż nad dachem) — robot staje na dachu, nie zapada się w budynek.
2. Zejście z dachu w biegu — robot spada obok budynku, nie zostaje „w ścianie” (test w Task 2).
3. Skok przy ścianie budynku wyższego niż szczyt skoku — nie przenika przez ścianę (test w Task 2).
4. Wiele kroków symulacji na klatkę (niskie FPS) — ugięcie kamery nie znika (dlatego render liczy je z `sinceLanding`, nie ze zdarzenia).
5. Teleport nad budynek (`__game.teleport`) — robot staje na dachu, nie w środku budynku (Task 4).

---

### Task 1: Kolizje zależne od wysokości

**Files:**
- Modify: `src/sim/collision.ts`
- Test: `src/sim/collision.test.ts`

**Interfaces:**
- Produces:
  - `export interface Solid extends Rect { height: number }` w `collision.ts` (`Building` z `boards/types.ts` spełnia go strukturalnie).
  - `export const STEP_EPS = 0.01` — tolerancja „stopy na dachu”.
  - `wallsAt(solids: Solid[], feetY: number): Solid[]` — budynki z `height > feetY + STEP_EPS`.
  - `floorUnder(pos: Vec2, feetY: number, solids: Solid[]): number` — największe `height` spośród budynków,
    które zawierają punkt `pos` (środek, z obrotem jak w `pushOutOfRect`) i mają `height <= feetY + STEP_EPS`; inaczej `0`.

- [ ] **Step 1: Testy (failing)**
  - `wallsAt`: budynek 8 m jest ścianą dla `feetY = 0` i `7.9`, nie jest dla `8` i `9`.
  - `floorUnder`: punkt w środku budynku 8 m, `feetY = 9` → `8`; `feetY = 5` → `0`; punkt poza → `0`;
    dwa nakładające się budynki 4 m i 6 m, `feetY = 10` → `6`; budynek obrócony o π/4 — punkt w rogu
    nieobróconego prostokąta, poza obróconym → `0`.
- [ ] **Step 2:** `npm test -- collision` → FAIL (brak eksportów).
- [ ] **Step 3:** Implementacja. Wydziel w `collision.ts` pomocnik `toLocal(pos, rect): Vec2` używany przez `pushOutOfRect` i `floorUnder`.
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** Commit `feat: height-aware wall and floor queries`.

### Task 2: Skok i grawitacja w symulacji

**Files:**
- Modify: `src/sim/robot.ts`, `src/sim/world.ts`
- Test: `src/sim/robot.test.ts`, `src/sim/world.test.ts`

**Interfaces:**
- Consumes: `Solid`, `wallsAt`, `floorUnder` z Task 1.
- Produces:
  - `Command.jump: boolean` (Spacja trzymana).
  - `RobotState` + `y: number` (stopy, m), `vy: number`, `grounded: boolean`, `jumpHeld: boolean`
    (czy w poprzednim kroku `jump` był wciśnięty), `landingSpeed: number` (prędkość opadania przy ostatnim lądowaniu, m/s, ≥ 0),
    `sinceLanding: number` (s od ostatniego lądowania; rośnie tylko na podłożu).
  - `ROBOT` + `gravity: 30`, `jumpSpeed: Math.sqrt(2 * 30 * 11)`, `airControl: 0.3`.
  - `stepRobot(state, cmd, dt, solids: Solid[], bounds)` — zamiast `colliders: Rect[]`.
  - `World.colliders: Solid[]`; `createWorld` ustawia `y: 0, vy: 0, grounded: true, jumpHeld: false, landingSpeed: 0, sinceLanding: 10`.

Kolejność w `stepRobot`:
1. Yaw/pitch i prędkość pozioma jak dziś; gdy `!state.grounded`, limit zmiany prędkości × `airControl`.
2. Ruch poziomy, `resolveCollisions(moved, radius, wallsAt(solids, state.y), bounds)`, ślizg jak dziś.
3. Skok: `cmd.jump && !state.jumpHeld && state.grounded` → `vy = jumpSpeed`, `grounded = false`.
4. Pion: `floor = floorUnder(pos, state.y, solids)` (pozycja po ruchu poziomym).
   - Na podłożu, bez skoku, `floor === y` → nic się nie zmienia.
   - W pozostałych przypadkach (lot, skok, `floor < y` po zejściu z dachu): `grounded = false`, `vy -= gravity·dt`, `y += vy·dt`;
     gdy `y <= floor`: `y = floor`, `landingSpeed = -vy`, `vy = 0`, `grounded = true`, `sinceLanding = 0`.
5. `stridePhase` rośnie tylko gdy `grounded`; `sinceLanding += dt` gdy `grounded`; `jumpHeld = cmd.jump`.

- [ ] **Step 1: Testy (failing)** w `robot.test.ts` (`start()` dostaje nowe pola, `idle` ma `jump: false`):
  - `jump reaches about 11 m and lands back on the ground`: max `y` w [10.5, 11.5]; po 2 s `y === 0`, `grounded`, `landingSpeed ≈ jumpSpeed` (±1).
  - `holding jump does not bounce`: `jump: true` przez 4 s → dokładnie jedno wybicie (liczba przejść `grounded` true→false == 1).
  - `lands on a roof`: budynek 8 m, 20×20, środek (0, −15); robot w (0, 0) biegnie w −z i skacze w kroku 0 → po 3 s `y === 8`, `grounded`, pozycja nad budynkiem.
  - `wall blocks without a jump`: ten sam budynek, bieg bez skoku 3 s → `y === 0`, `z >= −15 + 10 + ROBOT.radius − 1e-6`.
  - `too-tall wall blocks a jump`: budynek 30 m → skok przy biegu, robot nie jest nad budynkiem i `y === 0` po 3 s.
  - `walks off a roof and falls beside it`: start na dachu 8 m (`y: 8`, środek budynku), bieg w +z 4 s → `y === 0`, poza budynkiem, `pushOutOfRect(pos, radius − 1e-6, b) === null`.
  - `stride does not advance in the air`.
  - `air control is weaker`: w locie (`grounded: false`, `y: 20`) `strafe: 1` przez 0.1 s daje ok. 30% zmiany prędkości z ziemi.
- W `world.test.ts`: `jumps onto every board1 building from beside it` — dla każdego budynku: start 6 m od wschodniej ściany, `yaw = π/2`, bieg + skok → po 3 s `y === b.height`.
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Implementacja wg kolejności wyżej. Typy w `robot.test.ts`/`world.test.ts`/`input` dostosuj tylko o nowe pola.
- [ ] **Step 4:** `npm test` → PASS; `npm run build` → bez błędów typów (zaktualizuj `main.ts`/`keys.ts` minimalnie, jeśli trzeba, by build przeszedł — pełne podpięcie w Task 3/4).
- [ ] **Step 5:** Commit `feat: robot jump with gravity and roof landing`.

### Task 3: Spacja w sterowaniu

**Files:**
- Modify: `src/input/keys.ts`, `index.html`
- Test: `src/input/keys.test.ts` (utwórz, jeśli nie ma)

**Interfaces:**
- Consumes: `Command.jump` z Task 2.

- [ ] **Step 1: Test (failing):** `commandFromKeys` z wciśniętym `Space` → `jump: true`; bez → `false`.
- [ ] **Step 2:** `npm test -- keys` → FAIL.
- [ ] **Step 3:** `jump: keys.isDown('Space')`. W `index.html` podpowiedź: `WASD · mysz · Shift · Spacja – skok · V – widok z góry`.
      W `controls.ts` `keydown` dla `Space` wywołaj `e.preventDefault()` (strona nie przewija się).
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** Commit `feat: space bar jumps`.

### Task 4: Render — kamera, bryła, ramiona, teleport

**Files:**
- Modify: `src/render/cameras.ts`, `src/render/arms.ts`, `src/main.ts`

**Interfaces:**
- Consumes: `RobotState.y`, `grounded`, `landingSpeed`, `sinceLanding`; `floorUnder` z Task 1.

- [ ] **Step 1:** `CameraRig.updateFpp`: oczy = interpolowane `y` + `eyeHeight` + kołysanie (× 0 gdy `!curr.grounded`) − ugięcie.
      Ugięcie: `depth = min(2.5, landingSpeed · 0.1)`, `t = curr.sinceLanding + alpha·SIM_DT`,
      `dip = t < 0.35 ? depth · sin(π · t / 0.35) : 0`.
- [ ] **Step 2:** `createRobotBody().update(x, y, z, yaw, topView)` — `group.position.set(x, y, z)`; `main.ts` przekazuje interpolowane `y`.
- [ ] **Step 3:** `arms.update`: gdy `!robot.grounded`, oba ramiona uniesione (`rotation.x` + 0.35, `position.y` + 0.4), bez kołysania.
- [ ] **Step 4:** `__game.teleport(x, z, yaw, pitch)` ustawia `y = floorUnder({x, z}, Infinity, world.colliders)`, `vy = 0`, `grounded = true`.
- [ ] **Step 5:** `npm test` i `npm run build` → PASS.
- [ ] **Step 6: Sprawdzenie w przeglądarce** (`npm run dev`, chrome-devtools): zrzut FPP ze startu; skok w miejscu
      (`__game.controls.keys.press('Space')`) — zrzut w szczycie (widać więcej z góry); wskok na budynek przy szkole
      (bieg + skok), zrzut z dachu; zejście z dachu; widok z góry `V` — bryła robota na dachu.
- [ ] **Step 7:** Commit `feat: camera, body and arms follow the jump`.
