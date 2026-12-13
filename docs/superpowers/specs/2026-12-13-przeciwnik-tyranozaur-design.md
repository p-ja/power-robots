# Drugi przeciwnik: tyranozaur — projekt

Data: 2026-12-13. Walka, kolejność przeciwników i paski życia działają tak jak przy smoku:
`2026-12-11-przeciwnik-smok-design.md`.

## Rysunek

Rysunek dziecka: `docs/tyranozaur.jpg`. Cechy, które ma mieć model:

- pomarańczowy, stoi na dwóch długich, prostych nogach; trzy białe pazury u każdej stopy,
- tułów pochylony: od głowy skosem w dół do ogona, ogon zagięty na końcu do góry,
- trzy brązowe pręgi na grzbiecie,
- dwie małe łapki z trzema pazurami,
- szeroko otwarta paszcza, długie zęby (najdłuższe z przodu), żółte oko z pionową źrenicą.

Zielony potwór na tej samej kartce to smok, który już jest w grze.

## Decyzje użytkownika

- **Wysokość 13 m** — odrobinę wyższy od robota (12 m). Pierwsza wersja miała ok. 8 m.

## Decyzje agenta (do potwierdzenia po graniu)

- Nazwa „Tyranozaur”, napis „Tyranozaur pokonany”. W kodzie: `tyrannosaurus`.
- **Gryzie.** To ten sam cios wręcz co łapa smoka, z innymi liczbami i animacją. W czasie zamachu staje dęba
  i szerzej otwiera paszczę, potem rzuca się w dół i zamyka ją w chwili trafienia.
- Gryzie mocniej niż smok bije, ale rzadziej.
- Chodzi, biega i obraca się tak szybko jak smok.
- Licznik pokonanych zostaje wspólny, z ikoną 🐉.

## Liczby

| | Smok | Tyranozaur |
|---|---|---|
| życie | 120 | 130 |
| obrażenia | 15 | 20 |
| zamach / przerwa (s) | 0,8 / 1 | 0,9 / 1,3 |
| zasięg (m) | 7 | 10 |
| promień / wysokość (m) | 2,5 / 5,5 | 5 / 13 |
| `threat` | 33,3 | 39,4 (`step` 1,18) |
| gracz stoi i bije: stracone życie | 30 | 40 |
| gracz się cofa: stracone życie | 15 | 20 |

## Kod

- `src/render/tyrannosaurus.ts` — model i animacja.
- `src/render/enemyKit.ts` — wspólne części modeli przeciwników, wydzielone z `dragon.ts`: dodawanie brył,
  ustawianie między krokami symulacji, błysk po trafieniu, rozpad.
