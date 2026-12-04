# Faza 1, krok 1: plansza do chodzenia robotem — plan implementacji

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Przeglądarkowa scena 3D planszy z rysunku dziecka, po której gracz chodzi 12-metrowym robotem w FPP, z krążącym helikopterem i widokiem z góry pod `V`.

**Architecture:** Plansza to dane (`src/boards/`). Symulacja (`src/sim/`) to czysty TypeScript bez Three.js i DOM, krok stały 60 Hz, sterowana komendami. Renderer (`src/render/`) buduje scenę Three.js z danych planszy i interpoluje stan symulacji.

**Tech Stack:** Node 24, TypeScript ^7.0, Vite ^8.4, three ^0.187 (+ @types/three), Vitest ^5.1 (środowisko `node`).

**Spec:** `docs/superpowers/specs/2026-12-04-faza1-wizualizacja-design.md` (czytaj razem z `CLAUDE.md` i `docs/plansza.jpg`).

## Global Constraints

- 1 jednostka = 1 m. Robot: wysokość 12 m, oczy 11 m, promień kolizji 3 m.
- Budynki 5–10 m wysokości, małe 3–5 m; **żaden budynek > 10 m**.
- Plansza 428 × 260 m, środek w (0,0). Oś `x` = w prawo na rysunku, oś `z` = w dół na rysunku. Góra rysunku = `-z`.
- Przeliczenie z rysunku: `x = (px − 565) · 0.4`, `z = (py − 365) · 0.4` (piksele `docs/plansza.jpg`, 1153 px szerokości).
- `yaw = 0` patrzy w `-z`; wektor „do przodu” = `(-sin yaw, -cos yaw)`, „w prawo” = `(cos yaw, -sin yaw)` (zgodne z kamerą Three.js `rotation.order = 'YXZ'`).
- Chód 8 m/s, szybki chód (Shift) 14 m/s, przyspieszanie 20 m/s², hamowanie 25 m/s². Pitch w zakresie ±80° (±1.396 rad).
- Symulacja: krok 1/60 s; `src/sim/` nie importuje `three` ani nie używa `window`/`document`.
- Grafika: tylko bryły Three.js i kolory, bez plików tekstur/modeli.
- Kod, nazwy, komentarze, commity — po angielsku. Dokumenty w `docs/` — po polsku.

## Review Focus

1. Przełączenie karty / zawieszenie przeglądarki → ogromne `dt` → robot przelatuje przez ściany. Oczekiwane: `dt` przycięte do 0.25 s. Test: Task 1 (`caps huge frame time`).
2. Wyjście z pointer lock (Esc) lub utrata fokusu z wciśniętym `W` → robot idzie dalej sam. Oczekiwane: wszystkie klawisze zwolnione. Test: Task 7 (`releases all keys on clear`).
3. Robot wciśnięty w kąt między dwoma budynkami → drganie albo przejście przez ścianę. Oczekiwane: robot zostaje poza oboma. Test: Task 5 (`stays out of both buildings in a corner`).
4. Dane planszy z błędem (start robota w budynku, budynek za wysoki, budynek poza planszą). Oczekiwane: test danych łapie błąd. Test: Task 2.
5. Zmiana rozmiaru okna → rozciągnięty obraz. Oczekiwane: kamera i renderer dopasowują się. Sprawdzenie ręczne: Task 3, krok weryfikacji.

---

## Mapa plików

```
package.json, tsconfig.json, vite.config.ts, index.html
src/main.ts                     pętla gry: input → sim (stały krok) → render
src/sim/loop.ts                 akumulator stałego kroku
src/sim/math.ts                 Vec2, forward/right z yaw, clamp
src/sim/collision.ts            okrąg vs prostokąt (obrócony), granice planszy
src/sim/robot.ts                Command, RobotState, stepRobot
src/sim/world.ts                World z danych planszy, stepWorld
src/sim/helicopter.ts           helicopterPose(route, t)
src/boards/types.ts             typy danych planszy
src/boards/board1.ts            plansza z rysunku
src/input/keys.ts               KeyState + commandFromKeys (bez DOM, testowalne)
src/input/controls.ts           podpięcie DOM: klawiatura, mysz, pointer lock
src/render/scene.ts             renderer, światła, niebo, mgła, resize
src/render/board.ts             grunt, woda, wał, drogi, rondo, parkingi, budynki
src/render/details.ts           oznakowanie, panel, lądowisko, parasole, auta, mała architektura
src/render/cameras.ts           kamera FPP (z kołysaniem) + kamera z góry, przełącznik V
src/render/arms.ts              ramiona robota w kadrze
src/render/helicopter.ts        model helikoptera
src/**/*.test.ts                testy Vitest obok kodu
```

---

### Task 1: Szkielet projektu i pętla stałego kroku

**Files:**
- Create: `package.json`, `tsconfig.json`, `vite.config.ts`, `index.html`, `src/main.ts`, `src/sim/loop.ts`, `src/sim/math.ts`
- Test: `src/sim/loop.test.ts`, `src/sim/math.test.ts`
- Modify: `CLAUDE.md` (sekcja „Komendy”: usuń dopisek „Planowane”), `.gitignore` (`node_modules`, `dist`)

**Interfaces:**
- Produces:
  - `type Vec2 = { x: number; z: number }`
  - `forwardFromYaw(yaw: number): Vec2`, `rightFromYaw(yaw: number): Vec2`, `clamp(v: number, min: number, max: number): number`
  - `const SIM_DT = 1 / 60`, `const MAX_FRAME_DT = 0.25`
  - `class FixedStepLoop { advance(frameDt: number, step: (dt: number) => void): number }` — zwraca `alpha ∈ [0,1)` do interpolacji.

- [ ] **Step 1:** `package.json` ze skryptami `dev: vite`, `build: tsc --noEmit && vite build`, `test: vitest run`; zależności `three`, dev: `@types/three`, `typescript`, `vite`, `vitest`. `tsconfig.json`: `strict: true`, `target/module: ES2022`, `moduleResolution: bundler`. `vite.config.ts` z `test: { environment: 'node' }`. `index.html` z pełnoekranowym `<canvas id="game">` i napisem-nakładką „Kliknij, aby sterować robotem” (`#hint`). `npm install`.
- [ ] **Step 2: Testy (failing)**

```ts
// math.test.ts
it('yaw 0 faces -z', () => expect(forwardFromYaw(0)).toEqual({ x: -0, z: -1 }));  // użyj toBeCloseTo na polach
it('yaw 0 right is +x', () => { const r = rightFromYaw(0); expect(r.x).toBeCloseTo(1); expect(r.z).toBeCloseTo(0); });
it('yaw +90deg faces -x', () => { const f = forwardFromYaw(Math.PI / 2); expect(f.x).toBeCloseTo(-1); expect(f.z).toBeCloseTo(0); });
// loop.test.ts
it('runs whole steps and returns remainder', () => {
  const loop = new FixedStepLoop(); let n = 0;
  const alpha = loop.advance(0.05, () => n++);       // 0.05 s = 3 kroki + 0.0
  expect(n).toBe(3); expect(alpha).toBeCloseTo(0, 5);
});
it('accumulates across frames', () => { /* advance(0.01) → 0 kroków, potem advance(0.01) → 1 krok */ });
it('caps huge frame time', () => {
  const loop = new FixedStepLoop(); let n = 0;
  loop.advance(5, () => n++);
  expect(n).toBe(Math.round(MAX_FRAME_DT / SIM_DT));   // 15
});
```

- [ ] **Step 3:** `npm test` → FAIL (brak modułów).
- [ ] **Step 4:** Implementacja `math.ts`, `loop.ts`. `main.ts` na razie tworzy `WebGLRenderer` na `#game` i rysuje pustą scenę w kolorze nieba `#8fd3ff`.
- [ ] **Step 5:** `npm test` → PASS; `npm run build` → bez błędów.
- [ ] **Step 6:** Commit `chore: scaffold Vite + Three.js project with fixed-step loop`.

---

### Task 2: Dane planszy

**Files:**
- Create: `src/boards/types.ts`, `src/boards/board1.ts`
- Test: `src/boards/board1.test.ts`

**Interfaces:**
- Consumes: `Vec2` (Task 1).
- Produces (`types.ts`):

```ts
export interface Rect { center: Vec2; width: number; depth: number; rotation?: number } // rotation: rad wokół osi Y
export type RoofKind = 'plain' | 'solar' | 'helipad';
export interface Building extends Rect { height: number; color: string; roof: RoofKind; small?: boolean }
export type PathKind = 'road' | 'sidewalk' | 'path';
export interface PathStrip { kind: PathKind; points: Vec2[]; width: number }      // łamana
export interface Area { kind: 'beach' | 'water' | 'plaza'; polygon: Vec2[] }
export interface Roundabout { center: Vec2; outerRadius: number; islandRadius: number }
export interface YieldMarking { position: Vec2; rotation: number; width: number }  // trójkąty wzdłuż width
export interface ParkingLot extends Rect { stalls: number }
export type DecorationKind = 'umbrella' | 'car' | 'lamp' | 'bench' | 'bin' | 'box';
export interface Decoration { kind: DecorationKind; position: Vec2; rotation: number; color?: string }
export interface HelicopterRoute { center: Vec2; radiusX: number; radiusZ: number; altitude: number; period: number; phase: number }
export interface Bounds { minX: number; maxX: number; minZ: number; maxZ: number }
export interface BoardData {
  id: string; bounds: Bounds; areas: Area[]; paths: PathStrip[]; roundabout: Roundabout;
  yieldMarkings: YieldMarking[]; parkingLots: ParkingLot[]; buildings: Building[];
  decorations: Decoration[]; robotStart: { position: Vec2; yaw: number }; helicopterRoute: HelicopterRoute;
}
```

- Produces (`board1.ts`): `export const board1: BoardData`.

**Wartości `board1`** (przeliczone z rysunku; implementer może korygować o kilka metrów, by uniknąć nakładania się, ale nie zmienia układu):

| Element | Wartość |
|---|---|
| `bounds` | x −214…214, z −130…130 |
| woda | polygon x −260…−214, z −160…160 |
| plaża | polygon x −214…−188, z −130…130 |
| rondo | center (−2, −44), outer 38, island 24 |
| droga w górę | (−2, −82) → (−2, −130), 14 m |
| droga w dół | (−4, −6) → (−11, 130), 14 m |
| droga w prawo | (34, −50) → (214, −52), 14 m |
| droga w lewo | (−39, −40) → (−94, −38) → (−118, −50) → (−132, −60) → (−146, −64), 14 m |
| parking 1 | center (−160, −70), 28 × 44, 10 miejsc |
| chodnik na plażę | (−156, −92) → (−158, −108) → (−178, −106) → (−194, −86), 5 m |
| parking 2 | center (82, −8), 64 × 36, 16 miejsc |
| droga od parkingu 2 w prawo | (114, 14) → (214, 14), 14 m |
| kręta ścieżka | (66, 10) → (60, 46) → (56, 66), 6 m (kończy się przy grupce małych budynków) |
| znaki ustąp pierwszeństwa | (−2, −82) rot 0; (−2, −6) rot 0; (36, −50) rot π/2; (−40, −42) rot π/2; width 14 |
| plac wokół budynku p.-d. | plaza, x 128…212, z 22…130 |
| start robota | (19, 6), yaw 0 (patrzy na rondo) |
| helikopter | center (0, −10), radiusX 170, radiusZ 100, altitude 40, period 30 s, phase dobrana tak, by w t=0 był blisko (−48, −106) |

Budynki (center x,z; width × depth; height; roof):

| # | center | w × d | h | roof |
|---|---|---|---|---|
| B1 | (−93, −101) | 34 × 34 | 8 | solar |
| B2 | (48, −106) | 27 × 32 | 9 | plain |
| B3 | (103, −106) | 38 × 36 | 7 | plain |
| B4 | (154, −104) | 28 × 33 | 10 | plain |
| B5 | (150, −26) | 28 × 35 | 8 | plain |
| B6 | (−133, 7) | 46 × 38 | 6 | plain |
| B7 | (−69, 13) | 38 × 38 | 9 | plain |
| B8 | (−146, 75) | 40 × 66 | 7 | helipad |
| B9 | (−74, 89) | 40 × 38 | 8 | plain |
| B10 | (166, 69) | 32 × 42 | 10 | plain |
| S1–S4 (small) | (42, 80), (43, 94), (49, 111), (64, 90) | 20 × 12 | 3–5 | plain |

Dekoracje: min. 6 parasoli na plaży (z ∈ −110…110), 2 auta stojące na drodze w prawo (≈(68, −52), (118, −52)), 1 auto na rondzie, auta na części miejsc obu parkingów, na placu p.-d.: lampy, ławki, kosze, skrzynki (`box`).

- [ ] **Step 1: Testy (failing)** — `board1.test.ts`:

```ts
it('no building is taller than 10 m', () => board1.buildings.forEach(b => expect(b.height).toBeLessThanOrEqual(10)));
it('small buildings are 3–5 m', () => board1.buildings.filter(b => b.small).forEach(b => { expect(b.height).toBeGreaterThanOrEqual(3); expect(b.height).toBeLessThanOrEqual(5); }));
it('has exactly one solar roof and one helipad', () => { /* count roof === 'solar' → 1, 'helipad' → 1 */ });
it('all buildings lie inside bounds', () => { /* każdy narożnik prostokąta w bounds */ });
it('robot starts inside bounds and outside every building (with 3 m radius)', () => { /* użyj prostego testu AABB powiększonego o 3 */ });
it('has 4 yield markings, each within 2 m of the roundabout outer edge', () => { /* |dist(pos, center) − outerRadius| ≤ 2 */ });
it('buildings do not overlap each other', () => { /* AABB parami */ });
```

- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Napisz `types.ts` i `board1.ts` według tabel.
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** Commit `feat: add board data types and board1 from the drawing`.

---

### Task 3: Scena i plansza z góry

**Files:**
- Create: `src/render/scene.ts`, `src/render/board.ts`, `src/render/cameras.ts` (na razie tylko kamera z góry + przełącznik)
- Modify: `src/main.ts`

**Interfaces:**
- Consumes: `BoardData`, `board1` (Task 2).
- Produces:
  - `createScene(canvas: HTMLCanvasElement): { renderer: THREE.WebGLRenderer; scene: THREE.Scene }` — słońce kierunkowe z cieniami (PCFSoft), światło półsferyczne, mgła `Fog` ~250–600 m, niebo gradientowe (duża sfera z shaderem albo `scene.background` + mgła w tym samym kolorze). Obsługa `resize`.
  - `buildBoard(board: BoardData): THREE.Group` — grunt (trawa, jasna zieleń), woda (niebieska), wał trawiasty wzdłuż górnej, prawej i dolnej krawędzi (niskie, zaokrąglone bryły ~4–6 m tuż za `bounds`), piasek plaży, ścieżki (`road` ciemnoszary asfalt z przerywaną białą linią, `sidewalk` jasnoszary, `path` beżowy), rondo (pierścień asfaltu + trawiasta wysepka lekko podniesiona), parkingi (asfalt + białe linie miejsc), plac (jasnoszary), budynki (`BoxGeometry`, pastelowe kolory z danych, rzucają cienie, gzyms dachu ciemniejszy, okna jako cienkie ciemniejsze prostokąty na ścianach).
  - `class CameraRig { readonly active: THREE.Camera; toggleTopView(): void; resize(aspect: number): void }` — kamera z góry: `OrthographicCamera` obejmująca całe `bounds` + 20 m marginesu, `up = (0,0,-1)`, patrzy w dół. W tym tasku jest jedyną kamerą; FPP dochodzi w Task 7.
- Warstwy płaskie (grunt, drogi, piasek) rozdzielić małymi przesunięciami `y` (0, 0.02, 0.04…) — bez z-fightingu.

- [ ] **Step 1:** Implementacja powyższego; `main.ts` renderuje `buildBoard(board1)` z kamery z góry.
- [ ] **Step 2: Weryfikacja wizualna.** `npm run dev`, otwórz `http://localhost:5173` przez chrome-devtools, zrób zrzut ekranu. Oczekiwane: układ zgodny z `docs/plansza.jpg` — rondo na środku-górze, 4 drogi, parking z lewej u góry, plaża z wodą po lewej, drugi parking pod drogą w prawo, ścieżka do małych budynków, plac w prawym dole. Brak migotania warstw. Zmień rozmiar okna (`resize_page`) → obraz nie rozciąga się.
- [ ] **Step 3:** `npm test` i `npm run build` → PASS.
- [ ] **Step 4:** Commit `feat: render board1 from data with top-down view`.

---

### Task 4: Detale planszy — **punkt kontrolny dla dziecka**

**Files:**
- Create: `src/render/details.ts`
- Modify: `src/render/board.ts` (wywołanie `buildDetails`)

**Interfaces:**
- Consumes: `BoardData` (Task 2), grupa z `buildBoard` (Task 3).
- Produces: `buildDetails(board: BoardData): THREE.Group` — z prostych brył:
  - `YieldMarking`: rząd białych trójkątów (ok. 1.5 m) na asfalcie, w poprzek wlotu.
  - dach `solar`: granatowa płyta z jaśniejszą kratką, lekko pochylona; dach `helipad`: ciemne koło z białym okręgiem i literą „H” (z dwóch pionowych i jednego poziomego prostopadłościanu).
  - `umbrella`: słupek + stożek w paski/kolor; `car`: prostopadłościan nadwozia + mniejsza kabina, nasycone kolory, ~4.5 × 2 m (robotowi do kostki); `lamp`, `bench`, `bin`, `box`: małe bryły.
- [ ] **Step 1:** Implementacja.
- [ ] **Step 2: Weryfikacja wizualna** — zrzut z góry (cała plansza) i zbliżenia na rondo, plażę, dach z H. Oczekiwane: wszystkie elementy z sekcji „Plansza” w spec widoczne i rozpoznawalne.
- [ ] **Step 3:** Commit `feat: add road markings, roofs and decorations`.
- [ ] **Step 4: STOP — pokaż zrzuty właścicielowi** (do pokazania dziecku). Zbierz poprawki układu i wprowadź je w `board1.ts`, zanim przejdziesz do Task 5.

---

### Task 5: Kolizje

**Files:**
- Create: `src/sim/collision.ts`
- Test: `src/sim/collision.test.ts`

**Interfaces:**
- Consumes: `Vec2`, `clamp` (Task 1); `Rect`, `Bounds` (Task 2).
- Produces:
  - `pushOutOfRect(pos: Vec2, radius: number, rect: Rect): Vec2 | null` — wektor wypchnięcia (najkrótszy), gdy okrąg nachodzi na prostokąt (z uwzględnieniem `rotation`); `null`, gdy nie nachodzi. Okrąg ze środkiem wewnątrz prostokąta wypychany przez najbliższą krawędź.
  - `resolveCollisions(pos: Vec2, radius: number, rects: Rect[], bounds: Bounds): { pos: Vec2; normals: Vec2[] }` — do 4 iteracji wypychania po wszystkich prostokątach, potem przycięcie do `bounds` pomniejszonych o `radius`. `normals` = znormalizowane kierunki wypchnięć (potrzebne do ślizgania w Task 6).

- [ ] **Step 1: Testy (failing)**

```ts
const box: Rect = { center: { x: 0, z: 0 }, width: 10, depth: 10 };
it('no push when far away', () => expect(pushOutOfRect({ x: 20, z: 0 }, 3, box)).toBeNull());
it('pushes out of a face', () => { const p = pushOutOfRect({ x: 6, z: 0 }, 3, box)!; expect(p.x).toBeCloseTo(2); expect(p.z).toBeCloseTo(0); });
it('handles rotated rect', () => { /* rect obrócony o 45°, punkt przy narożniku na osi x: (7.5, 0), r=3 → wypchnięcie z dodatnim x, po przesunięciu dist do narożnika (7.07,0) ≥ 3 */ });
it('pushes out when centre is inside', () => { /* (4, 0) → wypchnięty do x ≥ 8 */ });
it('stays out of both buildings in a corner', () => {
  const a: Rect = { center: { x: -5, z: 0 }, width: 10, depth: 10 };
  const b: Rect = { center: { x: 0, z: -5 }, width: 10, depth: 10 }; // stykają się, tworząc kąt wewnętrzny
  const { pos } = resolveCollisions({ x: 1, z: 1 }, 3, [a, b], { minX: -100, maxX: 100, minZ: -100, maxZ: 100 });
  expect(pushOutOfRect(pos, 3 - 1e-6, a)).toBeNull(); expect(pushOutOfRect(pos, 3 - 1e-6, b)).toBeNull();
});
it('clamps to bounds minus radius', () => { /* pos (99, 0), bounds ±100, r=3 → x = 97 */ });
```

- [ ] **Step 2:** `npm test` → FAIL. **Step 3:** Implementacja. **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** Commit `feat: add circle vs rect collision resolution`.

---

### Task 6: Ruch robota i świat

**Files:**
- Create: `src/sim/robot.ts`, `src/sim/world.ts`
- Test: `src/sim/robot.test.ts`, `src/sim/world.test.ts`

**Interfaces:**
- Consumes: Task 1 (`forwardFromYaw`, `rightFromYaw`, `SIM_DT`), Task 2 (`BoardData`), Task 5 (`resolveCollisions`).
- Produces:
  - `interface Command { forward: number; strafe: number; run: boolean; yawDelta: number; pitchDelta: number }` — `forward`/`strafe` ∈ [−1, 1].
  - `interface RobotState { position: Vec2; velocity: Vec2; yaw: number; pitch: number; stridePhase: number }`
  - `const ROBOT = { radius: 3, eyeHeight: 11, walkSpeed: 8, runSpeed: 14, accel: 20, decel: 25, maxPitch: 1.396, strideLength: 8 }`
  - `stepRobot(state: RobotState, cmd: Command, dt: number, colliders: Rect[], bounds: Bounds): RobotState` — nowy stan (bez mutacji). Kolejność: obrót (yaw += yawDelta, pitch przycięty), docelowa prędkość = znormalizowany kierunek (forward, strafe) × prędkość, zbliżanie bieżącej prędkości do docelowej z `accel` (lub `decel`, gdy brak wejścia), przesunięcie, `resolveCollisions`, usunięcie z prędkości składowej skierowanej w każdą `normal` (ślizganie), `stridePhase += |przesunięcie| / strideLength` (mod 1).
  - `interface World { board: BoardData; colliders: Rect[]; robot: RobotState; time: number }`
  - `createWorld(board: BoardData): World` — colliders = wszystkie budynki; robot w `robotStart`.
  - `stepWorld(world: World, cmd: Command, dt: number): World` — `time += dt`, `robot = stepRobot(...)`.

- [ ] **Step 1: Testy (failing)** — `robot.test.ts` (pusta lista colliderów, bounds ±1000, start (0,0), yaw 0):

```ts
it('reaches walk speed 8 m/s forward (-z)', () => { /* 2 s kroków forward=1 → |v| ≈ 8 (±0.01), z < -13 */ });
it('runs at 14 m/s with run=true', () => { /* 2 s → |v| ≈ 14 */ });
it('diagonal input is not faster', () => { /* forward=1, strafe=1, 2 s → |v| ≈ 8 */ });
it('stops within 0.5 s after release', () => { /* rozpędzony do 8, potem 0.5 s bez wejścia → |v| < 0.01 */ });
it('clamps pitch to ±80°', () => { /* pitchDelta 10 → pitch === 1.396 */ });
it('slides along a wall', () => {
  // ściana: rect center (0,-10), 100 × 2; robot idzie ukośnie (forward=1, strafe=1) przez 3 s
  // oczekiwane: z ≥ -10 + 1 + 3 - 1e-6 (nie wszedł), x > 5 (sunie wzdłuż ściany)
});
it('stride phase advances only when moving', () => { /* stoi → phase bez zmian; idzie → rośnie */ });
```

`world.test.ts`:

```ts
it('creates robot at board start', () => { /* createWorld(board1).robot.position == board1.robotStart.position */ });
it('cannot walk into any board1 building', () => {
  // dla każdego budynku: postaw robota 10 m od środka ściany, idź na budynek 5 s; robot nie nachodzi na budynek
});
it('cannot leave the board', () => { /* idź 60 s w -x → x ≥ bounds.minX + 3 */ });
```

- [ ] **Step 2:** `npm test` → FAIL. **Step 3:** Implementacja. **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** Commit `feat: add robot movement and world simulation`.

---

### Task 7: Sterowanie, kamera FPP i pętla gry

**Files:**
- Create: `src/input/keys.ts`, `src/input/controls.ts`
- Modify: `src/render/cameras.ts` (dodanie FPP), `src/main.ts`
- Test: `src/input/keys.test.ts`

**Interfaces:**
- Consumes: Task 1 (`FixedStepLoop`), Task 6 (`Command`, `World`, `createWorld`, `stepWorld`, `ROBOT`), Task 3 (`CameraRig`).
- Produces:
  - `class KeyState { press(code: string): void; release(code: string): void; clear(): void; isDown(code: string): boolean }`
  - `commandFromKeys(keys: KeyState, mouseDx: number, mouseDy: number, sensitivity = 0.0025): Command` — `KeyW`/`KeyS` → forward ±1, `KeyD`/`KeyA` → strafe ±1, `ShiftLeft`/`ShiftRight` → run; `yawDelta = -mouseDx · sensitivity`, `pitchDelta = -mouseDy · sensitivity`.
  - `class Controls { constructor(canvas: HTMLCanvasElement); takeCommand(): Command; onToggleView: () => void }` — klik w canvas → `requestPointerLock`; `mousemove` sumuje ruch tylko przy aktywnym lock; `takeCommand()` zwraca komendę i zeruje sumę myszy; `KeyV` → `onToggleView()`; `keys.clear()` przy `blur` i przy utracie pointer lock; `#hint` widoczny, gdy brak lock.
  - `CameraRig.updateFpp(prev: RobotState, curr: RobotState, alpha: number): void` — kamera FPP (`PerspectiveCamera`, FOV 75°, near 0.5, far 1200, `rotation.order = 'YXZ'`) w interpolowanej pozycji na wysokości `eyeHeight`, yaw/pitch z robota. Kołysanie: `y += A_v · |sin(2π·phase)|`-podobne (dwa uderzenia na cykl), boczne `x_local += A_h · sin(2π·phase)`; `A_v` = 0.35 m (chód) → 0.6 m (szybki chód), `A_h` = 0.15 → 0.25, skalowane `|v| / runSpeed`; przy staniu kołysanie wygasa płynnie.
  - Pętla w `main.ts`: `requestAnimationFrame` → `loop.advance(dt, step)`; w `step`: `prev = world.robot; world = stepWorld(world, controls.takeCommand(), SIM_DT)` (komenda pobierana raz na klatkę, mysz tylko w pierwszym kroku klatki); potem `cameraRig.updateFpp(prev, world.robot, alpha)` i render aktywnej kamery. Domyślnie aktywna FPP; `V` przełącza na widok z góry i z powrotem.

- [ ] **Step 1: Testy (failing)** — `keys.test.ts`:

```ts
it('W gives forward 1', ...); it('S+W cancel to 0', ...); it('Shift sets run', ...);
it('mouse right turns right (negative yawDelta)', () => expect(commandFromKeys(new KeyState(), 100, 0).yawDelta).toBeCloseTo(-0.25));
it('releases all keys on clear', () => { const k = new KeyState(); k.press('KeyW'); k.clear(); expect(commandFromKeys(k, 0, 0).forward).toBe(0); });
```

- [ ] **Step 2:** `npm test` → FAIL. **Step 3:** Implementacja. **Step 4:** `npm test` → PASS.
- [ ] **Step 5: Weryfikacja w przeglądarce** (chrome-devtools): zrzut FPP ze startu — widać rondo, budynki niższe od linii oczu. Symuluj `W` przez `press_key`/`evaluate_script` i potwierdź zmianę pozycji (np. eksportuj `window.__world` tylko w trybie dev). `V` przełącza widok. Esc → podpowiedź wraca, robot staje.
- [ ] **Step 6:** Commit `feat: add FPP controls with head bob and game loop`.

---

### Task 8: Ramiona robota w kadrze

**Files:**
- Create: `src/render/arms.ts`
- Modify: `src/main.ts`

**Interfaces:**
- Consumes: `RobotState`, `ROBOT` (Task 6), kamera FPP (Task 7).
- Produces: `createArms(): { group: THREE.Group; update(robot: RobotState, speed01: number): void }` — dwa kanciaste ramiona (przedramię + dłoń z prostopadłościanów, metaliczny niebiesko-szary z żółtym akcentem) przyczepione do kamery FPP, widoczne w dolnych rogach kadru; wahają się w przeciwfazie zgodnie z `stridePhase`, amplituda rośnie z `speed01`. Ukryte w widoku z góry. Nie rzucają cieni na scenę.
- [ ] **Step 1:** Implementacja. **Step 2:** Zrzut FPP w spoczynku i w ruchu — ramiona w dolnych rogach, nie zasłaniają środka. **Step 3:** Commit `feat: show robot arms in first-person view`.

---

### Task 9: Helikopter

**Files:**
- Create: `src/sim/helicopter.ts`, `src/render/helicopter.ts`
- Test: `src/sim/helicopter.test.ts`
- Modify: `src/main.ts`

**Interfaces:**
- Consumes: `HelicopterRoute` (Task 2), `World.time` (Task 6).
- Produces:
  - `helicopterPose(route: HelicopterRoute, t: number): { position: { x: number; y: number; z: number }; yaw: number }` — elipsa `center + (radiusX·cos θ, radiusZ·sin θ)`, `θ = phase + 2π·t/period`, `y = altitude`, `yaw` zgodnie z kierunkiem lotu (styczna).
  - `createHelicopter(): { group: THREE.Group; update(pose, t: number): void }` — kadłub (zaokrąglony/kapsuła), belka ogonowa, płozy, wirnik główny i ogonowy kręcące się; jaskrawy kolor (np. czerwony z białym).

- [ ] **Step 1: Testy (failing)**

```ts
it('flies at constant altitude', () => { /* y === 40 dla t = 0, 7, 13 */ });
it('is periodic', () => { /* pose(t) ≈ pose(t + period) */ });
it('stays above the board', () => { /* dla t co 0.5 s: x ∈ [-214,214], z ∈ [-130,130] (z board1.helicopterRoute) */ });
it('faces its direction of travel', () => { /* kierunek z różnicy pozycji (t, t+0.01) zgodny z forwardFromYaw(yaw) w granicach 0.05 */ });
```

- [ ] **Step 2:** FAIL. **Step 3:** Implementacja; render używa `world.time` interpolowanego. **Step 4:** PASS.
- [ ] **Step 5:** Zrzut z góry i z FPP — helikopter widoczny, wirnik się kręci (dwa zrzuty w odstępie). Commit `feat: add circling helicopter`.

---

### Task 10: Szlif i odbiór

**Files:**
- Modify: pliki `src/render/*` wg potrzeb, `CLAUDE.md`

- [ ] **Step 1:** Przejdź całą planszę w FPP (skryptem przez `evaluate_script` lub ręcznie) i zrób zrzuty: start, rondo, plaża z wodą, parking 1, ścieżka do małych budynków, plac p.-d. Popraw kolory/światło tak, by styl był „zabawkowy”: nasycone kolory, miękkie cienie, brak czarnych plam. Sprawdź FPS w `performance_start_trace` — cel ≥ 60 FPS na desktopie.
- [ ] **Step 2:** `npm test` i `npm run build` → PASS.
- [ ] **Step 3:** Zaktualizuj `CLAUDE.md`: faktyczne komendy, faktyczny układ katalogów.
- [ ] **Step 4:** Commit `chore: visual polish and docs update`.
- [ ] **Step 5:** Pokaż właścicielowi zrzuty i jak uruchomić (`npm install && npm run dev`).
