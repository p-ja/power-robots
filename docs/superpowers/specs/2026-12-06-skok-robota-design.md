# Skok robota — projekt (krótki)

Data: 2026-12-06. Faza 1, krok 1 (chodzenie po planszy).

## Cel

Robot umie skoczyć (Spacja), wylądować na dachu budynku, chodzić po dachu i z niego zeskoczyć
lub zejść. Ma być czuć, że robot jest wielki i ciężki. Wybrana wersja: **3 — lądowanie na dachach**
(odrzucone: 1 — sam efekt bez wpływu na kolizje, 2 — tylko przeskakiwanie niskich budynków).

## Czego nie robimy

- Bez obrażeń od upadku, bez niszczenia dachów przy lądowaniu (to faza 2).
- Bez kolizji z dekoracjami (auta, lampy, parasole) i z helikopterem — jak dziś.
- Bez wchodzenia „krokiem” na niski budynek: na każdy dach trzeba wskoczyć.

## Podejścia

- **Własna wysokość w `src/sim/` (wybrane, decyzja agenta).** `RobotState` dostaje wysokość stóp
  i prędkość pionową. Wysokość podłoża wynika z budynków w danych planszy (`Building.height`).
  Mało kodu, działa w Node (testy, przyszły serwer PvP).
- **Rapier już teraz (odrzucone).** Jest w planie na fazę 2. Teraz to dużo nowego kodu
  i zależność dla jednej mechaniki; zamienimy przy okazji walki.

## Jak to działa

- **Stan:** `RobotState` + `y` (wysokość stóp, 0 = ziemia), `vy`, `grounded`. `Command` + `jump: boolean`
  (Spacja trzymana; skok startuje tylko z podłoża, po puszczeniu i ponownym wciśnięciu — bez „auto-skakania”).
- **Skok:** stała grawitacja i prędkość startu dobrane tak, by szczyt skoku był ok. **11 m** nad podłożem —
  da się wskoczyć na każdy budynek (najwyższy 10 m) z ziemi. Liczby do strojenia (propozycja: g ≈ 30 m/s²,
  lot ok. 1,7 s).
- **Sterowanie w powietrzu:** prędkość pozioma zostaje z wybicia, sterowanie w powietrzu słabsze
  (ok. 30% przyspieszenia z ziemi).
- **Kolizje z budynkiem (koło robota vs prostokąt budynku, jak dziś) zależą od wysokości:**
  - stopy niżej niż dach → budynek to ściana (jak dziś, ślizganie się po ścianie zostaje);
  - stopy na wysokości dachu lub wyżej → budynek nie blokuje.
- **Podłoże:** najwyższy dach budynku, na który **zachodzi koło robota** (promień 3 m) i którego dach jest
  nie wyżej niż stopy; inaczej ziemia (0). (Zmiana przy wdrożeniu: przy regule „środek nad dachem”
  ściana odpychała robota o ~3 m w jednym kroku przy schodzeniu z dachu.) Robot spada, gdy podłoże jest niżej niż stopy, i ląduje, gdy je osiąga.
- **Zejście z dachu:** gdy koło robota całkiem opuści dach, robot spada obok budynku.
- **Kamera FPP:** oczy = `y + eyeHeight`, interpolowane jak pozycja. Kołysanie kroku tylko na podłożu.
  Przy lądowaniu krótkie ugięcie kamery w dół, tym większe, im szybszy upadek.
- **Ramiona w kadrze:** podczas lotu lekko uniesione (detal; jeśli wyjdzie źle — pomijamy).
- **Widok z góry (`V`):** bez zmian.

## Dla wykonawcy

- Testy w `src/sim/robot.test.ts` / `world.test.ts`: skok i lądowanie na ziemi, lądowanie na dachu,
  ściana blokuje przy niskim skoku, zejście z dachu kończy się upadkiem, brak powtórnego skoku przy trzymanej Spacji.
- Klawisz w `src/input/keys.ts` (`Space`), pomoc w interfejsie, jeśli jest lista klawiszy.
- `window.__game.teleport` może zostać bez wysokości (stawia na podłożu).
