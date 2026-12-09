# Podnoszenie i rzucanie pojazdów — projekt

Data: 2026-12-09. Faza 1 — druga interakcja z otoczeniem (po niszczeniu pojazdów).

## Cel

Robot łapie pojazd i nim rzuca. Jeden przycisk: pierwsze naciśnięcie — robot wyciąga rękę i chwyta
pojazd przed sobą; drugie — rzuca go tam, gdzie patrzy. Pojazd leci łukiem, przy uderzeniu rozpada się
na części i niszczy pojazdy, w które trafi. To realizuje „podnosić przedmioty i ciskać” z `docs/IDEA.md`;
później tym samym rzutem robot trafi przeciwnika (faza 2).

## Ustalenia z rozmowy (decyzje użytkownika)

- Jeden przycisk do chwytu i do rzutu.
- Na razie tylko pojazdy: **auta i ciężarówki**. Ciężarówkę robot podnosi **wolniej** i rzuca **bliżej**.
- Rzucony pojazd leci łukiem, przy uderzeniu **rozpada się** (jak po nadepnięciu) i **niszczy inne pojazdy**,
  w które trafi (wariant A).
- Bez Rapiera (opis kompromisów niżej). Pozostałe założenia z rozmowy — zaakceptowane
  (opisane w „Jak to działa” jako ustalenia agenta).

## Czego nie robimy teraz

- Podnoszenia innych rzeczy (dekoracje, ludzie, kawałki budynków).
- Niszczenia budynków i helikoptera rzuconym pojazdem — pojazd rozbija się o budynek, budynek zostaje cały.
- Odbić, toczenia, leżenia całego pojazdu po upadku (to wariant B — wymaga prawdziwej fizyki).
- Celownika ani podświetlenia pojazdu, który zostanie złapany (możliwy następny krok, jeśli dziecku
  będzie trudno trafić ręką).
- Odkładania pojazdu bez rzutu.

## Podejścia

- **1. Lot w symulacji, wzór na łuk (wybrane).** `src/sim/` trzyma, kto co trzyma i co leci.
  Lot zapisany jako punkt startu, prędkość startowa i czas rzutu; pozycja w chwili t wynika ze wzoru
  na rzut ukośny. Co krok (60 Hz) symulacja sprawdza trafienie. Deterministyczne, testowalne w Node,
  w PvP wystarczy przesłać „rzut: pojazd, start, prędkość, czas”. Tak samo działa skok robota.
- **2. Sam efekt w renderze (odrzucone).** Nie może niszczyć innych pojazdów — to stan gry, musi być w symulacji.
- **3. Rapier teraz (odrzucone).** Rapier daje odbicia, toczenie, popychanie brył — a wariant A
  rozbija pojazd przy pierwszym uderzeniu, więc nic z tego nie korzysta. Koszty: stan w obiekcie WASM
  zmienianym w miejscu (dziś `stepWorld` zwraca nowy `World` ze zwykłych obiektów), asynchroniczny start
  (`await init()`), plik WASM w cache PWA, determinizm między maszynami tylko w wolniejszej paczce
  `-deterministic`, testy przybliżone zamiast dokładnych. Decyzja wraca na początku fazy 2
  (budynki, walka), gdy będzie z czego korzystać.

## Jak to działa

### Sterowanie (`src/input/`)

- `Command` dostaje pole `grab: boolean` (trzymany przycisk). Jak przy `jump`: liczy się tylko
  świeże naciśnięcie — trzymanie nie powtarza akcji. Robot pamięta, czy `grab` był wciśnięty w poprzednim kroku.
- Klawiatura: **`E`**. `mergeCommands` łączy `grab` przez „lub”.
- Dotyk: nowy okrągły przycisk `#touch-grab` obok `#touch-jump`, nowa rola palca `'grab'` w `TouchState`
  (testowalna bez DOM, jak `'jump'`).
- Podpowiedź sterowania na ekranie startowym (`#hint`) wymienia `E`.

### Symulacja (`src/sim/`)

**Stan ręki robota** (nowy moduł, np. `src/sim/carry.ts`, wołany z `stepWorld`, bo dotyka robota i pojazdów):

- `idle` — pusta ręka.
- `reaching` — ręka idzie po pojazd (albo w pustkę); pamięta numer pojazdu (lub brak) i czas rozpoczęcia.
- `holding` — robot trzyma pojazd.
- Po rzucie ręka wraca do `idle` od razu (zamach to tylko animacja w renderze).

**Chwyt** (świeże `grab` przy `idle`):

- Cel: najbliższy pojazd w stanie `intact`, widoczny (`vehicleShown`), w zasięgu ręki — odległość
  od robota do obrysu pojazdu ok. **8–10 m**, w stożku ok. **±45°** od kierunku patrzenia (yaw),
  a różnica wysokości stóp robota i pojazdu nie większa niż ok. 6 m (robot na dachu nie sięga na ulicę
  pod sobą — decyzja agenta).
- Jest cel: pojazd od razu przechodzi w stan `held` (przestaje jechać: `drive = null`, ruch aut go pomija),
  ręka w `reaching`. Po czasie chwytu — **auto ok. 0,4 s, ciężarówka ok. 1 s** — ręka w `holding`.
  Przez ten czas render podnosi pojazd z ziemi do ręki.
- Brak celu: ręka w `reaching` bez pojazdu przez ok. 0,3 s, potem `idle`. Gracz widzi, że przycisk działa.
- Naciśnięcie w trakcie `reaching` nic nie robi.

**Trzymanie:**

- Trzymany pojazd nie koliduje z niczym, nie da się go nadepnąć, ruch aut go nie widzi.
- Z ciężarówką robot chodzi i biega wolniej (ok. **60%** prędkości; decyzja agenta). Skok działa.
- Pozycja pojazdu w symulacji: przy ręce robota (dla respawnu i odległości), np. przed robotem i nad ziemią.

**Rzut** (świeże `grab` przy `holding`):

- Pojazd przechodzi w stan `thrown` z: punktem startu (3D), prędkością startową (3D), czasem rzutu.
- Punkt startu: auto — przy prawej ręce, ok. 8 m nad stopami robota; ciężarówka — nad głową, ok. 13 m.
- Kierunek: yaw robota; kąt w górę = stały kąt bazowy (ok. 15–20°) + pitch robota, w granicach
  ok. −30°…+60°. Patrzenie w dół rzuca bliżej, w górę — wyżej.
- Siła: tak dobrana, by przy pitch = 0 na płaskim terenie auto doleciało ok. **40 m**,
  a ciężarówka ok. **15–20 m**. Prędkość robota dodaje się do prędkości rzutu (rzut w biegu leci dalej).
- Grawitacja ta sama co dla robota (`ROBOT.gravity`, 30 m/s²) — świat jest „zabawkowy” i szybki.

**Lot i trafienie** (co krok, dla każdego pojazdu `thrown`):

- Pozycja ze wzoru: `p(t) = start + v·t − ½·g·t²` (w osi y).
- Bryła do trafień: koło o promieniu ok. połowy szerokości pojazdu (auto ~1,6 m, ciężarówka ~1,8 m),
  na wysokości środka pojazdu. Przy 40 m/s krok to < 1 m, więc nic nie „przeskoczy” przez auto.
- Uderzenie, po którym rzucony pojazd staje się wrakiem w miejscu uderzenia:
  - **ziemia:** spód pojazdu na wysokości 0;
  - **budynek:** koło zachodzi na obrys budynku, a spód pojazdu jest niżej niż dach;
    gdy spada na dach z góry — też uderzenie (pojazd rozbija się na dachu);
  - **brzeg planszy:** środek wychodzi poza `bounds`;
  - **inny pojazd:** pojazd `intact`, widoczny, którego obrys zachodzi na koło, a spód rzuconego jest
    niżej niż dach tamtego. **Trafiony pojazd też staje się wrakiem** (ten sam `wreckVehicle`).
- Trzymanych, lecących i wraków nie trafia się (przelatuje przez wraki — decyzja agenta).
- Rzucony pojazd nie trafia robota, który go rzucił. Inne postacie (potwór, robot PvP) — faza 2;
  lista `Actor` jest gotowa, by je dodać.

**Wrak po rzucie:**

- Taki jak dziś: rozpad, 5 s leżenia, blednięcie, respawn po 10 s w miejscu startu z planszy
  (gdy robot daleko i miejsce wolne). Nic nowego w respawnie.
- Wrak pamięta wysokość uderzenia (pojazd rozbity o ścianę albo na dachu). Części startują z tej wysokości.

**Model stanu (propozycja, szczegóły dla wykonawcy):**

- `VehicleStatus`: `'intact' | 'held' | 'thrown' | 'wrecked'`.
- `VehicleState` dostaje opcjonalne dane rzutu (`start`, `velocity`, czas) i wysokość pozy (`y`, dziś zawsze 0).
- Stan ręki w `World` (lub w `RobotState`) — tak, by w PvP każdy robot miał własną rękę.
- Pojazd, który nie jest `intact`, nie jest nadeptywany (dziś warunek sprawdza tylko `wrecked`).
- Ruch aut i warunek „miejsce wolne” przy respawnie pomijają pojazdy `held` i `thrown`.

### Render (`src/render/`)

- **Ramiona** (`arms.ts`): animacje z czasu w stanie ręki — wyciągnięcie prawej ręki przed siebie (chwyt auta),
  obu rąk (chwyt ciężarówki), trzymanie, krótki zamach po rzucie (ok. 0,3 s, czysto w renderze).
  Ruch ramion w czasie chodu jak dziś, słabszy przy trzymaniu.
- **Trzymany pojazd w widoku FPP:** auto w prawej ręce, w prawym dolnym rogu kadru, wyraźnie widoczne;
  ciężarówka nad głową, w obu rękach — widać spód przy górnej krawędzi ekranu (nie zasłania widoku).
  W FPP przyczepiony do kamery jak ramiona (bez drgań); w widoku z góry stoi nad robotem.
- **Podnoszenie:** przez czas chwytu pojazd płynnie przesuwa się z miejsca na ziemi do ręki.
- **Lot:** pozycja ze wzoru (czysta funkcja czasu, jak helikopter i części wraku — płynna niezależnie od klatek);
  pojazd koziołkuje (obrót z czasu i stałego „losowania” z numeru pojazdu).
- **Rozpad po uderzeniu:** istniejący `debrisPose`, ale od wysokości uderzenia; części spadają na ziemię
  (dachy pomijane — decyzja agenta, prosto i rzadkie).

## Dla wykonawcy

**Testy (`npm test`), głównie nowy `src/sim/carry.test.ts`:**

- Chwyt: auto przed robotem w zasięgu → `held`, przestaje jechać; auto za robotem / za daleko → brak chwytu,
  ręka wraca do `idle`; wybierany najbliższy z kilku; wrak nie do złapania.
- Czas chwytu: auto `holding` po ~0,4 s, ciężarówka po ~1 s; rzut w trakcie `reaching` nic nie robi.
- Trzymanie `grab` nie rzuca od razu po chwycie (potrzebne świeże naciśnięcie).
- Rzut: na płaskim terenie przy pitch 0 auto ląduje ok. 40 m od robota, ciężarówka ok. 15–20 m;
  patrzenie w górę → dalej/wyżej, w dół → bliżej.
- Trafienie: auto rzucone w stojące auto → oba wraki; rzut w ścianę budynku → wrak przy ścianie, na wysokości;
  rzut za brzeg planszy → wrak przy brzegu; lot nad niskim autem (wyżej niż jego dach) → auto całe.
- Robot nie nadeptuje trzymanego pojazdu; ruch aut nie hamuje przed trzymanym/lecącym.
- Respawn rzuconego wraku w miejscu startu z planszy.
- Z ciężarówką robot wolniejszy.
- Sterowanie: `E` → `grab`; rola dotyku `'grab'`; `mergeCommands` łączy `grab`.

**Sprawdzenie wizualne (zrzuty ekranu, `npm run dev`):**

- FPP: wyciągnięta ręka, auto w ręce, ciężarówka nad głową, lot, rozpad po trafieniu w inne auto.
- Widok z góry (`V`): pojazd nad robotem.
- Emulacja iPada: przycisk chwytu widoczny i działa.
- `window.__game` może dostać pomocnika do testów (np. `controls.keys.press('KeyE')` już wystarczy).

**Liczby** (zasięg, czasy, kąty, prędkości) to punkty startowe — do dostrojenia w grze.
