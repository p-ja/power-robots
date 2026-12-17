# Piąty przeciwnik: Vider — projekt

Data: 2026-12-17. Walka, kolejność przeciwników i paski życia działają tak jak przy smoku:
`2026-12-11-przeciwnik-smok-design.md`.

## Cel

Dodać do gry potwora narysowanego przez dziecko, z atakami z rysunku. Vider ma być rozpoznawalny i trochę
silniejszy od potwora mocy. Nie może być niesprawiedliwy: każdego ataku da się uniknąć, a sygnał jest wyraźny.

## Rysunek

Rysunek dziecka: `docs/vider.jpg`. Cechy, które ma mieć model:

- czarna, szeroka głowa w kształcie skrzyni; z przodu trzy żółte owalne otwory (dwa wyżej, jeden niżej) i żółty romb między nimi,
- z otworów wychodzą żółte promienie,
- pod głową płaski, węższy tułów, a pod nim mała skrzynka z żółtym spodem,
- trzy długie, proste czarne nogi; dwie boczne łączą się z tułowiem wygiętymi ramionami, trzecia stoi pod środkiem,
- cztery szare macki w czarne paski; trzy zwisają, czwarta (z boku) jest uniesiona.

„10” i niebieska kropla w rogu to 10 punktów za pokonanie. Punktów w grze jeszcze nie ma; zapisujemy to w `docs/IDEA.md`.

## Decyzje użytkownika

- Nazwa **Vider**.
- **Macki** biją w każdą stronę.
- **Promienie** strzelają z otworów w głowie. Unika się ich odskokiem w bok.
- Jeden atak naraz: blisko macki, dalej promień.

## Założenia (użytkownik o nich nie mówił, można zmienić)

- Ostatni w kolejności, ok. 1,2 raza silniejszy od potwora mocy. Napis: „Vider pokonany”.
- Wysokość ok. 17 m, najwyższy ze wszystkich. Nie skacze.
- Ataki nie mają dźwięku, tak jak u innych przeciwników.

## Macki

Trafiają gracza w zasięgu z każdej strony, także za plecami (kąt 360° zamiast 90°). W czasie zamachu wszystkie
cztery unoszą się i rozkładają na boki. W chwili ciosu uderzają dookoła. Unik: cofnąć się.

## Promień

1. Vider zaczyna, gdy stoi na ziemi, nie trwa inny atak, od poprzedniego strzału minęły 4 s, widzi gracza
   (budynek nie zasłania) i gracz jest 15–60 m od niego. Bliżej strzela tylko wtedy, gdy gracz stoi na dachu za
   wysokim dla macek. Pierwszy strzał pada najwcześniej 4 s po starcie walki.
2. Staje i otwory świecą coraz mocniej przez 1,2 s. Przez pierwsze 0,7 s obraca się za graczem.
3. Na 0,5 s przed strzałem kierunek się blokuje, a otwory błyskają na biało. Vider już się nie obraca.
4. Strzela w zablokowany punkt. Z dwóch otworów wychodzą dwie żółte smugi, widoczne ok. 0,25 s. Liczą się jako
   jedno trafienie: 15 obrażeń i odepchnięcie.

Promień trafia od razu. Kończy się na budynku, na ziemi albo po 60 m. Celuje w środek robota. Trafia, gdy jego linia
(promień 0,75 m) przechodzi przez bryłę robota, więc wysoki skok w dobrej chwili też jest unikiem.
Nie niszczy budynków ani aut i auta go nie zasłaniają. Niskie budynki (3–5 m) zwykle nie chronią, bo robot jest wyższy.

Między 10 a 15 m Vider tylko podchodzi. Dzięki temu gracz, który cofnął się przed mackami, nie dostaje od razu promieniem.

## Liczby

| | Potwór mocy | Vider |
|---|---|---|
| życie | 195 | 220 |
| obrażenia macek | 27 | 28 |
| zamach / przerwa (s) | 0,9 / 1,15 | 0,9 / 1,15 |
| zasięg (m) | 11 | 10 |
| promień / wysokość (m) | 6 / 16 | 6 / 17 |
| `threat` | 85,6 | 100,2 (`step` 1,17) |
| gracz stoi i bije: stracone życie | 81 | 112 (przegrywa) |
| gracz robi uniki: stracone życie | 0 | 28 |

`threat` liczy tylko macki, promień sprawdzają testy w `src/sim/beam.test.ts`.

Zmiana po pomiarze: zasięg 11 m odpadł. Gracz, który się cofał, tracił wtedy od 28 do 196 życia zależnie od odległości
na starcie. Przy 10 m traci zwykle 28, najwyżej 56.

## Rozważone sposoby

- **A. Jeden atak naraz, wybierany według odległości — wybrany.** Jeden wyraźny sygnał i mała zmiana w kodzie.
  Minus: gracz stojący tuż przy Viderze nie zobaczy promienia.
- **B. Dwa niezależne ataki.** Groźniej, ale mogą się nałożyć tak, że nie ma uniku.
- **C. Lecące pociski zamiast promienia.** Łatwiejszy unik z daleka, ale niezgodne z rysunkiem i więcej kodu.

## Kod

- `src/boards/types.ts`, `src/sim/fighters.ts` — rodzaj `vider`; nieobowiązkowe `beam` w `FighterSpec` (liczby promienia);
  w stanie ciosu informacja, który atak trwa i jaki jest zablokowany cel; w `Fighter` ostatni strzał (skąd, dokąd, kiedy).
- `src/sim/beam.ts` (nowy) — czysta geometria: gdzie promień się kończy, czy trafia, czy widać gracza.
- `src/sim/combat.ts`, `src/sim/world.ts` — stan ciosu obsługuje oba ataki; w chwili strzału liczy się promień.
- `src/sim/ai.ts` — wybór ataku, postój i blokada obrotu. Przeciwnicy bez `beam` zachowują się jak dotąd.
- `src/render/vider.ts` (nowy), `src/render/enemies.ts` — model, animacja macek, świecenie i smugi.
- Start smug na modelu musi pasować do punktu strzału w symulacji.

## Sprawdzenie

- Macki trafiają gracza z przodu, z boku i z tyłu; pozostali przeciwnicy nadal tylko z przodu.
- Promień: stojący gracz dostaje; idący w bok nie; budynek zasłania; gdy gracz stoi na dachu za wysokim dla macek, Vider strzela także z bliska;
  po blokadzie kierunek się nie zmienia; między strzałami mija co najmniej 4 s.
- Istniejące testy siły obejmują Videra. Gracz, który robi uniki, traci najwyżej 30 życia.
- Zrzuty ekranu: przód, bok, macki w zamachu, świecenie, strzał, rozpad, widok z góry, walka z bliska.

## Poza zakresem

Punkty, dźwięki ataków, niszczenie budynków, atakowanie promieniem przez innych przeciwników i przez robota.
