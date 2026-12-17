# Gra o walce robotów (3D, przeglądarka)

Gra zaprojektowana przez dziecko: wielkie roboty (10–15 m) chodzą po planszy z rysunku,
widok z pierwszej osoby (FPP), bajkowa „zabawkowa” grafika (nie realizm).

- Pomysł i fazy: `docs/IDEA.md`
- Rysunek pierwszej planszy (widok z góry): `docs/plansza.jpg`
- Projekty: `docs/superpowers/specs/` — aktualny: `2026-12-04-faza1-wizualizacja-design.md`
- Plany: `docs/superpowers/plans/`

Aktualny etap: **faza 2** — walka; przeciwnicy sterowani przez komputer: smok
(`docs/superpowers/specs/2026-12-11-przeciwnik-smok-design.md`), tyranozaur
(`docs/superpowers/specs/2026-12-13-przeciwnik-tyranozaur-design.md`), Godzila
(`docs/superpowers/specs/2026-12-15-przeciwnik-godzila-design.md`; nazwa celowo przez jedno „l”),
potwór mocy (`docs/superpowers/specs/2026-12-15-przeciwnik-potwor-mocy-design.md`)
i Vider (`docs/superpowers/specs/2026-12-17-przeciwnik-vider-design.md`).

## Stack

Three.js + TypeScript + Vite. Testy: Vitest. PWA: `vite-plugin-pwa` (manifest, service worker, offline).
Hosting: Cloudflare Workers (same pliki statyczne z `dist/`, `wrangler.jsonc`).
Później: Rapier (fizyka, faza 2), WebSocket + Node (PvP).

## Wdrożenie

- Gra publicznie: https://power-robots.jankowskipiotr.workers.dev
- Każdy push na `main` (GitHub `p-ja/power-robots`) wdraża grę przez Cloudflare Workers Builds:
  `npm test && npm run build`, potem `npx wrangler deploy`. Czerwone testy = brak wdrożenia.
- `npm run deploy` — ręczne wdrożenie z komputera (awaryjnie; wymaga `wrangler login`).

## Komendy

- `nvm use` — wersja Node z `.nvmrc` (24)
- `npm install` — zależności
- `npm run dev` — serwer deweloperski
- `npm test` — testy symulacji
- `npm run balance` — tabela siły przeciwników (test `src/sim/balance.test.ts`)
- `npm run build` — build produkcyjny (zawiera typecheck)
- `npm run icons` — ikony PWA z `public/icon.svg` (PNG trafiają do `public/` i do repo)
- `npm run music` — utwory z ElevenLabs (`scripts/generate-music.mjs`; klucz w `.env`, wymaga `ffmpeg`; `-- foundry --new` komponuje jeden od nowa i zużywa kredyty)
- `npm run sounds` — dźwięki aut i helikoptera z ElevenLabs (`scripts/generate-sounds.mjs`; jak wyżej: `-- horn-car-1 --new` generuje jeden od nowa)
- `npm run format` — formatowanie (Prettier, `.prettierrc`: pojedyncze cudzysłowy, 120 znaków); `npm run format:check` — sprawdzenie

## Zasady architektury (obowiązkowe)

Kod ma przetrwać kolejne fazy (walka, PvP, nowe plansze). Dlatego:

1. **Plansza to dane.** Wszystko o planszy (granice, drogi, budynki, dekoracje, start robota,
   trasa helikoptera) jest w `src/boards/`. Renderer i kolizje tylko czytają te dane.
   Nie wpisuj elementów planszy na sztywno w kod renderowania.
2. **`src/sim/` nie importuje Three.js** ani niczego z DOM. Symulacja (ruch, kolizje, stan świata)
   musi działać w Node — w testach i później na serwerze PvP.
3. **Stały krok symulacji** (60 Hz), renderowanie interpoluje stan.
4. **Sterowanie to komendy** przekazywane do symulacji (`src/input/` → `src/sim/`),
   nie bezpośrednie zmiany pozycji kamery.

Układ:

- `src/boards/` — `types.ts` (typy danych planszy), `parking.ts` (wymiary pojazdów `CAR`, `TRUCK`, obrys `vehicleRect`, układ miejsc
  parkingowych — z nich wynikają koperty, pasy i modele pojazdów), `board1.ts` (plansza z rysunku; przeliczenie
  z pikseli `plansza.jpg`: `x = (px − 565) · 0.4`, `z = (py − 365) · 0.4`, góra rysunku = `−z`).
- `src/sim/` — `loop.ts` (stały krok), `math.ts`, `collision.ts`, `robot.ts` (`Command`, `ROBOT`,
  `stepRobot`), `world.ts`, `vehicles.ts` (pojazdy: nadepnięcie, wrak, respawn), `lanes.ts` (sieć pasów liczona z dróg i ronda),
  `traffic.ts` (jazda: prędkość z reguł, pierwszeństwo, zjazdy, brzeg planszy), `carry.ts` (ręka robota: chwyt, trzymanie, rzut — `World.hand`), `flight.ts` (lot rzuconego pojazdu po łuku i trafienia), `random.ts` (losowanie z ziarna w stanie), `helicopter.ts`,
  `fighters.ts` (walczący: robot i przeciwnicy — `FIGHTERS`, życie, stan ciosu; `World.fighters`, 0 = gracz),
  `combat.ts` (ciosy wręcz, obrażenia, regeneracja, rozsuwanie), `ai.ts` (komendy przeciwnika sterowanego przez komputer; skacze tylko ten z `jumpSpeed` > 0 — potwór mocy; strzela tylko ten z `beam` — Vider), `beam.ts` (promień: celowanie, zasłanianie przez budynki, trafienie),
  `spawn.ts` (losowe miejsce przeciwnika z ziarna `World.seed`),
  `powerups.ts` (skrzynki: miejsca, zbieranie, powrót — `World.crates`; bonusy i ich mnożniki `BOOSTS`, aktywny w `Fighter.boost`). Testy `*.test.ts` obok kodu.
- `src/input/` — `keys.ts` (testowalne, bez DOM), `touch.ts` (gałka i rozglądanie palcem, bez DOM),
  `touchControls.ts` (DOM: przyciski i gałka na ekranie, widoczne po pierwszym dotyku),
  `controls.ts` (DOM, pointer lock; łączy klawiaturę, mysz i dotyk w jedną komendę).
- `src/audio/` — `tracks.ts` (lista utworów; pliki i `loops.json` tworzy `npm run music`), `playlist.ts` (losowanie: nigdy ten sam utwór
  w dwóch kolejnych walkach), `music.ts` (Web Audio: pętla, ściszenie; ma wspólny `AudioContext`,
  więc `M` wycisza wszystko), `effects.ts` (silniki i klaksony; pliki i `effects.json` tworzy `npm run sounds`), `traffic.ts` (reguły dźwięku aut bez Web Audio:
  ton, Doppler, kiedy trąbić), `trafficSound.ts` (odtwarzanie), `helicopterSound.ts`, `spatial.ts` (wspólne: dźwięk z miejsca na planszy — głośność i strona, słuchacz w głowie robota).
- `src/render/` — `scene.ts`, `board.ts`, `details.ts` (detale i dekoracje, m.in. wejście szkoły), `fields.ts` (boiska), `cameras.ts` (FPP + widok z góry),
  `arms.ts` (ramiona w kadrze, bryła robota), `helicopter.ts`,
  `vehicles.ts` (modele pojazdów z części; trzymany i lecący pojazd), `carry.ts` (gesty ramion i miejsce pojazdu w ręce), `pose.ts` (interpolacja pozy pojazdu), `debris.ts` (lot części po zniszczeniu — czysta funkcja czasu; też rozpad smoka i robota),
  `enemies.ts` (`EnemyModel`, `ENEMY_MODELS` — model dla każdego rodzaju przeciwnika), `enemyKit.ts` (wspólne części modeli przeciwników: bryły, błysk, rozpad), `dragon.ts` (model smoka z `docs/smok.jpg`), `tyrannosaurus.ts` (model tyranozaura z `docs/tyranozaur.jpg`), `godzila.ts` (model Godzili z `docs/godzila.jpg`), `powerMonster.ts` (model potwora mocy z `docs/potwor-mocy.jpg`), `vider.ts` (model Videra z `docs/vider.jpg`, macki i promienie), `crates.ts` (model skrzynki z `docs/skrzynka.jpg`), `hud.ts` (paski życia, pasek bonusu, licznik, napis zwycięstwa, ekran przegranej).
- `src/main.ts` — pętla gry: input → sim (60 Hz) → render.

Konwencja kąta: `yaw = 0` patrzy w `−z`, dodatni `yaw` obraca w lewo (jak `rotation.y` w Three.js).

## Przeciwnicy

Nowy przeciwnik albo zmiana siły obecnego: skill `adding-enemies` (`.claude/skills/adding-enemies/SKILL.md`).
Kolejność od najsłabszego: `ENEMY_ORDER` w `src/sim/fighters.ts`; każdy następny jest tylko trochę silniejszy (ok. 1,2×; Godzila celowo 1,7×).
Na planszy jest jeden przeciwnik naraz: po wygranej następny z `ENEMY_ORDER`, po przegranej ten sam, po ostatnim znowu
pierwszy (`nextEnemy`). Aktualny przeciwnik jest zapamiętany w przeglądarce (`power-robots.enemy`).

## Skala i styl

- 1 jednostka = 1 m. Robot 12 m, oczy ~11 m. Budynki 5–10 m, małe 3–5 m —
  **żaden budynek nie jest wyższy od robota** (robot ma czuć się wielki).
- Grafika z prostych brył, nasycone kolory, bez zewnętrznych tekstur.

## Sprawdzanie zmian

- Logika: `npm test`.
- Wygląd: uruchom `npm run dev`, otwórz grę w przeglądarce (narzędzia chrome-devtools),
  zrób zrzut ekranu. Klawisz `V` przełącza widok z góry — porównaj układ z `docs/plansza.jpg`.
  Sprawdź też widok FPP ze startu przy rondzie.
- Nie zgłaszaj zmiany wizualnej jako gotowej bez obejrzenia zrzutu ekranu.
- W trybie dev jest `window.__game` (`rig`, `controls`, `getWorld()`, `teleport(x, z, yaw, pitch)`):
  np. `__game.teleport(-150, -20, Math.PI / 2)` stawia robota przed plażą, a
  `__game.controls.keys.press('KeyW')` symuluje chodzenie (pointer lock nie jest potrzebny).
  `keys.press('Space')` to skok, `keys.press('KeyE')` chwyta / rzuca pojazd, `keys.press('KeyF')` to cios;
  `teleport` nad budynkiem stawia robota na dachu. Walka: `teleportEnemy(x, z, yaw)`, `damage(index, amount)`
  (0 = gracz; ujemne leczy — `damage(0, -1e6)` daje robotowi „nieśmiertelność” do zrzutów), `reset(seed?, kind?)`,
  `boost('speed' | 'strength' | 'jump')` daje bonus bez skrzynki.
- Dotyk: emulacja iPada (`1180x820x1,mobile,touch,landscape`) i `PointerEvent` z `pointerType: 'touch'`
  na `#game` (lewa połowa = gałka, prawa = rozglądanie) lub na `#touch-jump` / `#touch-view`.
- PWA i service worker działają tylko w buildzie (`npm run build && npx vite preview`), nie w `npm run dev`.

## Język

- **Po angielsku — wszystko techniczne:** kod, nazwy w kodzie (także plików i plansz, np. `board1`),
  komentarze, komunikaty commitów.
- **Po polsku:** dokumentacja w `docs/`, opisy (np. PR), rozmowa z agentem.
