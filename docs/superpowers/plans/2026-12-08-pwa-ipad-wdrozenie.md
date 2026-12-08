# PWA, wdrożenie na Cloudflare i sterowanie na iPadzie — plan wykonania

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Gra „Power Robots” publicznie pod `power-robots.<konto>.workers.dev` jako PWA, wdrażana po pushu na `main`, sterowalna palcami na iPadzie.

**Architecture:** Dotyk to nowe źródło komend w `src/input/`: czysta logika (`touch.ts`, bez DOM, testowana) + warstwa DOM (`touchControls.ts`); `Controls.takeCommand()` łączy klawiaturę, mysz i dotyk. PWA przez `vite-plugin-pwa` (manifest + service worker z Workbox) i `@vite-pwa/assets-generator` (ikony z SVG). Hosting: Worker z samymi plikami statycznymi (`wrangler.jsonc`, `assets.directory = ./dist`), Workers Builds podpięte do GitHuba.

**Tech Stack:** Three.js, TypeScript, Vite 8, Vitest, vite-plugin-pwa 2, @vite-pwa/assets-generator 2, wrangler 4.

**Spec:** `docs/superpowers/specs/2026-12-08-pwa-ipad-wdrozenie-design.md`

## Global Constraints

- `src/sim/` bez zmian.
- Nazwa w manifeście i tytuł: „Power Robots”; kolor motywu i tła `#8fd3ff`; `lang: pl`.
- Nazwa Workera: `power-robots`.
- Kod, nazwy, komentarze, commity po angielsku; teksty w grze i dokumentacja po polsku.
- Prettier: pojedyncze cudzysłowy, 120 znaków (`npm run format`).
- Sterowanie na komputerze bez zmian w działaniu.

## Review Focus

- Palec przesuwa się z lewej połowy na prawą (i odwrotnie) — rola nie zmienia się do puszczenia (test w Task 1).
- Dwa palce jednocześnie: gałka i rozglądanie działają razem, puszczenie jednego nie zeruje drugiego (test w Task 1).
- Drugi palec na lewej połowie, gdy gałka już jest — nie przejmuje gałki, staje się rozglądaniem albo nic nie robi; tu: jest ignorowany (test w Task 1).
- `pointercancel` (np. gest systemowy iPada) — traktowany jak puszczenie (Task 2, sprawdzane w przeglądarce).
- Klawiatura i dotyk naraz — wartości ruchu sumowane i przycięte do −1…1 (test w Task 1).

---

### Task 1: Touch logic (no DOM)

**Files:**
- Create: `src/input/touch.ts`
- Test: `src/input/touch.test.ts`

**Interfaces:**
- Produces:
  - `TOUCH = { stickRadius: 60, deadZone: 0.15, runAt: 0.9, lookSensitivity: 0.006 }` (px, ułamki promienia, rad/px)
  - `type TouchRole = 'stick' | 'look' | 'jump'`
  - `roleForPoint(x: number, width: number): 'stick' | 'look'` — lewa połowa (`x < width / 2`) = `'stick'`.
  - `class TouchState`:
    - `down(id: number, x: number, y: number, role: TouchRole): void` — `'stick'` gdy gałka już zajęta: ignoruj palec.
    - `move(id: number, x: number, y: number): void`
    - `up(id: number): void` (też dla cancel), `clear(): void`
    - `stick(): { origin: {x,y}; knob: {x,y} } | null` — do rysowania; `knob` przycięty do promienia.
    - `takeCommand(): Command` — ruch z gałki, `jump` gdy trzymany przycisk skoku, `yawDelta = -lookDx * lookSensitivity`, `pitchDelta = -lookDy * lookSensitivity`; zużywa nagromadzone przesunięcie rozglądania.
    - `pendingLook(): { yaw: number; pitch: number }` — bez zużywania.
  - `mergeCommands(a: Command, b: Command): Command` — `forward`/`strafe` suma przycięta do −1…1, `run`/`jump` OR, `yawDelta`/`pitchDelta` suma.
- Gałka: `v = (pos − origin) / stickRadius`, długość `m = min(1, |v|)`; `m < deadZone` → 0; inaczej kierunek `v/|v|` przeskalowany do `(m − deadZone) / (1 − deadZone)`; `forward = −vy`, `strafe = vx`; `run = |v| ≥ runAt`.

- [ ] **Step 1: Write the failing tests** (`touch.test.ts`, Vitest):
  - `roleForPoint(100, 1000) === 'stick'`, `roleForPoint(600, 1000) === 'look'`.
  - stick up full: `down(1, 200, 500, 'stick'); move(1, 200, 440)` → `forward ≈ 1`, `strafe ≈ 0`, `run === true`.
  - stick half right: `move(1, 230, 500)` → `strafe ≈ (0.5−0.15)/0.85`, `forward ≈ 0`, `run === false`.
  - dead zone: `move(1, 205, 500)` → `forward === 0 && strafe === 0`.
  - knob clamped: `move(1, 200, 300)` → `stick().knob` w odległości 60 od `origin`.
  - release: `up(1)` → `stick() === null`, komenda bez ruchu.
  - look: `down(2, 800, 300, 'look'); move(2, 810, 295)` → `takeCommand().yawDelta ≈ −0.06`, `pitchDelta ≈ 0.03`; drugi `takeCommand()` ma `yawDelta === 0`.
  - role kept: palec gałki przesunięty na `x = 900` nadal steruje gałką (forward/strafe ≠ 0, yawDelta 0).
  - two fingers: gałka + look naraz; `up` palca look nie zmienia `forward`.
  - second stick finger ignored: drugi `down(3, …, 'stick')` przy aktywnej gałce nie zmienia `stick().origin`.
  - jump: `down(4, 0, 0, 'jump')` → `jump === true`; `up(4)` → `false`.
  - `mergeCommands`: forward `1 + 1 → 1`, `run` OR, `yawDelta` suma.
- [ ] **Step 2:** `npm test -- src/input/touch.test.ts` → FAIL (brak modułu).
- [ ] **Step 3:** Implementacja `src/input/touch.ts` wg interfejsów.
- [ ] **Step 4:** `npm test` → PASS (wszystkie).
- [ ] **Step 5:** Commit `feat: touch stick and look logic`.

### Task 2: Touch controls on screen + Controls integration

**Files:**
- Create: `src/input/touchControls.ts`
- Modify: `src/input/controls.ts`, `index.html`, `src/main.ts` (tylko jeśli potrzebne do przekazania `onToggleView`)

**Interfaces:**
- Consumes: `TouchState`, `roleForPoint`, `mergeCommands`, `TOUCH` z Task 1.
- Produces: `class TouchControls { constructor(canvas: HTMLCanvasElement, touch: TouchState, onToggleView: () => void) }` — tworzy nakładkę DOM.

- [ ] **Step 1:** `TouchControls`: Pointer Events na canvasie, tylko `pointerType === 'touch'`: `pointerdown` → `touch.down(id, x, y, roleForPoint(x, innerWidth))`, `pointermove` → `move`, `pointerup`/`pointercancel` → `up`. Przyciski DOM (`#touch-jump` prawy dolny róg, ok. 96 px, `#touch-view` prawy górny róg, ok. 64 px), półprzezroczyste białe koła z ikoną (⤒, V): `pointerdown` na skoku → `touch.down(id, 0, 0, 'jump')`, `up`/`cancel` → `up`; widok → `onToggleView()`. Gałka rysowana dwoma elementami DOM (pierścień o promieniu `TOUCH.stickRadius`, gałka) aktualizowanymi w `requestAnimationFrame` z `touch.stick()`. Nakładka ukryta do pierwszego `pointerdown` z `pointerType === 'touch'` (klasa na `body`, np. `touch-mode`), wtedy też ukryj `#hint`.
- [ ] **Step 2:** `Controls`: pole `readonly touch = new TouchState()`; tworzy `TouchControls` (przekazując `() => this.onToggleView()`); `takeCommand()` = `mergeCommands(commandFromKeys(...), this.touch.takeCommand())`; `pendingLook()` sumuje mysz i `touch.pendingLook()`; `blur` czyści też dotyk. Klik myszy (`pointerType !== 'touch'`) dalej prosi o pointer lock — dotyk nie prosi.
- [ ] **Step 3:** `index.html`: CSS nakładki; `touch-action: none` i `user-select: none`, `-webkit-user-select: none`, `-webkit-touch-callout: none` na `body`/canvasie; `contextmenu` zablokowane w `TouchControls`. Napis startowy: na urządzeniu z `(pointer: coarse)` „Dotknij, aby grać” (CSS media query zamieniająca dwa warianty tekstu w `#hint`).
- [ ] **Step 4:** `npm test && npm run build` → PASS.
- [ ] **Step 5:** Przeglądarka (`npm run dev`, chrome-devtools): emulacja iPada (1180×820, dotyk). Zrzut ekranu: napis „Dotknij, aby grać”; po dotknięciu — przyciski widoczne. Skrypt z `PointerEvent` (`pointerType: 'touch'`) na lewej połowie → robot idzie (`__game.getWorld().robot.position` się zmienia); na prawej → zmienia się `yaw`; przycisk V → widok z góry. Bez emulacji (komputer): zrzut — wygląd jak dotąd, brak przycisków.
- [ ] **Step 6:** `npm run format`, commit `feat: touch controls for tablets`.

### Task 3: PWA (manifest, icons, service worker)

**Files:**
- Create: `public/icon.svg`, `pwa-assets.config.ts`, wygenerowane PNG w `public/` (commitowane)
- Modify: `vite.config.ts`, `index.html`, `package.json`

- [ ] **Step 1:** `npm i -D vite-plugin-pwa @vite-pwa/assets-generator`.
- [ ] **Step 2:** `public/icon.svg`: głowa robota z prostych brył (kwadratowa głowa, dwa okrągłe oczy, antena), nasycone kolory, tło `#8fd3ff`, pełny kwadrat 512×512 (działa jako maskable — ważne elementy w środkowych 80%).
- [ ] **Step 3:** `pwa-assets.config.ts` z `minimal2023Preset`, `images: ['public/icon.svg']`; skrypt `"icons": "pwa-assets-generator"`; uruchom `npm run icons` → w `public/` m.in. `pwa-192x192.png`, `pwa-512x512.png`, `maskable-icon-512x512.png`, `apple-touch-icon-180x180.png`, `favicon.ico`.
- [ ] **Step 4:** `vite.config.ts`: `VitePWA({ registerType: 'autoUpdate', injectRegister: 'auto', manifest: { name: 'Power Robots', short_name: 'Power Robots', lang: 'pl', display: 'fullscreen', orientation: 'landscape', theme_color: '#8fd3ff', background_color: '#8fd3ff', start_url: '/', scope: '/', icons: [...wygenerowane] }, workbox: { globPatterns: ['**/*.{js,css,html,png,svg,ico}'], maximumFileSizeToCacheInBytes: 3 * 1024 * 1024 } })`; service worker w dev wyłączony (domyślne).
- [ ] **Step 5:** `index.html`: `<title>Power Robots</title>`, favicon i `apple-touch-icon`, `theme-color`, `apple-mobile-web-app-capable`, `apple-mobile-web-app-title` „Power Robots”, `apple-mobile-web-app-status-bar-style` `black-translucent`, viewport `width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover`.
- [ ] **Step 6:** `npm test && npm run build` → w `dist/`: `manifest.webmanifest`, `sw.js`, ikony; `index.html` w `dist` ma link do manifestu i skrypt rejestracji. `npx vite preview` + chrome-devtools: service worker zarejestrowany, manifest bez błędów (Application), zrzut ekranu gry.
- [ ] **Step 7:** Commit `feat: installable PWA with offline support`.

### Task 4: Cloudflare deploy

**Files:**
- Create: `wrangler.jsonc`
- Modify: `package.json`, `.gitignore`, `CLAUDE.md`

- [ ] **Step 1:** `npm i -D wrangler`. `wrangler.jsonc`: `{ "$schema": "./node_modules/wrangler/config-schema.json", "name": "power-robots", "compatibility_date": "2026-12-08", "assets": { "directory": "./dist" } }`. Skrypt `"deploy": "npm run build && wrangler deploy"`. `.wrangler/` w `.gitignore`.
- [ ] **Step 2:** `npm run deploy` → adres `https://power-robots.<konto>.workers.dev`. `curl -sI` na `/`, `/manifest.webmanifest`, `/sw.js` → 200. chrome-devtools na adresie: gra się ładuje, service worker aktywny; tryb offline (emulacja) + przeładowanie → gra dalej działa.
- [ ] **Step 3:** `CLAUDE.md`: komendy `npm run deploy`, `npm run icons`; adres gry; w układzie `src/input/touch.ts`, `touchControls.ts`; wdrożenie automatyczne po pushu na `main` (Workers Builds).
- [ ] **Step 4:** Commit `chore: deploy to Cloudflare Workers`, `git push`.
- [ ] **Step 5:** Instrukcja dla właściciela (podpięcie Workers Builds): Workers & Pages → `power-robots` → Settings → Builds → Connect → GitHub `p-ja/power-robots`, gałąź `main`, build command `npm test && npm run build`, deploy command `npx wrangler deploy`. Po podpięciu: pusty commit / push → sprawdzić, że wdrożenie przeszło.
