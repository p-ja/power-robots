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

## Założenia (użytkownik o nich nie mówił, można zmienić)

- Wysokość ok. 16 m (Godzila 15 m, robot 12 m).
- Bije obiema rękami naraz. W czasie zamachu podnosi ręce, a szczeliny świecą mocniej — to sygnał do uniku.
- Ok. 1,2 raza silniejszy od Godzili, ostatni w kolejności.
- „Moc” to na razie tylko wygląd. Strzał ze szczelin albo inny nowy atak to osobna mechanika w symulacji.

## Liczby

| | Godzila | Potwór mocy |
|---|---|---|
| życie | 160 | 185 |
| obrażenia | 20 | 20 |
| zamach / przerwa (s) | 0,9 / 1,2 | 0,9 / 1,15 |
| zasięg (m) | 11 | 11 |
| promień / wysokość (m) | 5,5 / 15 | 6 / 16 |
| `threat` | 50,8 | 60,2 (`step` 1,18) |
| gracz stoi i bije: stracone życie | 60 | 60 |
| gracz się cofa: stracone życie | 20 | 20 |

Zasięg 12 m odpadł: gracz, który się cofa, tracił 40 życia. Przy krótszej przerwie (1,05 s) wynik uników
skakał od 20 do 80 przy małych zmianach zasięgu, dlatego siłę zwiększa głównie życie.

## Kod

- `src/render/powerMonster.ts` — model i animacja; szczeliny mają miejsce i kształt z rysunku.
- `src/render/enemyKit.ts` — `limb` (belka kończyny) przeniesione z `godzila.ts`, bo używają go oba modele.
