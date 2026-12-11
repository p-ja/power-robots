# Pierwszy przeciwnik: smok — plan wdrożenia

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Cel:** smok sterowany przez komputer, walka wręcz i rzutem, paski życia, wygrana/przegrana z resetem.

**Architektura:** `World.robot` → `World.fighters` (0 = gracz, 1 = smok). Wspólne: ciało (`RobotState` +
parametry ciała), życie, stan ataku. Smok dostaje `Command` z `src/sim/ai.ts`. Render: model smoka,
rozpad, HUD w HTML, kamera przegranej. `main.ts` resetuje świat.

**Stack:** Three.js, TypeScript, Vite, Vitest.

**Projekt:** `docs/superpowers/specs/2026-12-11-przeciwnik-smok-design.md`

## Global Constraints

- `src/sim/` bez Three.js i DOM; stały krok 60 Hz; sterowanie jako `Command`.
- Plansza to dane: przeciwnicy planszy w `BoardData.enemies`.
- Kod i komentarze po angielsku; napisy dla gracza po polsku („Smok”, „Smok pokonany”, „Jeszcze raz”).
- Liczby startowe: robot 100 życia, cios 10, zamach 0,15 s, przerwa 0,35 s, zasięg 9 m; smok 150 życia,
  łapa 25, zamach 0,6 s, przerwa 0,8 s, zasięg 11 m, promień 5 m, chód 6 m/s, bieg 10 m/s, obrót 1,5 rad/s;
  stożek ±45°, różnica wysokości < 6 m; odepchnięcie 6 m/s; auto 25, ciężarówka 50;
  regeneracja robota 0,5/s po 5 s bez ciosu; spawn ≥ 120 m od startu; napis zwycięstwa 3 s.

## Review Focus

- Porażka obu w jednym kroku → wygrywa gracz (`match.phase = 'won'`).
- Robot pokonany z pojazdem w ręce → pojazd upada i rozbija się, ręka pusta.
- Rzucony pojazd nie trafia rzucającego, nawet tuż po rzucie.
- Smok nie startuje w budynku ani poza planszą, także dla „złego” ziarna.
- `localStorage` niedostępny → gra działa, licznik po prostu 0.

---

### Task 1: Wojownicy w świecie (refaktor bez zmiany zachowania)

**Pliki:** nowy `src/sim/fighters.ts`; zmiana `robot.ts`, `world.ts`, `boards/types.ts`, `boards/board1.ts`,
testy używające `w.robot`, `main.ts`.

- `BodySpec` (pola `ROBOT`), `ROBOT: BodySpec`; `stepRobot(..., speedScale = 1, spec: BodySpec = ROBOT)`.
- `FIGHTERS: Record<FighterKind, { name; body; maxHealth; attack: AttackSpec; regen: {delay; rate} | null; turnRate }>`.
- `Fighter { kind; body: RobotState; health; attack: AttackState; hitAt; defeatedAt: number | null }`.
- `World { fighters; seed; match: { phase: 'fighting' | 'won' | 'lost'; since } ... }`;
  `createWorld(board, seed = 1)`; helper `player(w)`.
- `BoardData.enemies: { kind: EnemyKind; minDistance: number }[]`, board1: `[{ kind: 'dragon', minDistance: 120 }]`.
- Test: istniejące testy po przepisaniu na `w.fighters[0].body` przechodzą.

### Task 2: Miejsce smoka

**Pliki:** `src/sim/spawn.ts` + test. `spawnPoint(board, colliders, seed, radius, minDistance): { position; yaw }`.
- Testy: w granicach z marginesem, poza budynkami (`pushOutOfRect` = null), ≥ 120 m, deterministyczne,
  różne ziarna → różne miejsca, yaw w stronę startu robota.

### Task 3: Walka wręcz, odepchnięcie, regeneracja, rozsuwanie, stan walki

**Pliki:** `src/sim/combat.ts` + test; `world.ts`, `robot.ts` (`Command.attack`), `input/keys.ts`, `input/touch.ts`.
- `stepAttack`, `canHit(attacker, target)`, `applyDamage(target, amount, from, time)`, `regenerate`,
  `separate(a, b)`; w `stepWorld`: ataki, trafienia, regeneracja, `match`.
- Testy: świeże naciśnięcie, brak powtórzeń przy trzymaniu, trafienie w chwili końca zamachu, zasięg/stożek/wysokość,
  jedno trafienie na cios, odepchnięcie, zajęta ręka blokuje cios, regeneracja, rozsuwanie, `won`/`lost`,
  remis → `won`, pokonany robot upuszcza pojazd.

### Task 4: Rzucony pojazd trafia wojownika

**Pliki:** `flight.ts`, `carry.ts` (`Flight.by`), test. Auto 25, ciężarówka 50; nie trafia rzucającego.

### Task 5: Komputer

**Pliki:** `src/sim/ai.ts` + test. `aiCommand(world, index): Command` — obrót z limitem, bieg > 40 m, chód,
atak w zasięgu, stoi gdy gracz pokonany.

### Task 6: Sterowanie

`F` i lewy przycisk myszy (`Mouse0`) → `attack`; dotyk `#touch-attack` ✊, `#touch-grab` ✋; `#hint`.
Testy: `keys.test.ts`, `touch.test.ts`.

### Task 7: Model smoka i rozpad

`src/render/breakup.ts` (czysta funkcja czasu, test), `src/render/dragon.ts`, rozpad ciała robota w `arms.ts`.

### Task 8: HUD, ciosy w kadrze, kamera przegranej, reset w `main.ts`

`src/render/hud.ts` (pasek gracza, licznik, pasek smoka, napis, czerwień, przycisk), `carry.ts`/`arms.ts`
(cios), `cameras.ts` (`updateDefeat`), `main.ts` (reset, `localStorage`, debug `teleportEnemy`, `damage`, `reset`).
Sprawdzenie zrzutami ekranu.
