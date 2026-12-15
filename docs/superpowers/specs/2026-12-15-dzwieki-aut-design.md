# Dźwięki aut — projekt

Status: zaakceptowany 2026-12-15. Rozmiar: mała zmiana.

## Cel

Słychać ruch na ulicach: im bliżej auto, tym głośniej, z właściwej strony i ze zmianą tonu przy zbliżaniu
i oddalaniu (efekt Dopplera). Auto zmuszone do stania trąbi. Poza zakresem: dźwięki robota, ciosów, wybuchów,
przeciwników, suwak głośności.

## Podejścia

1. **Nagrania z ElevenLabs, wygenerowane raz i dołączone do gry (wybrane).** Brzmią jak prawdziwe auta, działają offline.
2. **Dźwięki liczone w kodzie.** Bez plików, ale silnik brzmi jak brzęczenie.

## Zachowanie

- Silnik słychać z pojazdu, który jeździ albo stoi w ruchu. Zaparkowane, zniszczone, trzymane i rzucone milczą.
- Szybsza jazda = wyższy ton i głośniej.
- Doppler jest wzmocniony: przy 8–10 m/s prawdziwa zmiana tonu to ok. 3%, czyli prawie nic. Liczy się też ruch robota.
- Pojazd, który stoi ponad 2 s (robot, przeciwnik, wrak, korek), trąbi krótko, potem znowu co losowe 2–7 s.
  Pierwsze trąbnięcie ma losowe opóźnienie, żeby cały korek nie zatrąbił naraz. Krótkie ustąpienie na rondzie nie wywołuje klaksonu.
- 4 rodzaje klaksonów dla aut, 2 niższe dla ciężarówek. Pojazd ma swój klakson; przydział zmienia się przy każdym uruchomieniu gry.
- Słuchamy z głowy robota, także w widoku z góry (kamera jest tam 500 m nad planszą).
- Helikopter (dodany 2026-12-15): stały dźwięk wirnika, też z odległością, stroną i Dopplerem. Leci do 36 m/s, więc Doppler
  wzmacniamy mu słabiej (1,5×; auta 3,5×).
- `M` i przycisk na ekranie dotykowym wyciszają wszystko: muzykę i auta. Ukryta karta też.
- Po wygranej i przegranej muzyka cichnie, a auta słychać dalej.
- Muzyka jest o połowę cichsza niż dotąd, żeby nie zagłuszała aut.
- Błąd wczytania pliku: gra działa dalej, brakuje tylko tego dźwięku.

## Budowa

- `scripts/generate-sounds.mjs` (`npm run sounds`) — prompty, API, obróbka `ffmpeg`. Uruchamiany ręcznie.
- `src/audio/effects/*.mp3` (mono), punkty pętli silników w `effects.json`, lista w `effects.ts`.
- `src/audio/traffic.ts` — reguły bez Web Audio, z testami: kto brzmi, ton, Doppler, kiedy trąbić.
- `src/audio/trafficSound.ts` — Web Audio: silnik i klakson każdego jeżdżącego pojazdu przez `PannerNode`
  (bez HRTF, żeby nie obciążać iPada).
- `src/audio/helicopterSound.ts` — wirnik; `src/audio/spatial.ts` — wspólne części dźwięków z miejscem na planszy.
- `Music` udostępnia swój `AudioContext`, więc jedno wyciszenie obejmuje wszystko.
- `src/sim/` bez zmian. Losowość klaksonów to tylko dźwięk, więc nie trafia do stanu symulacji.

## Sprawdzenie

- Testy reguł i tego, co trafia do Web Audio.
- Symulacja: w zwykłym ruchu klaksony są rzadkie, przy robocie na drodze regularne.
- W przeglądarce: dźwięk rusza po kliknięciu, `M` wycisza, brak błędów.
- **Brzmienie ocenia autor, przed wypchnięciem na `main`** (push = publikacja).
