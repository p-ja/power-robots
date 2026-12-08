# Power Robots jako PWA na Cloudflare, ze sterowaniem na iPadzie — projekt

Data: 2026-12-08. Faza 1, krok 1 (chodzenie po planszy) — bez zmian w rozgrywce.

## Cel i powód

Gra ma być publicznie dostępna w internecie, tak żeby dziecko (i inni) mogli w nią grać na komputerze
i na iPadzie, także z ikony na ekranie początkowym, jak w zwykłą aplikację. Dziś gra działa tylko
lokalnie (`npm run dev`) i tylko z klawiaturą i myszą.

Trzy części:

1. **PWA** — nazwa „Power Robots”, ikona, pełny ekran po dodaniu do ekranu początkowego, działa offline.
2. **Wdrożenie** — Cloudflare, adres startowy `power-robots.<konto>.workers.dev`; każdy push na `main`
   (repo `p-ja/power-robots`) sam publikuje nową wersję. Własną domenę właściciel podepnie później sam.
3. **Sterowanie dotykiem na iPadzie** — układ A (poniżej).

## Czego nie robimy

- Bez zmian w symulacji (`src/sim/`) i w rozgrywce.
- Bez osobnego układu dla telefonów — sterowanie zadziała, ale nie jest pod telefon strojone.
- Bez padów, wibracji, dźwięku, przycisku pauzy.
- Bez własnej domeny (zrobi to właściciel).
- Bez własnego okna „Zainstaluj aplikację” — na iPadzie instalacja to Safari → Udostępnij →
  „Do ekranu początkowego”; na komputerze wystarcza przycisk przeglądarki.

## Czego nie wolno zepsuć (porażka, nawet jeśli „działa”)

- Sterowanie na komputerze (pointer lock, WASD, mysz, `V`, Spacja) działa dokładnie jak dziś.
- Service worker nie może „uwięzić” graczy na starej wersji: po wdrożeniu nowa wersja ma się pojawić
  najpóźniej przy następnym uruchomieniu gry.
- Na iPadzie żaden gest palcem nie przewija ani nie powiększa strony, nie zaznacza tekstu, nie otwiera menu.
- Wdrożenie nie publikuje wersji, której testy nie przechodzą.

## Podejścia

**Sterowanie dotykiem:**

- **A — gałka tam, gdzie dotkniesz + przeciąganie do rozglądania (wybrane przez właściciela).**
  Lewa połowa ekranu: gałka ruchu pojawia się pod kciukiem; wychylenie do brzegu = bieg.
  Prawa połowa: przeciąganie palcem obraca widok. Przyciski: skok, widok z góry.
  Precyzyjne rozglądanie, nie trzeba celować w małe pole.
- **B — dwie stałe gałki (odrzucone).** Łatwiejsze do zrozumienia na pierwszy rzut oka,
  ale obrót mniej dokładny.

**Automatyczne wdrażanie (decyzja agenta):**

- **Cloudflare Workers Builds (wybrane).** Cloudflare sam pobiera repo z GitHuba po pushu, uruchamia
  testy i build, publikuje. Wymaga jednorazowego podpięcia repo w panelu Cloudflare przez właściciela.
  Nie trzeba trzymać tokenu API w sekretach GitHuba.
- **GitHub Actions + `wrangler deploy` (odrzucone).** Wynik testów widać na GitHubie, ale trzeba
  utworzyć token API Cloudflare i trzymać go w sekretach repo.

**Hosting (decyzja agenta):** Worker z plikami statycznymi (static assets), nie Pages —
Cloudflare zaleca go dla nowych projektów, a gra to same pliki statyczne.

**PWA (decyzja agenta):**

- **`vite-plugin-pwa` (wybrane).** Sam tworzy manifest i service worker z listą plików z buildu
  (nazwy plików mają skróty, więc ręcznie lista by się rozjeżdżała), obsługuje aktualizację.
- **Własny service worker (odrzucone).** Mniej zależności, ale ręczne utrzymywanie listy plików
  i logiki aktualizacji.

## Jak to działa

### 1. PWA

- Manifest: `name` i `short_name` „Power Robots”, `lang: pl`, `display: fullscreen`
  (iPad i tak pokaże tryb `standalone`), `orientation: landscape`, `theme_color` i `background_color`
  `#8fd3ff` (kolor tła gry), `start_url` i `scope` `/`.
- Ikona: prosta głowa robota z brył, nasycone kolory (styl gry). Źródło SVG w repo, z niego PNG:
  192, 512, 512 „maskable” oraz `apple-touch-icon` 180 (iPad bierze ikonę z niego, nie z manifestu)
  i favicon. Pliki PNG generowane skryptem i trzymane w repo (np. `@vite-pwa/assets-generator`).
- `index.html`: tytuł „Power Robots”, meta dla iOS (`apple-mobile-web-app-capable`,
  `apple-mobile-web-app-title`, `apple-mobile-web-app-status-bar-style: black-translucent`),
  `viewport` z `viewport-fit=cover`, bez powiększania (`maximum-scale=1, user-scalable=no`).
- Service worker: wszystkie pliki z buildu w pamięci podręcznej (gra działa offline),
  aktualizacja automatyczna (`registerType: 'autoUpdate'`): nowa wersja pobiera się w tle
  i włącza się przy następnym uruchomieniu (bez przeładowania w trakcie gry).
- W trybie dev service worker wyłączony (nie przeszkadza w pracy).

### 2. Wdrożenie

- `wrangler` jako zależność deweloperska; `wrangler.jsonc`: nazwa `power-robots`, pliki z `./dist`.
- Skrypt `npm run deploy` = build + `wrangler deploy` (ręczne wdrożenie awaryjne).
- Pierwsze wdrożenie agent robi z komputera właściciela (`wrangler` jest zalogowany) — powstaje Worker
  i adres `workers.dev`.
- Potem właściciel w panelu Cloudflare: Worker `power-robots` → Settings → Builds → podłącza repo
  `p-ja/power-robots`, gałąź `main`. Komenda builda: `npm test && npm run build`,
  komenda wdrożenia: `npx wrangler deploy`. Agent poda dokładną instrukcję.
- Wersja Node w buildzie Cloudflare: 24, jak w `.nvmrc` (sprawdzić, że Workers Builds ją czyta;
  jeśli nie — ustawić zmienną `NODE_VERSION`).
- Nagłówki: `sw.js` i `index.html` nie mogą być trzymane w pamięci podręcznej przeglądarki długo
  (inaczej aktualizacja się spóźnia). Sprawdzić domyślne nagłówki plików statycznych Cloudflare;
  w razie potrzeby plik `_headers`.

### 3. Sterowanie dotykiem (układ A)

```
┌──────────────────────────────────────────┐
│                                     [V]  │
│                                          │
│   lewa połowa:          prawa połowa:    │
│   ( ◎ ) gałka ruchu     przeciąganie     │
│   gdzie dotkniesz       = rozglądanie    │
│   (do brzegu = bieg)                [⤒]  │
└──────────────────────────────────────────┘
```

- **Gałka ruchu:** palec dotyka lewej połowy ekranu → tam pojawia się środek gałki. Przesunięcie palca
  od środka daje kierunek: w górę = naprzód, w bok = krok w bok. Wartości płynne −1…1
  (`Command.forward`, `Command.strafe` już to przyjmują). Mała martwa strefa przy środku.
  Wychylenie do brzegu gałki (≥ ok. 90% promienia) = bieg (`run`). Puszczenie = stop, gałka znika.
  Promień ok. 60 px (do strojenia).
- **Rozglądanie:** palec na prawej połowie (poza przyciskami) — przesunięcie w poziomie obraca robota,
  w pionie unosi/opuszcza wzrok. Działa jak ruch myszy (`yawDelta`, `pitchDelta`), z własną czułością
  dobraną do palca.
- **Przyciski:** skok (duży, prawy dolny róg, kciukiem prawej ręki) — trzymanie jak Spacja;
  widok z góry (prawy górny róg) — jak `V`.
- **Wiele palców naraz:** każdy palec przy dotknięciu dostaje jedną rolę (gałka, rozglądanie, przycisk)
  i zachowuje ją do puszczenia. Działają jednocześnie: chodzenie lewym kciukiem i rozglądanie prawym.
- **Kiedy widać przyciski:** dopiero po pierwszym dotyku ekranu. iPad z klawiaturą i gładzikiem
  oraz komputer działają jak dziś. Napis startowy na ekranie dotykowym: „Dotknij, aby grać”
  (zamiast „Kliknij…” i listy klawiszy).
- **iPad pionowo:** iOS nie respektuje `orientation` z manifestu. Gra działa także pionowo
  (węższy widok, ten sam układ przycisków); bez komunikatu „obróć iPada”.
- **Bez skutków ubocznych gestów:** `touch-action: none`, brak zaznaczania tekstu i menu przy
  przytrzymaniu.
- **Architektura (zasady z `CLAUDE.md`):** sterowanie dotykiem to kolejne źródło komend w `src/input/`.
  Logika (gałka, rozglądanie, przypisanie palców) — czysta, bez DOM, testowana w Vitest.
  Część z DOM (zdarzenia, przyciski, rysowanie gałki) osobno. `Controls.takeCommand()` łączy klawiaturę,
  mysz i dotyk w jedną komendę. Symulacja bez zmian.

## Sprawdzenie

- `npm test` — nowe testy logiki dotyku (kierunek i siła gałki, martwa strefa, bieg na brzegu,
  rozglądanie, przypisanie palców, puszczenie palca).
- `npm run build` — build z manifestem i service workerem.
- Przeglądarka (chrome-devtools) z emulacją iPada i dotyku: zrzut ekranu z przyciskami,
  sprawdzenie chodzenia i rozglądania palcem; zrzut widoku na komputerze — bez zmian.
- Po wdrożeniu: adres `workers.dev` otwiera grę, manifest i service worker się ładują,
  gra działa offline po pierwszym wejściu.
- Prawdziwy iPad sprawdza właściciel (dodanie do ekranu początkowego, granie palcami).

## Dla wykonawcy (do ustalenia przy budowie)

- Dokładne liczby: promień gałki, martwa strefa, próg biegu, czułość rozglądania palcem,
  wielkość i wygląd przycisków (półprzezroczyste, styl gry).
- Wygląd ikony.
- Nazwy plików w `src/input/` (zgodnie z obecnym podziałem: logika bez DOM osobno od DOM).
- Aktualizacja `CLAUDE.md` (sekcja układu i komend: `npm run deploy`, nowe pliki w `src/input/`).
