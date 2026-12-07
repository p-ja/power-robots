# Niszczenie pojazdów — projekt (krótki)

Data: 2026-12-07. Faza 1 — pierwsza interakcja z otoczeniem.

## Cel

Robot niszczy pojazdy (auta i nowe ciężarówki), gdy po nich przejdzie. Zniszczony pojazd rozpada się
na części (animacja), wrak chwilę leży, blednie i znika, a potem pojazd pojawia się znowu w miejscu
startu — tylko gdy w pobliżu nie ma robota. Ma być czuć, że robot jest wielki, a auta są zabawkami.

## Ustalenia z rozmowy (decyzje użytkownika)

- Zniszczenie = rozpad na części z animacją; jeśli pojazd jechał, przestaje jechać.
- Wrak po pewnym czasie robi się przezroczysty i znika; potem respawn.
- Respawn w **początkowej lokalizacji** pojazdu i tylko gdy **w pobliżu nie ma robota**.
- Nowe kształty pojazdów — **najpierw ciężarówka**.
- Niszczy: strzał, przejście robota, przejście potwora. Wszystkie pojazdy niszczą się tak samo.
- Ruch aut — osobny krok, później w tej sesji.

## Czego nie robimy teraz

- Strzału (nie ma broni — faza 2) i potwora (nie ma go w grze). Symulacja dostaje ogólną operację
  „zniszcz pojazd”, którą strzał i potwór później wywołają.
- Ruchu aut. Stan „zniszczony” jest gotowy, by go zatrzymać.
- Blokowania robota przez pojazdy — robot przez nie przechodzi (i je niszczy).
- Niszczenia helikoptera i budynków.
- Fizyki części (Rapier) — części są tylko efektem w renderze.

## Podejścia

- **1. Pojazd w symulacji, części tylko w renderze (wybrane).** `src/sim/` trzyma stan pojazdu
  (cały / zniszczony + czas zmiany). Rozpad liczy render z czasu zniszczenia i stałego „losowania”
  z numeru pojazdu — ten sam przebieg u każdego gracza. Mało stanu, proste testy, w PvP wystarczy
  przesłać „pojazd i zniszczony o czasie t”.
- **2. Części w symulacji (odrzucone).** Dużo kodu i stanu do przesyłania, a nic w grze z części nie korzysta.
- **3. Rapier już teraz (odrzucone).** Nowa zależność tylko dla efektu; Rapier jest w planie na fazę 2.

## Jak to działa

**Dane planszy (`src/boards/`):**
- Nowy typ `Vehicle { kind: 'car' | 'truck'; position; rotation; color }` i lista `BoardData.vehicles`.
  Auta przechodzą z `decorations` do `vehicles` (rodzaj `'car'` znika z `DecorationKind`).
- Wymiary w jednym miejscu: `CAR` (jak dziś) i nowe `TRUCK` (ok. 12 × 3,6 m, wys. ok. 5 m;
  auto ok. 2,9 m). Z nich wynika obrys (do kolizji) i model.
- Ciężarówki (3–4 sztuki) stoją na drogach, w prawym pasie (nie mieszczą się w miejscach parkingowych).

**Symulacja (`src/sim/vehicles.ts`, decyzje agenta co do liczb):**
- `VehicleState { status: 'intact' | 'wrecked'; changedAt: number }`, `World.vehicles` — tyle,
  ile `board.vehicles`, w tej samej kolejności.
- `wreckVehicle(world, index)` — ogólna operacja „zniszcz” (później dla strzału i potwora);
  nic nie robi, gdy pojazd już jest wrakiem.
- **Nadepnięcie:** w każdym kroku — koło robota (promień 3 m) zachodzi na obrys pojazdu, a stopy
  są niżej niż dach pojazdu. Działa przy chodzeniu i przy spadaniu na auto z góry; robot stojący na
  dachu budynku nad autem go nie niszczy.
- **Czasy:** wrak leży 5 s, blednie przez 2 s (w 7. s znika), respawn najwcześniej po 10 s
  od zniszczenia i tylko gdy robot jest dalej niż **30 m** od miejsca startu pojazdu; inaczej czeka.
- Odległość „w pobliżu” liczona od listy postaci; dziś to tylko robot gracza (później potwory, PvP).

**Render (`src/render/vehicles.ts`):**
- Model pojazdu = lista części (karoseria, kabina/szyby, dach, 4 koła; ciężarówka: kabina, skrzynia,
  6 kół, zderzak). Każdy pojazd ma własne materiały (do blednięcia).
- Rozpad: każda część dostaje prędkość w bok i w górę oraz obrót ze stałego „losowania”
  (numer pojazdu + numer części), leci po paraboli, ląduje na ziemi i leży. Pozycja części to czysta
  funkcja czasu od zniszczenia — liczona w każdej klatce, interpolowana czasem jak helikopter.
- Blednięcie: przezroczystość od 1 do 0 między 5. a 7. s. Potem pojazd ukryty.
- Respawn: krótkie „wyskoczenie” — model rośnie od 0 do pełnej skali w ok. 0,3 s (decyzja agenta,
  żeby pojawienie się było widać, a nie „mrugnęło”).

## Dla wykonawcy

- Testy w `src/sim/vehicles.test.ts`: nadepnięcie niszczy; robot obok nie niszczy; robot na dachu
  wyżej nie niszczy; skok na auto niszczy; ponowne zniszczenie wraku nic nie zmienia; respawn po 10 s
  gdy robot daleko; brak respawnu gdy robot bliżej niż 30 m, respawn gdy odejdzie.
- Testy planszy: pojazdy w granicach planszy, nie w budynkach, nie nachodzą na siebie;
  ciężarówki na drogach. Istniejące testy proporcji aut przechodzą na `board.vehicles`.
- Sprawdzenie wizualne: zrzut ekranu przed nadepnięciem, w trakcie rozpadu, wraku i po respawnie;
  widok z góry (`V`) z ciężarówkami.
