# Niszczenie pojazdów — plan wdrożenia

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Cel:** Robot niszczy auta i ciężarówki, przechodząc po nich; pojazd rozpada się na części, wrak blednie,
znika i odradza się w miejscu startu, gdy robota nie ma w pobliżu.

**Architektura:** Pojazdy to dane planszy (`BoardData.vehicles`). Stan „cały / wrak + czas zmiany” żyje
w `src/sim/vehicles.ts` (bez Three.js). Render (`src/render/vehicles.ts`) liczy lot części jako czystą
funkcję czasu od zniszczenia i ziarna z numeru pojazdu i części.

**Stack:** TypeScript, Three.js, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-07-niszczenie-pojazdow-design.md`

## Global Constraints

- `src/sim/` nie importuje Three.js ani DOM; stały krok 60 Hz (`SIM_DT`).
- Kod, nazwy, komentarze, commity po angielsku.
- Czasy: wrak leży 5 s, blednie 5–7 s, respawn najwcześniej po 10 s i tylko gdy robot dalej niż 30 m od miejsca startu.
- Nadepnięcie: koło robota (promień `ROBOT.radius` = 3 m) zachodzi na obrys pojazdu i stopy niżej niż dach pojazdu.
- `TRUCK` ok. 12 × 3,6 m, wys. ok. 5 m; auto wys. ok. 2,9 m. Żaden pojazd wyższy od robota.

## Review Focus

1. Robot stoi na dachu budynku obok auta (koło zachodzi na auto, stopy wysoko) — auto zostaje całe (test w Task 2).
2. Robot stoi na miejscu startu w chwili, gdy minęło 10 s — brak respawnu; respawn, gdy odejdzie (test w Task 2).
3. Robot stoi na wraku, gdy ten się odradza — nie może się to zdarzyć (30 m > promień), ale respawn nie może od razu znowu zniszczyć auta, jeśli robot podejdzie: zwykłe nadepnięcie, bez wyjątku (test w Task 2).
4. Wiele kroków symulacji na klatkę — render liczy rozpad z `changedAt`, więc nic nie ginie między klatkami.
5. Ciężarówki nie wjeżdżają w budynki ani nie nachodzą na inne pojazdy (test w Task 1).

---

### Task 1: Pojazdy jako dane planszy

**Files:**
- Modify: `src/boards/types.ts`, `src/boards/parking.ts`, `src/boards/board1.ts`, `src/boards/board1.test.ts`, `src/render/details.ts`

**Interfaces:**
- Produces:
  - `types.ts`: `export type VehicleKind = 'car' | 'truck'`; `export interface Vehicle { kind: VehicleKind; position: Vec2; rotation: number; color: string }`; `BoardData.vehicles: Vehicle[]`; `'car'` usunięte z `DecorationKind`.
  - `parking.ts`: `export const TRUCK = { length: 12, width: 3.6, height: 5 } as const`; `CAR` dostaje `height: 2.9`; `export const VEHICLE_SIZE: Record<VehicleKind, { length; width; height }>`; `export function vehicleRect(v: Vehicle): Rect` — `width` = szerokość, `depth` = długość (długość wzdłuż lokalnego z, jak model), `rotation` = `v.rotation`.

- [ ] **Step 1: Testy (failing)** w `board1.test.ts`:
  - `has at least 3 trucks`; `every vehicle lies inside bounds`; `no vehicle overlaps a building` (`aabb(vehicleRect(v))` vs `aabb(b)`); `vehicles do not overlap each other`;
    `every truck stands on a road` (środek ciężarówki w odległości ≤ `road.width/2` od łamanej drogi);
  - test proporcji przechodzi z `decorations.filter(kind==='car')` na `vehicles.filter(kind==='car')`.
- [ ] **Step 2:** `npm test -- board1` → FAIL.
- [ ] **Step 3:** Implementacja. Auta z `decorations` do `vehicles`. Ciężarówki (prawy pas, `rotation` = kierunek jazdy, `yaw = atan2(−dx, −dz)`):
  wschodnia droga jadąca na wschód `(165, −48.6)`, `−π/2`; droga południowa jadąca na południe `(−9.9, 60)`, `atan2(7, −136)`;
  droga do parkingu 2 jadąca na zachód `(185, −5.5)`, `π/2`; zachodnia droga jadąca na zachód `(−66, −41.5)`, `π/2`. Kolory nasycone.
  `details.ts` tymczasowo rysuje `board.vehicles` dotychczasowym `carModel` (ciężarówka = to samo, przeskalowane), by gra działała między taskami.
- [ ] **Step 4:** `npm test` i `npm run build` → PASS.
- [ ] **Step 5:** Commit `feat: vehicles as board data, with trucks on the roads`.

### Task 2: Stan pojazdów, nadepnięcie i respawn w symulacji

**Files:**
- Create: `src/sim/vehicles.ts`, `src/sim/vehicles.test.ts`
- Modify: `src/sim/world.ts`, `src/main.ts` (`teleport` bez zmian w zachowaniu)

**Interfaces:**
- Consumes: `vehicleRect`, `VEHICLE_SIZE` (Task 1); `pushOutOfRect` z `collision.ts` (zachodzenie koła na prostokąt).
- Produces:
  - `export type VehicleStatus = 'intact' | 'wrecked'`; `export interface VehicleState { status: VehicleStatus; changedAt: number }`.
  - `export const VEHICLE_TIMES = { rest: 5, fade: 2, respawn: 10 } as const`; `export const RESPAWN_CLEARANCE = 30`.
  - `export function createVehicles(board: BoardData): VehicleState[]` — wszystkie `intact`, `changedAt: -Infinity`.
  - `export function wreckVehicle(states: VehicleState[], index: number, time: number): VehicleState[]` — nic nie zmienia dla wraku (zwraca tę samą tablicę).
  - `export function stepVehicles(states: VehicleState[], board: BoardData, actors: { position: Vec2; y: number; radius: number }[], time: number): VehicleState[]` — najpierw respawn, potem nadepnięcia.
  - `export function vehicleVisibility(s: VehicleState, time: number): number` — 1 do 5 s, liniowo do 0 w 7 s, potem 0; dla `intact` 1.
  - `World.vehicles: VehicleState[]`; `stepWorld` woła `stepVehicles(..., [{ position, y, radius: ROBOT.radius }], time)` po kroku robota.

- [ ] **Step 1: Testy (failing)** w `vehicles.test.ts` (plansza testowa z jednym autem w `(0, 0)`, `rotation 0`):
  - `robot over the car wrecks it` → `status 'wrecked'`, `changedAt === time`;
  - `robot 10 m away leaves it intact`;
  - `robot with feet above the car roof leaves it intact` (`y = 3`, koło nad autem);
  - `falling onto the car wrecks it` (przez `stepWorld` na `board1`: robot nad autem `y = 15`, `grounded: false`, ~1 s kroków IDLE);
  - `wrecking a wreck changes nothing` (`changedAt` bez zmian);
  - `respawns 10 s after wrecking when the robot is far` (po 9,9 s nadal `wrecked`, po 10 s `intact`, `changedAt = 10`);
  - `waits while the robot is within 30 m` (robot 20 m od startu → nadal `wrecked` po 15 s; robot 31 m → `intact`);
  - `vehicleVisibility`: 1 przy 4,9 s, 0,5 przy 6 s, 0 przy 7 s.
  - `world.test.ts`: `createWorld` daje `vehicles.length === board1.vehicles.length`, wszystkie `intact`.
- [ ] **Step 2:** `npm test -- vehicles world` → FAIL.
- [ ] **Step 3:** Implementacja.
- [ ] **Step 4:** `npm test` i `npm run build` → PASS.
- [ ] **Step 5:** Commit `feat: robot stomps vehicles; wrecks respawn when nobody is near`.

### Task 3: Modele z części, rozpad, blednięcie, pojawienie się

**Files:**
- Create: `src/render/vehicles.ts`, `src/render/debris.ts`, `src/render/debris.test.ts`
- Modify: `src/render/details.ts` (usunąć `carModel` i rysowanie pojazdów), `src/main.ts`, `CLAUDE.md` (układ plików)

**Interfaces:**
- Consumes: `VehicleState`, `vehicleVisibility`, `VEHICLE_TIMES` (Task 2); `VEHICLE_SIZE`, `Vehicle` (Task 1).
- Produces:
  - `debris.ts` (bez Three.js): `export interface PartPose { x; y; z; rx; ry; rz }`;
    `export function debrisPose(rest: PartPose, seed: number, t: number): PartPose` — `t` = sekundy od zniszczenia;
    prędkość boczna 4–9 m/s w kierunku od środka (plus losowy kąt), w górę 6–12 m/s, g = 30, obrót 2–6 rad/s;
    po zetknięciu z ziemią (`y` ≤ połowa wysokości części, uproszczenie: ≤ 0.3) część leży — pozycja i obrót zamrożone.
    Ziarno: `hash(vehicleIndex, partIndex)` → deterministyczne liczby (np. mulberry32).
  - `vehicles.ts`: `export function createVehicleModels(board: BoardData): { group: THREE.Group; update(states: VehicleState[], time: number): void }`.
    Każdy pojazd: grupa części z własnymi materiałami (`transparent: true` włączane przy blednięciu).
    `intact`: części w pozycjach spoczynkowych; przez 0,3 s po `changedAt` skala rośnie 0 → 1 (z lekkim przeskokiem).
    `wrecked`: części według `debrisPose`, przezroczystość = `vehicleVisibility`, ukryte przy 0.
    Ciężarówka: kabina, szyba, skrzynia, zderzak, 6 kół.

- [ ] **Step 1: Testy (failing)** w `debris.test.ts`: przy `t = 0` poza = spoczynek; ta sama poza dla tego samego ziarna;
  różne ziarna → różne pozy; przy `t = 0.3` część jest wyżej niż w spoczynku; przy `t = 5` część leży (`y` ≤ 0,5) i `debrisPose(…, 5)` = `debrisPose(…, 6)`.
- [ ] **Step 2:** `npm test -- debris` → FAIL.
- [ ] **Step 3:** Implementacja `debris.ts`, `vehicles.ts`; `main.ts` woła `update(world.vehicles, t)` z interpolowanym `t`.
- [ ] **Step 4:** `npm test`, `npm run build` → PASS.
- [ ] **Step 5: Sprawdzenie wzrokowe** (`npm run dev`, chrome-devtools): teleport robota obok auta na parkingu 2, zrzut;
  wejście na auto (`keys.press('KeyW')`), zrzuty w trakcie rozpadu, wraku i po zniknięciu; odejście > 30 m i powrót — auto stoi;
  widok z góry `V` z ciężarówkami. Poprawić to, co wygląda źle.
- [ ] **Step 6:** Commit `feat: vehicles break apart, fade out and pop back in`.
