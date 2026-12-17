---
name: adding-enemies
description: Use when adding a new enemy, monster or opponent to the robot game (nowy przeciwnik, potwór, "dodaj kolejnego potwora", a child's drawing of a monster), or when changing how strong, fast or big an existing enemy is ("smok jest za mocny", "za łatwy", "ma być mniejszy").
---

# Dodawanie przeciwników

Każdy kolejny przeciwnik jest **trochę** silniejszy od poprzedniego: cel ok. 1,2×, test dopuszcza 1,1–1,3×
(wyjątek: Godzila, celowo 1,7× — `STEP_MAX` w `src/sim/balance.test.ts`).
Siłę się mierzy (`npm run balance`), nie zgaduje.

Wzory do naśladowania: smok (cztery łapy) i tyranozaur (dwie nogi, gryzie) — `src/sim/fighters.ts`,
`src/render/dragon.ts`, `src/render/tyrannosaurus.ts`,
`docs/superpowers/specs/2026-12-11-przeciwnik-smok-design.md`.

## 1. Ustalenia

Weź z rozmowy i rysunku; pytaj tylko o to, czego tam nie ma:

- nazwa po polsku i napis zwycięstwa z właściwą końcówką („Smok pokonany”, ale „Meduza pokonana”),
- wygląd: rysunek zapisz jako `docs/<nazwa>.jpg`, wypisz jego cechy (kolor, kończyny, rogi…),
- wielkość względem robota (12 m; smok ma ok. 6 m),
- czym bije i co go wyróżnia.

Gotowe do użycia samymi liczbami: cios dookoła (`cone: Math.PI`) i promień z daleka (`beam` w `FIGHTERS`, wzór: Vider;
`threat` go nie liczy, sprawdzają go testy w `src/sim/beam.test.ts`).
Inny nowy rodzaj ataku (ogień, lecący pocisk, lot) to nowa mechanika w `src/sim/` — osobny projekt, nie tylko nowe liczby.

Kolejność walk jest gotowa: po wygranej następny z `ENEMY_ORDER`, po przegranej ten sam, po ostatnim pierwszy.
Wystarczy dopisać przeciwnika do listy.

## 2. Liczby

1. Dodaj rodzaj do `EnemyKind` (`src/boards/types.ts`), wpis do `FIGHTERS` i **na koniec** `ENEMY_ORDER`
   (`src/sim/fighters.ts`). Rodzaj po angielsku; potem go nie zmieniaj — jest w kluczu licznika w przeglądarce.
2. Uruchom `npm run balance` i czytaj tabelę:

| Kolumna | Znaczenie |
|---|---|
| `threat` | ile życia kosztuje wymiana ciosów w miejscu (smok: 33) |
| `step` | ile razy silniejszy od poprzedniego; celuj w 1,2 |
| `stand` | gracz, który tylko stoi i bije: stracone życie (ma 100), czas |
| `dodge` | gracz, który cofa się przed ciosem; ma stracić najwyżej 30 |

Czym zwiększać siłę: `maxHealth`, `damage`, krótszym `recover`. Zmieniaj jedną lub dwie rzeczy naraz.
`threat` nie widzi szybkości, zasięgu ani wielkości — jeśli rosną, zostań bliżej 1,1.

Zasady, które łatwo złamać:

- `windup` to czas na unik. Poniżej ok. 0,6 s sprawdź kolumnę `dodge` szczególnie uważnie.
- `0.8 · reach + 3 ≤ 9 + radius`. Inaczej przeciwnik staje tam, gdzie pięść robota (zasięg 9 m) go nie dosięga.
- `runSpeed` poniżej 14 (bieg robota), żeby dało się uciec.
- Cios dookoła trudniej ominąć: przy zasięgu 11 m gracz robiący uniki tracił do 196 życia, przy 10 m zwykle 28.
  Sprawdź uniki z kilku odległości startu, nie tylko z tej w tabeli.
- `regen: null`, chyba że użytkownik chce inaczej.
- Cios robota (`FIGHTERS.robot.attack`) i rzuty zmieniają siłę **wszystkich** przeciwników. Nowego stroisz jego liczbami.

Gdy test nie przechodzi, popraw liczby przeciwnika, nie progi w `src/sim/balance.test.ts`.
Progi zmieniasz tylko, gdy użytkownik chce innego tempa trudności. Gdy użytkownik osłabia lub wzmacnia
przeciwnika ze środka listy, dostrój też następnych.

## 3. Model

Nowy plik `src/render/<rodzaj>.ts` z tym samym interfejsem co `createDragon` (`EnemyModel`: `group`, `update`, `barAnchor`).

- Przód modelu patrzy w `−z`, stopy na `y = 0`, środek obrysu w początku układu.
- `radius` i `height` w `FIGHTERS` muszą pasować do tego, co widać. Przy zmianie wielkości zmień model
  (`SCALE`) **i** `radius`, `height`, `eyeHeight`, `strideLength`, `reach`.
- Animacja: chód ze `stridePhase`, zamach widoczny przez całe `windup` (to sygnał do uniku), błysk po trafieniu,
  rozpad przez `debrisPose`, pełny powrót do pozy po resecie.
- Wspólne części (dodawanie brył, ustawianie, rozpad, błysk) bierz z `createEnemyKit` (`src/render/enemyKit.ts`).

Podłączenie: dopisz model do `ENEMY_MODELS` (`src/render/enemies.ts`), a napis zwycięstwa do `defeatedText`
w `FIGHTERS`. Licznik `🐉` w `src/render/hud.ts` sumuje wszystkich przeciwników — przy drugim zapytaj o ikonę.

## 4. Sprawdzenie

- `npm test`, `npm run build`, `npm run format:check`.
- W przeglądarce (`npm run dev`, `window.__game` — opis w `CLAUDE.md`) obejrzyj zrzuty: przód, bok, zamach, rozpad,
  widok z góry (`V`) oraz walkę z bliska przy patrzeniu poziomo — niski przeciwnik i jego pasek mają być w kadrze.
  Rozpad trwa 3 s, potem plansza się resetuje: zapisz klatkę przez `canvas.toDataURL()` w `requestAnimationFrame`.
- Jeśli użytkownik ma już uruchomiony `npm run dev`, gra właśnie na plikach z tego katalogu. Tymczasowe próby
  (np. wymyślony przeciwnik) rób na kopii projektu, nie tutaj.
- `__game.reset(1, '<rodzaj>')` od razu stawia wybranego przeciwnika. Sprawdź kolejność: wygrana → następny,
  przegrana i „Jeszcze raz” → ten sam, po ostatnim → pierwszy, po odświeżeniu strony → ten, na którym skończono.

## 5. Zakończenie

- Projekt w `docs/superpowers/specs/`, wpis w `CLAUDE.md` i `README.md`, commit na `main`.
- Push na `main` publikuje grę — tylko na prośbę użytkownika.
- W raporcie podaj `step` oraz `stand` i `dodge` nowego przeciwnika obok poprzedniego.
  Użytkownik ocenia trudność, grając; po jego uwagach wróć do punktu 2.
