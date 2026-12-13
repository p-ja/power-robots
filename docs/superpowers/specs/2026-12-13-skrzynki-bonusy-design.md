# Skrzynki z bonusami — projekt

Status: zaakceptowany 2026-12-13. Rozmiar: mała zmiana. Rysunek dziecka: `docs/skrzynka.jpg`.

## Cel

Robot zbiera na planszy skrzynki i dostaje losowy, krótki bonus. Walka jest ciekawsza, jest po co biegać po planszy.
Poza zakresem: bonusy dla potworów, skrzynki na dachach, nowe rodzaje bonusów, dźwięki, łączenie bonusów.

## Ustalone z autorem

- Wygląd z rysunku: okrągłe pudełko z szerszą pokrywką, niebieskie w fioletowe paski.
- Bonus trwa 20 s i jest losowy: szybszy bieg, mocniejszy cios albo dalszy i wyższy skok.
- Bonus jest niespodzianką: wszystkie skrzynki wyglądają tak samo.
- Potwory nie zbierają skrzynek, przechodzą przez nie.
- U góry ekranu widać ikonę bonusu i pasek pozostałego czasu.
- Na planszy są 3 skrzynki w losowych miejscach. Zebrana pojawia się po 20 s gdzie indziej.
- Aktywny bonus jest trzymany przy walczącym (podejście 1).

## Podejścia

1. **Bonus w `Fighter` (wybrane).** Ruch i ciosy biorą z niego mnożniki. W PvP drugi gracz dostanie bonusy bez
   przeróbek. Koszt: nowe pole mają też potwory, u nich jest zawsze puste.
2. **Bonus w `World`, tylko dla gracza (jak `World.hand`).** Mniej zmian teraz, ale do przeniesienia przy PvP.

## Zachowanie

Liczby i szczegóły w tej części to propozycje.

| Bonus | Ikona | Działanie |
| --- | --- | --- |
| Szybkość | 👟 | chód i bieg ×1,5 (bieg 21 m/s zamiast 14) |
| Siła | 💪 | obrażenia ciosu ×2 (30 zamiast 15); rzut pojazdem bez zmian |
| Skok | 🦘 | połowa grawitacji: skok 2× wyższy (ok. 22 m), 2× dłuższy w czasie i 2× dalszy |

- Każdy bonus ma taką samą szansę.
- Naraz działa jeden bonus. Nowa skrzynka zastępuje stary i liczy 20 s od nowa.
- Siła liczy się w chwili uderzenia, nie w chwili naciśnięcia przycisku.
- Gdy bonus skoku skończy się w powietrzu, wraca zwykła grawitacja i robot szybciej opada. Upadek nie boli.
- Robot zbiera skrzynkę, gdy jej dotknie i ma stopy niżej niż jej wierzch. Może też trzymać pojazd.
  Skrzynka nie zatrzymuje robota ani pojazdów.
- Skrzynki nie stoją w budynkach, w wodzie, na drogach, na rondzie ani na parkingach. Robot może dojść do każdej.
- Nowa skrzynka pojawia się co najmniej 40 m od robota i od pozostałych skrzynek. Jeśli się nie da, w najdalszym
  znalezionym miejscu.
- Nowa walka: 3 nowe skrzynki, brak bonusu. Ponowna próba po przegranej ma to samo ziarno, więc skrzynki na początku
  stoją w tych samych miejscach, tak jak przeciwnik.
- Po końcu walki skrzynek nie da się zebrać. Pokonany robot traci bonus.

## Wygląd

- Skrzynka: ok. 4 m średnicy i 3 m wysokości, bez tekstur. Paski to płaskie bryły ułożone w zygzaki jak na rysunku,
  także na pokrywce, bo robot patrzy z góry. Skrzynka powoli się obraca, żeby było ją łatwiej zauważyć.
- Pasek bonusu pod paskiem życia: ikona po lewej, fioletowy pasek kurczy się od pełnego do zera. Bez bonusu jest ukryty.

```
 [██████████████████░░░░]  🐉 3      życie
  💪 [███████████░░░░░░░]            bonus
```

## Budowa

- `src/boards/` — liczba skrzynek i minimalna odległość jako dane planszy.
- `src/sim/powerups.ts` — rodzaje bonusów i ich liczby, stan skrzynek, losowanie miejsca i bonusu, zbieranie, powrót.
  Losowanie z ziarna, osobne od losowania miejsca przeciwnika. Bez Three.js.
- `src/sim/fighters.ts` — pole z aktywnym bonusem i czasem jego końca.
- `src/sim/world.ts` — mnożniki przy ruchu i ciosie, krok skrzynek. Tylko walczący nr 0 zbiera.
- `src/render/crates.ts` — model skrzynki. `src/render/hud.ts`, `index.html` — pasek. `src/main.ts` — połączenie.
- `CLAUDE.md` — nowe pliki w opisie układu.

## Sprawdzenie

- Testy: te same miejsca dla tego samego ziarna; miejsca dozwolone na `board1`; zebranie daje bonus na 20 s; każdy
  bonus zmienia tylko swoją rzecz; nowy zastępuje stary; skrzynka wraca po 20 s w innym miejscu; potwór nie zbiera
  i nie zatrzymuje się na skrzynce; nowa walka bez bonusu.
- `npm run balance`: siła przeciwników bez bonusów nie zmienia się.
- Zrzuty ekranu: skrzynka z oczu robota i z góry, porównana z rysunkiem; pasek na komputerze i w układzie iPada.
