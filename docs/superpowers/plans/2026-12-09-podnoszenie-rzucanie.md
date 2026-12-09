# Podnoszenie i rzucanie pojazdów — plan implementacji

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Robot łapie pojazd jednym przyciskiem (`E` / przycisk dotykowy) i tym samym przyciskiem rzuca go łukiem; pojazd rozbija się przy uderzeniu i niszczy trafione pojazdy.

**Architecture:** Stan ręki (`World.hand`) i lot (`VehicleState.flight`) w `src/sim/` — czysta logika, testy w Node. Lot to wzór na rzut ukośny z punktu startu, prędkości i czasu rzutu; trafienia sprawdzane co krok 60 Hz. Render tylko czyta stan: ramiona, pojazd w ręce przyczepiony do kamery FPP, lot ze wzoru, rozpad od wysokości uderzenia.

**Tech Stack:** TypeScript, Three.js, Vitest, Vite.

**Spec:** `docs/superpowers/specs/2026-12-09-podnoszenie-rzucanie-design.md`

## Global Constraints

- `src/sim/` nie importuje Three.js ani DOM.
- Stały krok 60 Hz (`SIM_DT`); render interpoluje.
- Sterowanie przez `Command`; `grab` działa na świeże naciśnięcie (jak `jump`).
- Kod i komentarze po angielsku; Prettier (pojedyncze cudzysłowy, 120 znaków).
- Grawitacja lotu = `ROBOT.gravity` (30 m/s²).
- Liczby startowe: zasięg ręki 9 m, stożek ±45°, różnica wysokości ≤ 6 m, chwyt auto 0,4 s / ciężarówka 1 s, pusty chwyt 0,3 s, prędkość z ciężarówką 60%, rzut auta ~40 m, ciężarówki ~15–20 m (pitch 0, płasko).

## Review Focus

- Grab trzymany przez cały chwyt i dalej → nie rzuca, dopóki gracz nie puści i nie naciśnie znowu (test w Task 3).
- Pojazd jadący w chwili chwytu → znika z ruchu (`drive = null`), inne auta nie hamują przed trzymanym/lecącym (test w Task 2).
- Rzut prosto w dół / pod nogi → wrak przy robocie, robot go nie „nadeptuje” drugi raz i nic się nie wysypuje (test w Task 4).
- Rzut tuż przy ścianie budynku (robot przyklejony do ściany) → wrak przy ścianie, nie po drugiej stronie (test w Task 4).
- Wrak po rzucie wraca na miejsce startu z planszy, nie tam, gdzie spadł (test w Task 4).

---

### Task 1: Komenda `grab` (klawiatura i dotyk)

**Files:**

- Modify: `src/sim/robot.ts` (`Command`), `src/input/keys.ts`, `src/input/touch.ts`
- Modify (literały `Command`): `src/sim/world.test.ts`, `src/sim/traffic.test.ts`, `src/sim/robot.test.ts`, `src/sim/vehicles.test.ts`, `src/input/touch.test.ts`
- Test: `src/input/keys.test.ts`, `src/input/touch.test.ts`

**Interfaces:**

- Produces: `Command.grab: boolean` (trzymany); `TouchRole = 'stick' | 'look' | 'jump' | 'grab'`; `mergeCommands` łączy `grab` przez `||`.

- [ ] **Step 1: Testy:** `keys.test.ts` — `'E maps to grab'`: po `press('KeyE')` `commandFromKeys(...).grab === true`, bez — `false`. `touch.test.ts` — `'grab finger holds grab until lifted'`: `down(1, 0, 0, 'grab')` → `takeCommand().grab === true`; `up(1)` → `false`; `clear()` też zeruje. `mergeCommands` — `grab` z jednej strony daje `true`.
- [ ] **Step 2:** `npm test` — FAIL (brak pola).
- [ ] **Step 3:** Dodaj `grab: boolean` do `Command` (komentarz: held; grab/throw starts only on a fresh press), `grab: keys.isDown('KeyE')`, w `TouchState` zbiór `grabFingers` (jak `jumpFingers`), `grab` w `mergeCommands` i `takeCommand`. Uzupełnij `grab: false` w literałach testów.
- [ ] **Step 4:** `npm test` — PASS; `npx tsc --noEmit` — bez błędów.
- [ ] **Step 5:** Commit `feat: grab command from E key and touch`.

### Task 2: Stany pojazdu `held` / `thrown`, wysokość pozy, wzór lotu

**Files:**

- Modify: `src/sim/math.ts`, `src/sim/vehicles.ts`, `src/sim/traffic.ts`
- Create: `src/sim/flight.ts` (na razie tylko typ i wzór)
- Test: `src/sim/vehicles.test.ts`, `src/sim/traffic.test.ts`, `src/sim/flight.test.ts`

**Interfaces:**

- Produces:
  - `math.ts`: `export type Vec3 = { x: number; y: number; z: number }`.
  - `vehicles.ts`: `VehicleStatus = 'intact' | 'held' | 'thrown' | 'wrecked'`; `VehiclePose.y?: number` — wysokość spodu pojazdu nad ziemią, brak = 0; `VehicleState.flight?: Flight` (tylko przy `thrown`).
  - `vehicleOnGround(s: VehicleState, time: number): boolean` — `vehicleShown` i status `intact` lub `wrecked` (to, o co mogą się zatrzymać auta i co blokuje respawn).
  - `flight.ts`: `interface Flight { from: Vec3; velocity: Vec3; at: number }` (`from` = środek spodu pojazdu), `flightPosition(f: Flight, time: number): Vec3` = `from + velocity·t`, `y − ½·g·t²`, `t = time − at`, `g = ROBOT.gravity`.

- [ ] **Step 1: Testy:** `flight.test.ts` — `flightPosition` w `t=0` to `from`; po 1 s przy `velocity {10, 15, 0}` → `{x+10, y+15−15, z}`. `vehicles.test.ts` — `'robot does not stomp a held or thrown vehicle'` (stan `held`/`thrown` pod robotem zostaje); `'held vehicle does not block a respawn spot'`. `traffic.test.ts` — `'cars do not brake for a held vehicle'`: auto jadące z pojazdem `held` przed sobą na pasie (`drive: null`) utrzymuje prędkość jak bez przeszkody.
- [ ] **Step 2:** `npm test` — FAIL.
- [ ] **Step 3:** Implementacja: w `stepVehicles` po gałęzi `wrecked` — `if (s.status !== 'intact') return;`; warunek „miejsce wolne” i `others` w `stepTraffic` używają `vehicleOnGround` zamiast `vehicleShown` (pozostałe wywołania `vehicleShown` w `traffic.ts` dotyczą aut z `drive` — sprawdź i zamień tam, gdzie chodzi o przeszkodę). `stepTraffic` już pomija `status !== 'intact'`.
- [ ] **Step 4:** `npm test` — PASS.
- [ ] **Step 5:** Commit `feat: held and thrown vehicle states`.

### Task 3: Ręka robota — chwyt, trzymanie, rzut

**Files:**

- Create: `src/sim/carry.ts`, `src/sim/carry.test.ts`
- Modify: `src/sim/robot.ts` (parametr `speedScale`), `src/sim/world.ts`

**Interfaces:**

- Consumes: `Command.grab`, `Flight`, `VehicleState`, `VEHICLE_SIZE`, `pushOutOfRect`, `vehicleRect`, `forwardFromYaw`, `rightFromYaw`.
- Produces:
  - `CARRY` (stałe): `reach: 9`, `cone: Math.PI / 4`, `maxDrop: 6`, `grabTime: { car: 0.4, truck: 1 }`, `emptyTime: 0.3`, `truckSpeed: 0.6`, `hold` (punkt trzymania względem robota: auto — 4 m przed, 3 m w prawo, spód na 8 m; ciężarówka — 1 m przed, spód na 13 m), `throwAngle` (~0,3 rad), `minAngle: −π/6`, `maxAngle: π/3`, `throwSpeed: { car, truck }` (dobrane tak, by testy zasięgu przeszły; start ~36 i ~16 m/s).
  - `type HandPhase = 'idle' | 'reaching' | 'holding'`; `interface Hand { phase; vehicle: number | null; since: number; grabHeld: boolean; thrownAt: number }` (`thrownAt` = czas ostatniego rzutu, −∞ na start — dla animacji zamachu).
  - `createHand(): Hand`.
  - `stepCarry(hand: Hand, vehicles: VehicleState[], robot: RobotState, cmd: Command, board: BoardData, time: number): { hand: Hand; vehicles: VehicleState[] }`.
  - `holdSpeedScale(hand: Hand, board: BoardData): number` — 0,6 gdy ręka (w `reaching` z celem lub `holding`) ma ciężarówkę, inaczej 1.
  - `heldPose(robot: RobotState, kind: VehicleKind): VehiclePose` — punkt trzymania w świecie (`rotation` = yaw robota).
  - `stepRobot(..., bounds, speedScale = 1)` — mnoży `walkSpeed`/`runSpeed`.
  - `World.hand: Hand`; `stepWorld`: robot (ze `speedScale`) → `stepCarry` → (Task 4: loty) → ruch aut → `stepVehicles`.

Zachowanie `stepCarry` (świeże naciśnięcie = `cmd.grab && !hand.grabHeld`; zawsze zapisuje `grabHeld = cmd.grab`):

- `idle` + świeże: cel = najbliższy pojazd `intact`, `vehicleShown`, z `pushOutOfRect(robot.position, CARRY.reach, rect) !== null`, kąt między kierunkiem patrzenia a kierunkiem do środka pojazdu ≤ `cone` (albo robot stoi na obrysie), `|robot.y − (pose.y ?? 0)| ≤ maxDrop`. Jest → pojazd `held`, `drive: null`, `changedAt: time`; ręka `reaching` z `vehicle`. Brak → `reaching` z `vehicle: null`.
- `reaching`: po `grabTime[kind]` (lub `emptyTime` bez celu) → `holding` (lub `idle`). Naciśnięcia ignorowane.
- `holding` + świeże: pojazd `thrown` z `flight = { from: heldPose(...) jako Vec3, velocity, at: time }`; kąt = `clamp(throwAngle + robot.pitch, minAngle, maxAngle)`; `velocity` = kierunek yaw × `cos` · speed + prędkość robota, `y = sin · speed + robot.vy`; ręka `idle`, `thrownAt = time`.
- Co krok, gdy ręka trzyma pojazd (`reaching` z celem lub `holding`): `pose = heldPose(robot, kind)`.

- [ ] **Step 1: Testy (`carry.test.ts`, mała plansza z jednym autem i jedną ciężarówką, robot w zadanym miejscu, `stepWorld` lub `stepCarry` krok po kroku):**
  - `'grabs the car in front'` — auto 7 m przed robotem → `held`, `drive === null`, ręka `reaching`.
  - `'does not grab behind or too far'` — auto za robotem / 15 m przed → nic, ręka `reaching` bez celu, po 0,3 s `idle`.
  - `'picks the nearest'` — dwa auta w zasięgu → bliższe.
  - `'does not grab a wreck'`.
  - `'does not grab a car far below a roof'` — robot na dachu 10 m.
  - `'car is held after 0.4 s, truck after 1 s'`.
  - `'pressing during the reach does nothing'`.
  - `'holding the button does not throw'` — `grab` trzymany 2 s od chwytu → wciąż `holding`; puść i naciśnij → `thrown`.
  - `'robot carrying a truck is slower'` — prędkość po 3 s biegu ≈ 0,6 × `runSpeed`.
- [ ] **Step 2:** `npm test` — FAIL.
- [ ] **Step 3:** Implementacja `carry.ts`, `speedScale` w `stepRobot`, `hand` w `World` i `createWorld`, wpięcie w `stepWorld`.
- [ ] **Step 4:** `npm test` — PASS.
- [ ] **Step 5:** Commit `feat: robot grabs, holds and throws vehicles`.

### Task 4: Lot i trafienia

**Files:**

- Modify: `src/sim/flight.ts`, `src/sim/world.ts`
- Test: `src/sim/flight.test.ts`

**Interfaces:**

- Consumes: `Flight`, `flightPosition`, `Solid`, `pushOutOfRect`, `vehicleRect`, `wreckVehicle`, `VEHICLE_SIZE`, `Bounds`.
- Produces: `stepFlights(vehicles: VehicleState[], board: BoardData, solids: Solid[], time: number): VehicleState[]` — dla każdego `thrown`: `p = flightPosition(flight, time)`, `pose = { position: {p.x, p.z}, y: p.y, rotation }`; trafienie (koło promienia `width/2` wokół środka) → rzucony staje się wrakiem w miejscu uderzenia (`y = max(0, p.y)`, `flight` usunięty):
  - ziemia: `p.y ≤ 0`;
  - budynek: `pushOutOfRect(p, r, solid) !== null && p.y < solid.height`;
  - brzeg: środek poza `board.bounds` (pozycja przycięta do granic);
  - pojazd: inny `intact`, `vehicleShown`, obrys zachodzi na koło, `p.y < VEHICLE_SIZE[kind].height` → **oba** wraki.
  - Wywołanie w `stepWorld` po `stepCarry`, przed ruchem aut.

- [ ] **Step 1: Testy (`flight.test.ts`, przez `stepWorld` z robotem i rzutem; pusta plansza = `board1` bez budynków/pojazdów poza testowanymi):**
  - `'thrown car lands about 40 m away'` — pitch 0: wrak w odległości 35–45 m od robota, `y` 0.
  - `'thrown truck lands 13–22 m away'`.
  - `'looking up throws farther, looking down nearer'`.
  - `'hits a car on the way: both wrecked'`.
  - `'flies over a car when high enough'` — cel 10 m przed robotem, lot nad nim (spód wyżej niż dach celu) → cel `intact`.
  - `'hits a building wall at height'` — ściana 15 m przed, budynek 10 m → wrak przy ścianie (`|x − ściana| < 3`), `y > 0`.
  - `'robot next to a wall throws into it'` — robot przy ścianie, wrak po stronie robota.
  - `'throw down lands at the robot's feet and stays a wreck'` — pitch −80°: wrak < 10 m, kolejne kroki nic nie zmieniają (robot stoi na wraku).
  - `'leaves the board: wreck at the edge'`.
  - `'thrown wreck respawns at its board spot'` — po 10 s i odejściu robota pojazd `intact` na `board.vehicles[i].position`, bez `y`/`flight`.
- [ ] **Step 2:** `npm test` — FAIL.
- [ ] **Step 3:** Implementacja `stepFlights`, wpięcie w `stepWorld`. Respawn w `stepVehicles` tworzy pozę od nowa — sprawdź, że nie zostaje `y` ani `flight`. Dostrój `CARRY.throwSpeed`, aż testy zasięgu przejdą.
- [ ] **Step 4:** `npm test` — PASS.
- [ ] **Step 5:** Commit `feat: thrown vehicles fly and wreck what they hit`.

### Task 5: Render, przycisk dotykowy, podpowiedź

**Files:**

- Create: `src/render/carry.ts`, `src/render/carry.test.ts`
- Modify: `src/render/arms.ts`, `src/render/vehicles.ts`, `src/render/pose.ts`, `src/input/touchControls.ts`, `index.html`, `src/main.ts`

**Interfaces:**

- Consumes: `Hand`, `CARRY`, `flightPosition`, `VehicleState.flight`, `VehiclePose.y`.
- Produces:
  - `armPose(hand: Hand, kind: VehicleKind | null, time: number): ArmPose` (czysta funkcja, bez Three.js w logice), `interface ArmPose { right: number; both: number; raise: number; swing: number }` — wartości 0…1: `right` wyciągnięcie prawej (chwyt auta i trzymanie), `both` obu (ciężarówka), `raise` nad głowę (trzymanie ciężarówki), `swing` zamach przez 0,3 s po `thrownAt`. `lift(hand, kind, time): number` — 0…1 postęp podnoszenia w `reaching`, 1 w `holding`.
  - `arms.update(robot, speed01, pose: ArmPose)` — ruch chodu słabszy przy trzymaniu.
  - `vehicles.update(prev, states, alpha, time, held: { index: number; matrix: THREE.Matrix4; lift: number } | null)` — `held`: pozycja = interpolacja macierzy między pozą na ziemi (z chwili chwytu, zapamiętaną w renderze) a `matrix` wg `lift`; `thrown`: pozycja z `flightPosition(flight, time)`, koziołkowanie wokół lokalnej osi x z czasu lotu i `debrisSeed(i, 0)`; `wrecked` z `y > 0`: części startują z `rest.y + y` (grupa na y 0).
  - `lerpPose` interpoluje też `y`.
  - W FPP `matrix` = macierz świata kamery × przesunięcie: auto w prawym dolnym rogu kadru (~3 m w prawo, ~3 m w dół, ~7 m przed oczami, obrócone bokiem), ciężarówka nad kamerą (spód widoczny przy górnej krawędzi). W widoku z góry `matrix` z `heldPose` robota.
  - `#touch-grab` (✊) obok `#touch-jump`, rola `'grab'`; `#hint` dopisuje `E – chwyć / rzuć`.

- [ ] **Step 1: Testy `carry.test.ts` (render):** `armPose` — `idle` → same zera; `reaching` z autem w połowie → `right ≈ 0,5`; `holding` ciężarówki → `both = 1`, `raise = 1`; 0,1 s po rzucie `swing > 0`, 0,5 s po → 0. `lift` — 0 na start chwytu, 1 w `holding`.
- [ ] **Step 2:** `npm test` — FAIL.
- [ ] **Step 3:** Implementacja render + przycisk + podpowiedź + wpięcie w `main.ts` (przekazanie `world.hand` i macierzy z `rig.fpp` po `updateFpp`).
- [ ] **Step 4:** `npm test && npm run build` — PASS.
- [ ] **Step 5: Sprawdzenie wizualne** (`npm run dev`, chrome-devtools): `__game.teleport` przed auto, `keys.press('KeyE')`/`release` → zrzuty: wyciągnięta ręka, auto w ręce, lot, rozpad po trafieniu w inne auto; ciężarówka nad głową; widok `V`; emulacja iPada z przyciskiem ✊.
- [ ] **Step 6:** `npm run format:check`; commit `feat: render grabbing, holding and throwing`.
