# Gra o walce robotów (3D, przeglądarka)

Gra zaprojektowana przez dziecko: wielkie roboty (10–15 m) chodzą po planszy z rysunku,
widok z pierwszej osoby (FPP), bajkowa „zabawkowa” grafika (nie realizm).

- Pomysł i fazy: `docs/IDEA.md`
- Rysunek pierwszej planszy (widok z góry): `docs/plansza.jpg`
- Projekty: `docs/superpowers/specs/` — aktualny: `2026-12-04-faza1-wizualizacja-design.md`
- Plany: `docs/superpowers/plans/`

Aktualny etap: **faza 1, krok 1** — chodzenie robotem po planszy, bez interakcji z przedmiotami.

## Stack

Three.js + TypeScript + Vite. Testy: Vitest. Później: Rapier (fizyka, faza 2), WebSocket + Node (PvP).

## Komendy

> Planowane — zaktualizuj, gdy powstanie `package.json`.

- `npm install` — zależności
- `npm run dev` — serwer deweloperski
- `npm test` — testy symulacji
- `npm run build` — build produkcyjny (zawiera typecheck)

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

Planowany układ: `src/boards/`, `src/sim/`, `src/render/`, `src/input/`, `src/main.ts`.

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

## Język

- **Po angielsku — wszystko techniczne:** kod, nazwy w kodzie (także plików i plansz, np. `board1`),
  komentarze, komunikaty commitów.
- **Po polsku:** dokumentacja w `docs/`, opisy (np. PR), rozmowa z agentem.
