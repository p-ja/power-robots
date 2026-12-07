# Ruch aut — projekt

Data: 2026-12-07. Faza 1 — kolejny krok po niszczeniu pojazdów
(`2026-12-07-niszczenie-pojazdow-design.md`).

## Cel

Auta i ciężarówki jeżdżą same po drogach planszy, jak w małym żywym mieście. Autor gry wyobraża
sobie ruch „ze sztuczną inteligencją”: pojazdy trzymają się prawego pasa, nie wjeżdżają w siebie,
ustępują pierwszeństwa przed rondem, a gdy na ich drodze jest robot — zwalniają i stają. Robot ma
czuć się wielki: ruch uliczny reaguje na niego, a on może go rozdeptać.

„Sztuczna inteligencja” to tu zestaw prostych reguł, które każdy pojazd sprawdza w każdym kroku
symulacji (tak robią ruch uliczny gry), a nie uczenie maszynowe.

## Ustalenia z rozmowy (decyzje użytkownika)

- Pojazdy jeżdżą autonomicznie: prawy pas, odstęp do poprzednika, pierwszeństwo na rondzie,
  zwalnianie i zatrzymanie przed robotem.
- Zniszczony pojazd przestaje jechać (już działa: wrak stoi).
- Respawn w miejscu startu, gdy robota nie ma w pobliżu (już działa; dochodzi warunek wolnego pasa).
- **Brzeg planszy (wariant A):** pojazd, który dojedzie do brzegu, znika, a na innej drodze wjeżdża
  od brzegu. Liczba pojazdów na planszy jest stała.
- Zatwierdzony projekt poniżej (odpowiedź „zgadza się”).

## Czego nie robimy

- Wyprzedzania, zmiany pasa, omijania przeszkód poza pasem — przed przeszkodą pojazd staje i czeka.
- Wyjeżdżania aut z parkingów — auta zaparkowane stoją.
- Zderzeń pojazdów ze sobą (reguły mają do nich nie dopuszczać; nie ma niszczenia od zderzenia).
- Blokowania robota przez pojazdy — robot dalej przez nie przechodzi i je niszczy.
- Świateł, przejść dla pieszych, ludzi, klaksonów, kręcących się kół.

## Podejścia

- **1. Sieć pasów + reguły prędkości (wybrane).** Z danych dróg liczona jest sieć pasów; pojazd ma
  miejsce na pasie i prędkość, a reguły decydują tylko o prędkości. Trasy są stałe (oś pasa),
  „inteligencja” to hamowanie, czekanie i wybór zjazdu. Przewidywalne, testowalne, deterministyczne.
- **2. Swobodne sterowanie (odrzucone).** Pojazd skręca kierownicą i omija przeszkody. Dużo trudniejsze,
  pojazdy zjeżdżałyby z drogi, zachowanie chaotyczne.
- **3. Rozkład jazdy bez reakcji (odrzucone).** Nie spełnia życzenia, by pojazdy reagowały na robota
  i na siebie.

## Jak to działa

**Sieć pasów (`src/sim/`, liczona z danych planszy — nowa plansza dostaje ruch bez dodatkowych danych):**
- Każda droga (`paths` rodzaju `road`) daje dwa pasy, po jednym w każdą stronę, przesunięte o ¼
  szerokości drogi w prawo od kierunku jazdy (ruch prawostronny; przy drodze 10 m — 2,5 m).
- Rondo daje jeden pas w kółko, w połowie jezdni ronda (przy board1 promień 33 m), w kierunku,
  w którym jedzie auto stojące dziś na rondzie (przeciwnie do wskazówek zegara na rysunku).
- Koniec drogi przy rondzie: pas dojazdowy łączy się z pasem ronda krótkim łącznikiem kawałek dalej
  w kierunku jazdy; zjazd odchodzi z ronda kawałek przed drogą.
- Koniec drogi na brzegu planszy: pas „od brzegu” to wjazd, pas „do brzegu” to wyjazd.
- Inny koniec drogi (ślepy, przy board1: drogi kończące się w parkingach): pas zawraca łukiem na
  drugi pas tej samej drogi.

**Kto jeździ:** pojazd, który na starcie stoi na pasie zgodnie z jego kierunkiem (dziś 3 auta
i 4 ciężarówki). Pozostałe (zaparkowane) stoją.

**Reguły (każdy krok, decyzje o liczbach — wykonawcy, poniżej wartości wyjściowe):**
- Prędkość docelowa: auto ok. 10 m/s, ciężarówka ok. 8 m/s; na rondzie i łącznikach ok. 6 m/s, na
  zawracaniu ok. 3 m/s. Przed wolniejszym odcinkiem pojazd hamuje wcześniej.
- Przeszkody na drodze przed pojazdem (na jego trasie, w zasięgu ok. 40 m): inny pojazd (cały albo
  wrak, póki wrak jest widoczny), robot (gdy jego koło zachodzi na pas), linia ustąpienia
  pierwszeństwa. Pojazd hamuje płynnie tak, by stanąć kilka metrów przed przeszkodą, i rusza, gdy zniknie.
- Pierwszeństwo: pojazd przed wjazdem na rondo czeka, jeśli po rondzie nadjeżdża ktoś blisko miejsca
  wjazdu.
- Zjazd z ronda: losowy, ale powtarzalny (losowanie z ziarna w stanie symulacji — ta sama gra daje
  ten sam przebieg, potrzebne pod PvP); nigdy na drogę, z której pojazd przyjechał.
- Brzeg: pojazd na końcu pasa wyjazdu znika i wjeżdża od brzegu na innej drodze, gdy wjazd jest wolny
  (do tego czasu jest niewidoczny i czeka).
- Wrak blokuje pas, dopóki nie zniknie (7 s); pojazdy za nim stoją w korku.
- Respawn jeżdżącego pojazdu: w miejscu i kierunku startu, z prędkością 0, gdy robot jest dalej
  niż 30 m i miejsce startu nie jest zajęte przez inny pojazd.

**Stan:** pojazd w symulacji ma teraz bieżącą pozycję i obrót (nadepnięcie, wrak i render korzystają
z nich, a nie z miejsca startu) oraz — jeśli jeździ — pas, miejsce na pasie, prędkość i plan trasy.

**Render:** model pojazdu stoi w pozycji ze stanu, interpolowanej między krokami symulacji (jak robot).
Kierunek liczony z punktów przedniej i tylnej osi na trasie, więc pojazd skręca płynnie, także na
łączeniach pasów.

## Decyzje agenta (do sprawdzenia przy czytaniu)

- Zawracanie na ślepym końcu to łuk o promieniu ¼ szerokości drogi — duży pojazd „zamiata” przy tym
  bokiem po parkingu. W zabawkowej grafice to wystarczy.
- Pojazd na rondzie na starcie gry nie ma „drogi, z której przyjechał” — może zjechać gdziekolwiek.
- Wszyscy jeżdżący startują z prędkością 0 i rozpędzają się.
- Robot stojący obok drogi (jego koło nie zachodzi na pas) nie zatrzymuje ruchu.

## Dla wykonawcy

- Testy symulacji: sieć pasów board1 jest spójna (każdy pas ma następnika albo kończy się na brzegu,
  łączenia bez przerw, rondo zamknięte); 7 pojazdów jeździ, zaparkowane stoją; pojazd na pustej
  drodze rozpędza się; przez kilka minut symulacji żadne dwa całe pojazdy nie nachodzą na siebie;
  pojazd staje przed robotem (bez dotknięcia) i rusza, gdy robot odejdzie; staje za wrakiem;
  czeka przed rondem, gdy ktoś nadjeżdża; nie zjeżdża na drogę, z której przyjechał; wyjeżdża za
  brzeg i wraca inną drogą; nadepnięcie liczy się w bieżącym miejscu pojazdu; dwa przebiegi dają
  identyczny wynik.
- Sprawdzenie wizualne: widok z góry z jadącymi pojazdami; FPP — auto hamuje przed robotem;
  korek za wrakiem; zawracanie na parkingu.
