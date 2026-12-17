# Power Robots

Gra przeglądarkowa 3D o walce wielkich robotów, zaprojektowana przez dziecko. Widok z pierwszej osoby,
bajkowa grafika, plansza z rysunku (`docs/plansza.jpg`). Przeciwnicy: smok (`docs/smok.jpg`),
tyranozaur (`docs/tyranozaur.jpg`), Godzila (`docs/godzila.jpg`), potwór mocy (`docs/potwor-mocy.jpg`) i Vider (`docs/vider.jpg`).

Wersja publiczna: https://power-robots.jankowskipiotr.workers.dev

## Uruchomienie lokalnie

```bash
nvm use          # Node z .nvmrc (24)
npm install      # tylko za pierwszym razem albo po zmianie zależności
npm run dev      # serwer deweloperski
```

Otwórz adres, który pokaże Vite (zwykle http://localhost:5173/), i kliknij w grę.
Zmiany w kodzie przeładowują się same.

Inne komendy:

| Komenda                                   | Co robi                                              |
| ----------------------------------------- | ---------------------------------------------------- |
| `npm test`                                | testy symulacji (Vitest)                             |
| `npm run build`                           | sprawdzenie typów i build produkcyjny do `dist/`     |
| `npm run build && npx vite preview`       | wersja produkcyjna lokalnie (z PWA i trybem offline) |
| `npm run music`                           | muzyka z ElevenLabs (klucz w `.env`, `ffmpeg`)       |
| `npm run sounds`                          | dźwięki aut i helikoptera z ElevenLabs (jak wyżej)   |
| `npm run format` / `npm run format:check` | formatowanie kodu (Prettier)                         |

### Granie na iPadzie w tej samej sieci

```bash
npm run dev -- --host
```

Vite pokaże adres „Network” (np. `http://192.168.1.20:5173/`) — otwórz go na iPadzie.

## Sterowanie

| Klawiatura i mysz         | Dotyk                    | Akcja                  |
| ------------------------- | ------------------------ | ---------------------- |
| W A S D, mysz             | lewy kciuk, prawy kciuk  | chodzenie, rozglądanie |
| Shift                     | gałka wychylona do końca | bieg                   |
| Spacja                    | ⤒                        | skok                   |
| F lub lewy przycisk myszy | ✊                       | cios                   |
| E                         | ✋                       | chwyć / rzuć pojazd    |
| V                         | V                        | widok z góry           |
| M                         | ♪                        | dźwięk: wł. / wył.     |

## Wdrożenie

Każdy push na `main` (GitHub `p-ja/power-robots`) wdraża grę przez Cloudflare Workers Builds
(`npm test && npm run build`, potem `npx wrangler deploy`). Czerwone testy = brak wdrożenia.
Awaryjnie z komputera: `npm run deploy` (wymaga `wrangler login`).

## Dla programistów

Architektura, zasady i narzędzia do sprawdzania w przeglądarce (`window.__game`): `CLAUDE.md`.
Pomysł i fazy gry: `docs/IDEA.md`. Projekty i plany: `docs/superpowers/`.
