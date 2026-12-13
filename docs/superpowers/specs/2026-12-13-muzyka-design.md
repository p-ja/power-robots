# Muzyka w tle — projekt

Status: zaakceptowany 2026-12-13. Rozmiar: mała zmiana.

## Cel

Walka ma brzmieć bojowo i motywująco. Każda walka dostaje inny utwór niż poprzednia.
Poza zakresem: efekty dźwiękowe (SFX), muzyka zależna od przebiegu walki, suwak głośności.

## Ustalone z autorem

- 3 utwory, bez słów, dosyć szybkie, bojowe, **nie pirackie**, najwyżej 2 minuty każdy.
- „Brzdęki” = metaliczna perkusja i wybuchy na pierwszym planie, pod nimi krótkie riffy gitary.
- Losowa kolejność, ale nigdy ten sam utwór w dwóch kolejnych walkach.
- Ponowna próba po przegranej to nowa walka.
- Utwory są zapętlone.
- Generowane raz przez API ElevenLabs i dołączone do gry jako pliki. Klucz zostaje w `.env` (poza repo).
- Klawisz wyciszenia muzyki.

## Podejścia

1. **Web Audio, pętla między dwoma punktami (wybrane).** Przejście bez przerwy. Koszt: rozpakowany
   utwór zajmuje ok. 45 MB pamięci, więc w pamięci jest tylko bieżący utwór.
2. **`<audio loop>`.** Najmniej kodu i pamięci, ale w MP3 słychać krótką przerwę przy każdym zapętleniu,
   a na iPadzie nie da się sterować głośnością (brak płynnego ściszania).
3. **Generowanie w trakcie gry.** Odrzucone: klucz byłby publiczny, gra nie działałaby offline, każda walka by kosztowała.

## Zachowanie

- Muzyka rusza po pierwszym kliknięciu, klawiszu lub dotknięciu (wymóg przeglądarek).
- Wygrana albo przegrana: utwór cichnie w ok. 1,5 s. Nowa walka: startuje następny utwór.
- Ukryta karta lub zminimalizowana gra: muzyka staje, po powrocie gra dalej.
- `M` włącza i wyłącza muzykę; na ekranie dotykowym przycisk obok przycisku widoku (iPad nie ma klawiatury).
- Przeglądarka pamięta wyciszenie (`power-robots.muted`) i ostatni utwór (`power-robots.track`), więc po ponownym
  otwarciu gry utwór też się nie powtarza.
- Błąd wczytania utworu: gra działa dalej bez muzyki.

## Utwory

| Plik | Charakter |
| --- | --- |
| `foundry.mp3` | fabryka robotów: młoty, blacha, ciężki równy rytm, ok. 140 BPM |
| `breaker.mp3` | szybkie łamane bębny, łańcuchy, krótkie ostre riffy, ok. 165 BPM |
| `titans.mp3` | wielkie bębny i wybuchy, niski riff gitary, ok. 150 BPM |

Prompty proszą o stałe tempo i brak wstępu oraz zakończenia. Wycinamy pełną liczbę taktów i łączymy koniec
z początkiem krótkim przenikaniem. Plik ma mały zapas dźwięku przed i za pętlą, więc cisza dodawana przez MP3
nie trafia do pętli. Głośność utworów jest wyrównana. MP3 128 kb/s: najwyżej ok. 2 MB na utwór.

## Budowa

- `scripts/generate-music.mjs` (`npm run music`) — prompty, wywołanie API, szukanie pętli, obróbka `ffmpeg`. Uruchamiany ręcznie.
- `src/audio/tracks/*.mp3` — gotowe utwory; `src/audio/tracks.ts` — lista; punkty pętli w `loops.json`.
- `src/audio/playlist.ts` — wybór następnego utworu, czysta funkcja z testami.
- `src/audio/music.ts` — odtwarzanie (Web Audio): start, ściszenie, pauza, wyciszenie.
- `src/main.ts` — nowa walka → następny utwór, koniec walki → ściszenie. `src/sim/` bez zmian.
- `vite.config.ts` — `mp3` w plikach offline. Gra do pobrania rośnie o najwyżej ok. 6 MB.

## Sprawdzenie

- Testy wyboru utworu: brak powtórki, każdy utwór może wypaść, nieznany zapisany utwór nie psuje wyboru.
- W przeglądarce: start po kliknięciu, zmiana utworu po wygranej i przegranej, `M`, przycisk dotykowy, offline w buildzie.
- Pętla: pomiar skoku i głośności na złączu. **Brzmienie ocenia autor, przed wypchnięciem na `main`** (push = publikacja).
