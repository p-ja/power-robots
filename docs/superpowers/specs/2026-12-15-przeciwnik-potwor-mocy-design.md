# Czwarty przeciwnik: potwór mocy — projekt

Data: 2026-12-15. Walka, kolejność przeciwników i paski życia działają tak jak przy smoku:
`2026-12-11-przeciwnik-smok-design.md`.

## Rysunek

Rysunek dziecka: `docs/potwor-mocy.jpg`. Cechy, które ma mieć model:

- fioletowy, bez głowy; tułów to trójkąt stojący na czubku,
- cztery ukośne niebieskie szczeliny na tułowiu,
- dwie długie, zgięte ręce; każda ma trzy palce z białymi pazurami,
- trzy nogi: dwie zgięte, z kolcem na kolanie, i prosta pod czubkiem tułowia.

## Decyzje użytkownika

- Nazwa **Potwór mocy**.
- Jako jedyny przeciwnik **potrafi skakać**.

## Założenia (użytkownik o nich nie mówił, można zmienić)

- Wysokość ok. 16 m (Godzila 15 m, robot 12 m).
- Bije obiema rękami naraz. W czasie zamachu podnosi ręce, a szczeliny świecą mocniej — to sygnał do uniku.
- Ok. 1,2 raza silniejszy od Godzili, ostatni w kolejności.
- „Moc” to na razie tylko wygląd. Strzał ze szczelin albo inny nowy atak to osobna mechanika w symulacji.

## Skok

Skacze tak wysoko jak robot (ok. 11 m), więc na każdy dach. Kiedy skacze, ustaliliśmy sami (`wantsJump` w `src/sim/ai.ts`):

- budynek stoi na drodze — wskakuje na dach i idzie dalej górą,
- gracz stoi na dachu — wskakuje za nim; przed pozostałymi przeciwnikami wysoki dach chroni, przed tym nie,
- gracz jest daleko — doskakuje, najwyżej raz na 3 s; ląduje przed graczem, nie na nim.

Nie zaczyna ciosu w powietrzu, a sam skok nie zadaje obrażeń, więc zawsze zostaje czas na unik. W poziomie leci
nie szybciej, niż biegnie (13 m/s), więc robot nadal może uciec. Skacze każdy rodzaj, który ma `jumpSpeed` większe od 0.
Kolumna `threat` nie widzi skoku.

## Liczby

| | Godzila | Potwór mocy |
|---|---|---|
| życie | 170 | 195 |
| obrażenia | 25 | 27 |
| zamach / przerwa (s) | 0,9 / 1,2 | 0,9 / 1,15 |
| zasięg (m) | 11 | 11 |
| promień / wysokość (m) | 5,5 / 15 | 6 / 16 |
| `threat` | 67,5 | 85,6 (`step` 1,27) |
| gracz stoi i bije: stracone życie | 75 | 81 |
| gracz się cofa: stracone życie | 25 | 27 |

Zmiana 2026-12-17: po graniu obaj byli za łatwi (potwór mocy miał 185 życia i 20 obrażeń). Przerwa została ta sama:
przy 1,0 s gracz, który się cofa, tracił od 0 do 100 życia zależnie od odległości na starcie.

Zasięg 12 m odpadł: gracz, który się cofa, tracił 40 życia. Przy krótszej przerwie (1,05 s) wynik uników
skakał od 20 do 80 przy małych zmianach zasięgu, dlatego siłę zwiększają życie i obrażenia, nie krótsza przerwa.

## Kod

- `src/render/powerMonster.ts` — model i animacja; szczeliny mają miejsce i kształt z rysunku.
- `src/render/enemyKit.ts` — `limb` (belka kończyny) przeniesione z `godzila.ts`, bo używają go oba modele.
