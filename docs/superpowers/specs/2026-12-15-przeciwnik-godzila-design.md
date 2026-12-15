# Trzeci przeciwnik: Godzila — projekt

Data: 2026-12-15. Walka, kolejność przeciwników i paski życia działają tak jak przy smoku:
`2026-12-11-przeciwnik-smok-design.md`.

## Rysunek

Rysunek dziecka: `docs/godzila.jpg`. Cechy, które ma mieć model:

- ciemny, niebieskozielony; tułów pochylony od głowy w dół do długiego, grubego ogona,
- czerwone, nierówne kolce od głowy po koniec ogona,
- szeroko otwarta, spiczasta paszcza bez zębów, żółte oko,
- dwie długie ręce z trzema dużymi pazurami,
- dwie długie, cienkie nogi z pazurami.

## Decyzje użytkownika

- Nazwa **Godzila** (przez jedno „l”), napis „Godzila pokonana”.
- Wysokość ok. 15 m (tyranozaur 13 m, robot 12 m).
- Bije pazurami, na zmianę prawą i lewą ręką.
- Ok. 1,2 raza silniejsza od tyranozaura; po pierwszej wersji (140 życia) ma mieć trochę więcej życia.
- „4” z niebieską kroplą na rysunku to pomysł na **punkty za pokonanie potwora**, do wydania na ulepszanie
  robota. Na razie pomijamy; zapisane w `docs/IDEA.md`.

## Podejścia

- **Ten sam cios wręcz co u smoka i tyranozaura, z nowymi liczbami i animacją** — wybrane: rysunek nie wymaga
  niczego więcej.
- Nowy rodzaj ataku (np. strzał) — osobna mechanika w symulacji; odpadło, gdy okazało się, że kropla to punkty.

## Liczby

| | Tyranozaur | Godzila |
|---|---|---|
| życie | 130 | 160 |
| obrażenia | 20 | 20 |
| zamach / przerwa (s) | 0,9 / 1,3 | 0,9 / 1,2 |
| zasięg (m) | 10 | 11 |
| promień / wysokość (m) | 5 / 13 | 5,5 / 15 |
| `threat` | 39,4 | 50,8 (`step` 1,29) |
| gracz stoi i bije: stracone życie | 40 | 60 |
| gracz się cofa: stracone życie | 20 | 20 |

Chodzi, biega i obraca się tak szybko jak smok i tyranozaur.

## Kod

- `src/render/godzila.ts` — model i animacja; kolce mają kształt odrysowany z rysunku.
- `src/render/enemyKit.ts` — przeniesione z `tyrannosaurus.ts`, bo używają ich oba modele: `taper`, `reshape`,
  `swing`, `detail`.
