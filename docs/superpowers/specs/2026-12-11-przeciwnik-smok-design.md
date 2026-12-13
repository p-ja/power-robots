# Pierwszy przeciwnik: smok — projekt

Data: 2026-12-11. Początek fazy 2 (walka) — pierwsza walka wręcz z przeciwnikiem sterowanym przez komputer.

## Cel

Na planszy pojawia się smok — przeciwnik sterowany przez komputer. Idzie do robota gracza i atakuje go łapą.
Robot gracza bije go pięściami (nowy przycisk ataku) albo rzuca w niego pojazdami. Obaj mają pasek życia.
Kto straci całe życie, przegrywa; potem plansza wraca do stanu startowego i walka zaczyna się od nowa.

To realizuje z `docs/IDEA.md`: „Robot może walczyć z innymi robotami lub potworami”, „podnosić przedmioty
i ciskać w przeciwnika”, „Przeciwnikiem może być … AI”. Kod ma być gotowy na kolejnych przeciwników
i na PvP (drugi gracz zamiast komputera).

Koncepcja smoka: rysunek dziecka (kopia w `docs/smok.jpg`) — ciemnozielono-granatowy smok na czterech
łapach, dwa skrzydła, kolce wzdłuż grzbietu i ogona, otwarta paszcza z zębami, rogi (linie) na głowie, duże oko.

## Ustalenia z rozmowy (decyzje użytkownika)

- Smok pojawia się w **losowym miejscu, daleko od gracza**. Idzie w stronę gracza i go atakuje.
- Na razie **tylko walka wręcz**: robot bije rękami, smok **łapą**. Gryzienie i zianie ogniem może dojść później.
- **Smok nie lata** (skrzydła są ozdobą).
- Nowy **przycisk ataku z ikoną pięści** ✊; chwytanie dostaje inną ikonę.
- **Rzucony pojazd zadaje obrażenia**; ciężarówka większe niż auto.
- **Paski życia:** pasek gracza stały u góry ekranu; pasek przeciwnika **wisi nad przeciwnikiem**.
- **Nie ma remisów.**
- **Przeciwnik pokonany:** znika jak zniszczone auto (rozpada się na części). Pojawia się napis
  **„{nazwa} pokonany”** — nazwy przeciwników z danych, na razie jeden: **„Smok”**. Potem **reset planszy**
  (m.in. pełne życie gracza).
- **Robot gracza pokonany:** ekran czerwienieje, robot się rozpada. Gracz może się odrodzić —
  **reset planszy z tym samym przeciwnikiem**.
- **Liczba pokonanych przeciwników jest zapamiętywana**, ale na razie nic od niej nie zależy.
- Podejście: **A — wspólny „wojownik” w symulacji** (niżej).
- **Korekta po pierwszym graniu (2026-12-11): „smok jest za mocny”.** Smok osłabiony: 120 życia (było 150),
  łapa 20 (było 25), zamach 0,8 s (było 0,6), przerwa 1 s (było 0,8). Teraz robot, który tylko stoi i bije,
  wygrywa z ok. 40/100 życia; kto unika łapy, wygrywa bez trudu. Liczby niżej opisują pierwotne ustawienie.
- **Druga korekta (2026-12-13): pierwszy przeciwnik nie ma być wyzwaniem.** Smok o połowę mniejszy
  (ok. 6 m, promień 2,5 m, zasięg łapy 7 m), szybszy (chód 8 m/s, bieg 13 m/s, obrót 2 rad/s), łapa 15 (było 20).
  Cios robota 15 (było 10). Ta korekta zastępuje liczby i zasady trudności podane niżej.
- **Kolejność przeciwników (2026-12-13):** na planszy jest jeden przeciwnik naraz. Po wygranej pojawia się następny,
  po przegranej ten sam, po ostatnim znowu pierwszy; gra pamięta to po odświeżeniu strony. Lista `ENEMY_ORDER`
  jest w `src/sim/fighters.ts`; plansza podaje już tylko odległość (`enemyDistance`), a nie listę `enemies` opisaną niżej.
- **Trudność:** smok to pierwszy przeciwnik — ma być **dość łatwy**, ale **trzeba unikać łapy**.
  Cios robota nie przerywa zamachu smoka; kto tylko stoi i bije, przegrywa (nieznacznie), kto odskakuje
  przed łapą i wraca — wygrywa wyraźnie. Rzut pojazdem daje przewagę.
- **Regeneracja:** smok **nie odzyskuje** życia; robot odzyskuje je **bardzo powoli**.
- Zaakceptowane propozycje agenta: odrodzenie przyciskiem „Jeszcze raz”, napis zwycięstwa na 2–3 s,
  licznik w `localStorage` widoczny przy pasku gracza, smok idzie prosto do gracza (bez szukania drogi).

## Czego nie robimy teraz

- Gryzienia, ziania ogniem, lotu smoka, ataków z daleka.
- Szukania drogi dookoła budynków (smok może utknąć za długim budynkiem — znany kompromis).
- Wielu przeciwników naraz, kolejnych rodzajów przeciwników (ale dane i kod mają to umożliwić).
- PvP, sieci.
- Niszczenia budynków (ciosem ani pojazdem), obrażeń dla helikoptera.
- Bloku, uników, combo, różnych ciosów; ulepszeń zależnych od licznika pokonanych.
- Dźwięków.
- Śladów stóp do tropienia (z `IDEA.md`, osobny krok).

## Podejścia

- **A. Wspólny „wojownik” w symulacji (wybrane).** Robot i smok to ten sam rodzaj obiektu w `src/sim/`:
  ciało (ruch jak dziś robot), życie, stan ataku. Każdy co krok dostaje `Command`: gracz z klawiatury/dotyku,
  smok z modułu AI. Plus: PvP = drugi gracz przejmuje komendy; walka testowalna w Node. Minus: przebudowa
  `World` (jedno pole `robot` → lista wojowników) i dostosowanie istniejących testów i renderu.
- **B. Smok jako osobny przypadek** (jak helikopter) — odrzucone: walka w dwóch miejscach, przy PvP
  i kolejnych potworach do przepisania.
- **C. Rapier (fizyka) do trafień** — odrzucone: do ciosów „zasięg + kąt” zbędny, koszty jak w projekcie
  podnoszenia (stan WASM zmieniany w miejscu, start asynchroniczny, determinizm).

## Jak to działa

Liczby niżej to punkt startowy do strojenia w grze (stałe w kodzie, jak `ROBOT`, `CARRY`), nie wymagania.

### Dane przeciwnika

Nowy plik z rodzajami wojowników, np. `src/sim/fighters.ts` (bez Three.js):

```ts
type FighterKind = 'robot' | 'dragon';
FIGHTERS[kind] = { body: {radius, height, walkSpeed, runSpeed, …}, maxHealth, attack: {…}, name }
```

- `name` to napis dla gracza (po polsku): `dragon` → `'Smok'`. To jedyne miejsce z nazwą przeciwnika;
  napis zwycięstwa składa się z niej („Smok pokonany”).
- Robot: obecne `ROBOT` jako jego ciało, 100 życia.
- Smok (decyzja agenta, do strojenia): ok. 20 m długości od pyska do końca ogona, głowa ok. 11 m nad ziemią,
  grzbiet ok. 7 m (nie wyższy od robota). W kolizjach to **koło** o promieniu ok. 5 m wokół tułowia
  (długi ogon nie koliduje — prostota). Koło stoi **przy piersi**, nie w środku tułowia, a model jest
zbudowany tak, żeby głowa i szyja wystawały najwyżej trochę przed koło — inaczej kamera robota z bliska
wchodziłaby w głowę smoka, a pojazd rzucony w głowę przelatywałby przez nią (decyzja agenta). Chodzi ok. **6 m/s**, biegnie ok. **10 m/s** — wolniej niż robot
  biegnący (14 m/s), żeby dało się uciec. Nie skacze, nie wchodzi na dachy. **150 życia.**

Plansza może kiedyś podawać, jakiego przeciwnika wystawia; na razie board1 ma jednego smoka.
Do `BoardData` dochodzi np. `enemies: [{ kind: 'dragon', minDistance: 120 }]` — zgodnie z zasadą
„plansza to dane” (decyzja agenta).

### Symulacja (`src/sim/`)

**Wojownik** (`Fighter`):

- `kind`, `body` (obecny `RobotState`: pozycja, prędkość, yaw, pitch, skok…), `health`,
  `attack` (stan ataku, niżej), `hitAt` (czas ostatniego otrzymanego ciosu — dla błysku w renderze),
  `defeatedAt` (czas porażki albo brak).
- `stepRobot` dostaje parametry ciała (dziś bierze je z `ROBOT`) i obsługuje oba rodzaje.
- `World.robot` → `World.fighters: Fighter[]`; **indeks 0 = gracz**, 1 = smok. Ręka (`World.hand`)
  zostaje robota gracza (smok nie chwyta).
- Wojownicy się nie przenikają: po ruchu rozsuwamy dwa koła (jak `pushOutOfRect`, ale koło–koło),
  na ziemi i gdy różnica wysokości jest mniejsza niż wzrost niższego.
- Smok też miażdży pojazdy, po których przejdzie (dochodzi do listy `actors` w `stepWorld`).
- Pokonany wojownik nie rusza się i nie atakuje; nie koliduje.

**Komenda:** `Command` dostaje pole `attack: boolean` (trzymany przycisk; liczy się świeże naciśnięcie,
jak `jump` i `grab`).

**Atak wręcz** (nowy moduł, np. `src/sim/combat.ts`):

- Fazy: `idle` → `windup` (zamach) → w chwili **uderzenia** sprawdzenie trafienia → `recover` (przerwa) → `idle`.
- Robot: zamach ok. **0,15 s**, przerwa ok. **0,35 s**; kolejne ciosy na zmianę lewą i prawą ręką
  (pole `side` w stanie ataku, dla renderu). Cios **10** życia.
- Smok: zamach ok. **0,6 s** (wyraźny — gracz widzi, że łapa idzie, i może się cofnąć), przerwa ok. **0,8 s**.
  Cios łapą **25** życia.
- Bilans (punkt startowy do strojenia): robot stojący i bijący zadaje ok. 20/s i potrzebuje ok. 7,5 s;
  smok zabiera robotowi 100 życia w 4 ciosach, czyli ok. 5,6 s — stanie w miejscu przegrywa.
  Odskok w czasie zamachu (0,6 s) wystarcza, żeby łapa chybiła. Cios robota **nie przerywa** zamachu smoka.
- Trafienie: cel w zasięgu (od środka atakującego do brzegu koła celu: robot ok. 9 m jak chwyt,
  smok ok. 11 m), w stożku ok. **±45°** od kierunku patrzenia, różnica wysokości stóp mniejsza niż ok. 6 m.
  Jeden cios trafia najwyżej raz.
- Trafiony dostaje lekkie odepchnięcie (ok. 6 m/s od atakującego, wygasa jak zwykły ruch) — cios czuć.
- Robot nie bije, gdy ręka nie jest wolna (`hand.phase !== 'idle'`); w czasie ciosu przycisk chwytu nic nie robi.

**Regeneracja:** robot odzyskuje ok. **0,5 życia/s** (pełne w ok. 3 min), ale dopiero po ok. **5 s**
bez otrzymanego ciosu — w środku walki nie pomaga, po ucieczce tak (decyzja agenta). Smok nie odzyskuje życia.

**Rzucony pojazd** (`flight.ts`): trafia też wojownika — koło wojownika, wysokość od stóp do `height`.
Obrażenia: auto **25**, ciężarówka **50**. Pojazd rozbija się jak przy innym trafieniu. Pojazd nie trafia
tego, kto go rzucił (`Flight` zapamiętuje rzucającego).

**Komputer** (nowy moduł, np. `src/sim/ai.ts`): czysta funkcja `aiCommand(world, index): Command`.

- Obraca się w stronę gracza (ograniczona prędkość obrotu, ok. 1,5 rad/s — smok jest ciężki).
- Daleko (> ok. 40 m): biegnie; bliżej: idzie; w zasięgu łapy: staje i atakuje, gdy gracz jest w stożku.
- Gracz na wysokim dachu (poza zasięgiem wysokości): smok podchodzi pod budynek i czeka.
  Robot z dachu też go nie dosięgnie pięścią, ale może zeskoczyć albo rzucić pojazdem (decyzja agenta).
- Pokonany gracz: smok staje.

**Losowe miejsce smoka** (przy tworzeniu świata): z ziarna `World.seed` (`random.ts`). Dziś `World` nie ma
ziarna, a `createWorld` przyjmuje tylko planszę — oba trzeba dodać. Losujemy punkt
w granicach planszy (z marginesem), poza budynkami (`floorUnder` = 0 i bez ścian w promieniu smoka),
co najmniej `minDistance` (ok. **120 m**) od startu robota; kilka prób, ostatecznie najdalszy znaleziony punkt.
Yaw: w stronę robota. Plansza ma 428 × 260 m, więc takich punktów jest dużo.

**Stan walki** (`World.match`): `fighting` → `won` (smok pokonany) albo `lost` (gracz pokonany),
z czasem zmiany. Symulacja sama nie resetuje świata — o resecie decyduje `main.ts` (przycisk, odliczanie).

**Reset:** `createWorld(board, seed)` od nowa — pojazdy, ruch aut, helikopter (czas od 0), robot na starcie
z pełnym życiem, smok.

- Po **przegranej** — **to samo ziarno**: smok w tym samym miejscu („ten sam przeciwnik”).
- Po **wygranej** — **nowe ziarno**: smok w innym miejscu (decyzja agenta; zmienia się tylko miejsce, przeciwnik ten sam).
- Ziarno na start gry: losowe (`Math.random` w `main.ts`, poza symulacją).

### Sterowanie (`src/input/`)

- Klawiatura i mysz: atak — **lewy przycisk myszy** (gdy kursor jest przechwycony) i klawisz **`F`**.
  Chwyt zostaje na `E`. Podpowiedź `#hint` wymienia atak.
- Dotyk: nowy przycisk `#touch-attack` z ikoną **✊**; przycisk chwytu `#touch-grab` dostaje ikonę **✋**.
  Nowa rola palca `'attack'` w `TouchState` (testowalna bez DOM). `mergeCommands` łączy `attack` przez „lub”.

### Wygląd (`src/render/`)

**Smok** (`src/render/dragon.ts`): z prostych brył, jak reszta gry — długi tułów, szyja w górę, głowa
z otwartą paszczą i białymi zębami (stożki), dwa rogi, duże oko, cztery łapy z pazurami, dwa skrzydła
(płaskie, postrzępione — kilka trójkątów) sterczące w górę z grzbietu, rząd jasnych kolców wzdłuż
grzbietu i ogona. Kolor ciemny morsko-granatowy jak na rysunku (ok. `#1e5a63`), kolce jaśniejsze.

- Chód: łapy kołyszą się po przekątnej (faza kroku jak u robota), ogon lekko faluje.
- Atak: przednia łapa unosi się w zamachu i opada przy uderzeniu; głowa się pochyla.
- Trafienie: krótki jasny błysk modelu (`hitAt`).
- Pokonany: rozpada się na części jak wrak auta (lot części — czysta funkcja czasu, wzór z `debris.ts`),
  potem znika.
- Widoczny też z góry (`V`).

**Ramiona robota w kadrze** (`arms.ts` / `carry.ts`): cios — pięść wysuwa się szybko do przodu i wraca,
na zmianę lewa i prawa.

**Paski życia** (HTML/CSS nad płótnem, nowy moduł np. `src/render/hud.ts`):

- Gracz: szeroki pasek **na górze ekranu, na środku**; obok mała ikona smoka i liczba pokonanych.
- Smok: krótki pasek **nad głową smoka**, wyliczany co klatkę z rzutu punktu nad głową na ekran;
  ukryty, gdy smok jest za kamerą lub pokonany. Nazwa „Smok” małymi literami nad paskiem.
- Kolory nasycone, bajkowe (np. zielony → żółty → czerwony wraz ze spadkiem życia), grube zaokrąglone ramki.
- Gracz trafiony: krótki czerwony błysk przy brzegach ekranu.

**Zwycięstwo:** duży napis **„Smok pokonany”** (z `name`) na środku ekranu przez ok. **3 s**,
potem reset z nowym ziarnem. Licznik pokonanych +1 (zapis w `localStorage` pod jednym kluczem na rodzaj
przeciwnika; odczyt/zapis w `try/catch` — w trybie prywatnym może nie działać i gra ma działać dalej).

**Przegrana:**

- Ekran stopniowo robi się **czerwony** (półprzezroczysta nakładka).
- Kamera odjeżdża z oczu robota do tyłu i w górę (ok. 1,5 s), tak że widać ciało robota
  (`createRobotBody`, dziś widoczne tylko z góry). Ciało **rozpada się** na części (jak wrak).
- Po ok. 1,5 s pojawia się duży przycisk **„Jeszcze raz”** (działa myszą, dotykiem i klawiszem Enter/spacja).
  Naciśnięcie → reset z tym samym ziarnem.
- W tym czasie gracz nie steruje robotem; przechwycenie kursora zostaje zwolnione, żeby dało się kliknąć przycisk.

### Debug (`window.__game`)

`teleport` działa na wojowniku 0. Dochodzi np. `teleportEnemy(x, z, yaw)`, `damage(index, amount)`
i `reset(seed?)` — do sprawdzania wyglądu walki, przegranej i wygranej bez długiej gry.

## Testy (Vitest, `src/sim/`, `src/input/`)

- Regeneracja: robot odzyskuje życie po 5 s bez ciosu, nie ponad maksimum; smok nie odzyskuje.
- Atak: świeże naciśnięcie zaczyna cios, trzymanie nie powtarza; trafienie tylko w zasięgu, w stożku,
  przy małej różnicy wysokości; jeden cios = jedno trafienie; obrażenia i odepchnięcie; brak ciosu
  przy zajętej ręce.
- Rzucony pojazd: trafia smoka (auto 25, ciężarówka 50), nie trafia rzucającego.
- Wojownicy się nie przenikają.
- AI: obraca się do gracza, idzie, w zasięgu atakuje; po porażce gracza stoi.
- Miejsce smoka: w granicach, poza budynkami, ≥ `minDistance` od startu; to samo ziarno = to samo miejsce.
- Stan walki: życie 0 → `won` / `lost`; pokonany się nie rusza.
- Istniejące testy przechodzą po zmianie `World.robot` → `World.fighters`.
- Wejście: `KeyF` i rola dotyku `'attack'` dają `attack: true`.

Wygląd sprawdzamy zrzutami ekranu (FPP przy smoku, widok z góry, pasek nad smokiem, napis zwycięstwa,
czerwony ekran z przyciskiem, iPad z nowymi przyciskami).

## Zostawione budowniczemu

- Rozstrzygnięcia brzegowe: porażka obu w tym samym kroku (wygrywa gracz — nie ma remisów),
  trzymany pojazd przy porażce robota (upada i się rozbija), zachowanie w czasie napisu zwycięstwa
  (gracz może chodzić, smoka już nie ma).
- Dokładne liczby (prędkości, zasięgi, czasy, obrażenia) — strojenie w grze.
- Szczegóły modelu smoka i animacji, o ile zgadzają się z rysunkiem.
- Podział na pliki i nazwy (propozycje wyżej), o ile `src/sim/` zostaje bez Three.js i DOM.
- Klucz w `localStorage`, wygląd przycisku „Jeszcze raz” i paska.
