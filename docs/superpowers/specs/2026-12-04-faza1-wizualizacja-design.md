# Faza 1, krok 1: plansza do chodzenia robotem — projekt

Data: 2026-12-04
Źródła: `docs/IDEA.md`, `docs/plansza.jpg`

## Po co

Gra o walce wielkich robotów, zaprojektowana przez dziecko. Pierwszy krok fazy 1 to
**wizualizacja planszy z rysunku, po której gracz chodzi robotem w widoku z pierwszej
osoby (FPP)**. Cel: dziecko zobaczy swój rysunek w 3D, poczuje skalę robota i powie, co
dalej. Kod ma być fundamentem całego projektu (fazy 2–4: walka, PvP, ulepszenia, nowe
plansze), a nie prototypem do wyrzucenia.

## Cele

- Plansza zbudowana według `docs/plansza.jpg` — układ z góry rozpoznawalny dla autora rysunku.
- Gracz steruje robotem w FPP: chodzi, rozgląda się myszą, czuje wielkość robota.
- Bajkowa, kolorowa grafika w stylu „zabawkowego” 3D (nasycone kolory, proste bryły,
  miękkie cienie), nie realizm.
- Jeden helikopter krążący nad planszą.
- Architektura gotowa na kolejne fazy (patrz „Fundament”).

## Poza zakresem (nie-cele)

- Podnoszenie i rzucanie przedmiotów, niszczenie budynków (następny krok fazy 1).
- Walka, przeciwnicy, AI, PvP, ulepszenia, ekran rozbudowy.
- Ludzie, zwierzęta, jeżdżące samochody, ślady robota.
- Dźwięk.
- Wsparcie telefonów/tabletów (sterowanie dotykowe).

## Anty-cele (porażka, nawet jeśli działa)

- Plansza, w której dziecko nie rozpoznaje swojego rysunku.
- Robot, który nie czuje się wielki (budynki wyższe od niego, szybki „ludzki” ruch).
- Plansza wpisana na sztywno w kod renderowania — druga plansza wymagałaby przepisywania.
- Logika ruchu/kolizji przemieszana z Three.js — nie da się jej potem uruchomić na serwerze PvP.

## Ograniczenia

- Działa w przeglądarce desktop (Chrome/Firefox), klawiatura + mysz.
- Uruchamianie: `npm install && npm run dev`.

## Podejścia (rozważone)

| | Podejście | Plusy | Minusy |
|---|---|---|---|
| **A (wybrane)** | Przeglądarka: Three.js + TypeScript + Vite | zero instalacji dla gracza; łatwa automatyczna weryfikacja zrzutami ekranu; plansza jako dane; HTML na UI ulepszeń; Rapier (fizyka) i WebSocket (PvP) jako sprawdzone dodatki | brak edytora graficznego; modele trzeba robić osobno lub z brył; słabsze na telefonach |
| B | Godot 4 | wbudowana fizyka, kolizje, multiplayer, edytor | trudna automatyczna weryfikacja; sceny edytowane głównie w edytorze; instalacja silnika |
| — | Babylon.js | podobny do A | mniejsza społeczność; odrzucony |

Wybór A podjął właściciel projektu po pytaniu, czy A wystarczy do końca projektu.

## Plansza (ustalenia z autorem rysunku)

Rysunek to widok z góry. Elementy:

- **Środek:** rondo z trawnikiem na wysepce. Odchodzą od niego **4 drogi**: w górę
  (do krawędzi planszy), w dół (do krawędzi), w lewo (do parkingu), w prawo (do prawej krawędzi).
- **Na wylotach dróg z ronda:** poziome oznakowanie „ustąp pierwszeństwa” (białe trójkąty na asfalcie).
- **Prostokąty:** budynki.
  - budynek z **kratką** (u góry, lewo od drogi pionowej) — ma **panel słoneczny** na dachu;
  - budynek z **H** (lewy dół) — **lądowisko helikoptera** na dachu.
- **Przekreślone koło** (u góry) — **lecący helikopter**.
- **Lewa krawędź:** **plaża z parasolami**.
- **Paski po lewej u góry:** **parking**, połączony drogą z rondem. Z parkingu
  **chodnik na plażę** (linia zakręcająca w górę i w lewo nad parkingiem).
- **Prostokąt z pionowymi kreskami pod drogą w prawo:** **drugi parking**.
  Od niego zaczyna się **kręta ścieżka** (dwie długie linie w dół) prowadząca do grupki
  **małych budynków** na dole.
- **Poziomy pas od drugiego parkingu do prawej krawędzi:** **droga**.
- **Duża ramka wokół budynku w prawym dolnym rogu:** przestrzeń między budynkami —
  **chodnik, miejskie instalacje** (np. latarnie, ławki, kosze, skrzynki — szczegóły dobiera projektant).
- **Ludzik przy rondzie z kreską na górze:** **robot** — miejsce startu gracza.
- Prostokąty z kreskami na drodze w prawo i na rondzie — samochody (decyzja projektanta: zaparkowane / stojące auta).

## Ustalone z właścicielem

- Technologia: Three.js + TypeScript + Vite (podejście A).
- Pierwszy krok = chodzenie robotem w FPP, bez interakcji z przedmiotami.
- Jeden helikopter krąży nad planszą po stałej trasie; nie da się go strącić ani złapać.

## Decyzje projektanta (do zweryfikowania przez właściciela)

**Skala**
- 1 jednostka = 1 m. Robot ma 12 m wysokości, oczy na ~11 m.
- Plansza ok. 430 × 260 m (proporcje rysunku, ~0,4 m na piksel `plansza.jpg`).
- Zwykłe budynki: 5–10 m wysokości (robotowi do pasa / ramion, ramiona ~10 m) — żaden budynek nie jest wyższy od robota. Małe budynki z prawego dołu: 3–5 m.
- Drogi ~14 m szerokości; rondo: zewnętrzny promień ~35 m, wysepka ~20 m.

**Granice planszy**
- Lewa krawędź: plaża przechodzi w wodę (płaska niebieska powierzchnia) — naturalna granica.
- Pozostałe krawędzie: niski wał trawy/pagórków jako wizualny koniec świata.
- Niewidzialna ściana kolizyjna wzdłuż całego obrysu planszy.

**Sterowanie i ruch**
- Klik w planszę → pointer lock. WASD ruch, mysz rozglądanie (pitch ograniczony do ±80°), Shift = szybszy chód. Bez skoku.
- Prędkość: chód 8 m/s, szybki chód 14 m/s, z krótkim przyspieszaniem/hamowaniem (masywność).
- Kołysanie kamery w rytm kroków (pionowe + lekkie boczne), mocniejsze przy szybkim chodzie.
- Widoczne w kadrze proste, kanciaste ramiona/dłonie robota, kołyszące się przy chodzie — budują poczucie bycia robotem.

**Kolizje**
- W 2D (płaszczyzna XZ): robot = okrąg r ≈ 3 m; budynki = prostokąty (mogą być obrócone).
- Ślizganie się wzdłuż ścian (nie zatrzymywanie w miejscu).
- Blokują: budynki (także małe), granica planszy. Nie blokują (robot przechodzi/nadeptuje): parasole, auta, oznakowanie, trawnik ronda.

**Grafika**
- Proste bryły z Three.js, bez tekstur zewnętrznych. Nasycone kolory, `MeshStandardMaterial` lub toon, jedno słońce z cieniami, niebo z gradientem, lekka mgła na horyzoncie.
- Budynki w różnych pastelowych kolorach, z prostymi oknami (paski/kwadraty) i krawędzią dachu.
- Helikopter z brył: kadłub, ogon, kręcący się wirnik. Krąży na ~40 m po zamkniętej pętli nad planszą.

**Dodatek deweloperski**
- Klawisz `V` przełącza na widok z góry (ortograficzny) — do porównania z rysunkiem i do automatycznej weryfikacji.

## Fundament (żeby kod przetrwał kolejne fazy)

- **Plansza jako dane:** plik opisujący planszę (`src/boards/plansza1.ts` lub JSON): granice, drogi, rondo, budynki (pozycja, wymiary, wysokość, kolor, typ dachu: zwykły/panel/lądowisko), dekoracje (parasole, auta), start robota, trasa helikoptera. Renderer i kolizje czytają tylko ten plik.
- **Logika oddzielona od renderowania:** moduł symulacji (ruch, kolizje, stan świata) bez importu Three.js — da się go uruchomić w Node (testy, później serwer PvP).
- **Stały krok symulacji** (np. 60 Hz) z interpolacją renderowania.
- **Sterowanie jako „komendy”** (do przodu, obrót…) przekazywane do symulacji — to samo później przyjdzie przez sieć.
- Testy jednostkowe symulacji (Vitest): ruch, ślizganie po ścianie, granica planszy.

Proponowany układ katalogów (projektant może zmienić):

```
src/
  boards/     dane plansz
  sim/        symulacja bez Three.js
  render/     budowa sceny Three.js z danych planszy, kamera FPP, helikopter
  input/      klawiatura/mysz → komendy
  main.ts     pętla gry
```

## Kolejność prac (decyzja projektanta)

1. Najpierw sama plansza z danych + widok z góry (`V`) — do pokazania dziecku i poprawienia układu, zanim powstanie reszta. Zmiana skali czy układu na tym etapie jest tania.
2. Potem chodzenie w FPP, kolizje, kołysanie kamery, ramiona robota.
3. Na końcu helikopter i szlify grafiki.

## Weryfikacja

Zrzuty ekranu to ręczne sprawdzenie w trakcie pracy (przeglądarka sterowana przez narzędzia deweloperskie), nie automatyczny test w repo.


- `npm test` — testy symulacji przechodzą.
- Uruchomienie w przeglądarce i zrzuty ekranu: widok z góry (`V`) porównany z `plansza.jpg`;
  widok FPP ze startu przy rondzie (budynki niższe od robota, rondo i drogi widoczne).
- Ręcznie: nie da się wejść w budynek ani wyjść poza planszę; helikopter krąży.

## Zostawione projektantowi

- Dokładne współrzędne elementów przepisane z rysunku (z zachowaniem układu i proporcji).
- Liczba i rozmieszczenie parasoli, aut, okien.
- Dobór palety kolorów i szczegóły oświetlenia w ramach stylu „zabawkowego”.
- Wersje bibliotek.
