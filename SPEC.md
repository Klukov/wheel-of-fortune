# Wheel of Shit

Samodzielna gra przeglądarkowa. Plik `index.html` znajduje się w katalogu głównym repozytorium. Wszystkie grafiki są w `assets/`. Interfejs jest po angielsku. Domyślnie działa w trybie ciemnym, z możliwością przełączenia na jasny.

Przy każdym załadowaniu strony gra losuje scenerię z równą szansą dla każdej dostępnej opcji. Okrągłe przyciski w prawym górnym rogu przełączają między kanałem (`1`, Sewer) a łazienką (`2`, Bathroom). Zmiana scenerii zachowuje tryb jasny lub ciemny, listę, poziom wody, trwający obrót i wynik. Gra nie zapisuje wyboru scenerii.

## Przebieg gry

1. Wpisz lub wklej uczestników w pole `Shit list`. Domyślna kolejność to Piotr, Paweł, Krzyś, Sebastian, Adrian, Jacek, Krzysztof, Artur, Monika i Mateusz.
2. Klikaj przepychaczkę, przycisk `Pump` lub naciskaj spację. Jedno pompnięcie dodaje od 4,00 do 6,00 l z krokiem 0,01 l. Nadmiar wody się przelewa. Wskaźnik pokazuje litry z dwoma miejscami po przecinku.
3. Uruchom losowanie przyciskiem `Spin` lub klawiszem Enter. Możesz też losować bez pompowania. Gra zużywa wodę przy starcie i blokuje edycję, pompowanie oraz kolejne losowanie do końca obrotu.
4. Po spłukaniu zwycięzca pojawia się na listku papieru. Napis zawija się bez przewijania i pozostaje widoczny do kolejnego losowania lub zmiany listy. Zwycięzca nadal bierze udział w grze i może wygrać ponownie.

Podczas pisania na liście spacja i Enter służą do edycji tekstu. Przytrzymanie klawisza nie powtarza akcji. Gra działa bez dźwięku. Systemowe ograniczenie ruchu pomija animację bez wpływu na wynik.

## Woda

Powyżej 1 l wyciek rośnie liniowo z ilością wody. Ostatni litr wypływa w 1,90 s ze stałą prędkością około 0,53 l/s. Po opróżnieniu zbiornika wyciek ustaje.

| Parametr w `Tank` | Wartość | Znaczenie |
| --- | --- | --- |
| `capacity` | 100,00 l | Maksymalny poziom |
| `minStroke`, `maxStroke` | 4,00–6,00 l | Zakres porcji, średnio 5,00 l |
| `targetPace` | 10 pompnięć/s | Tempo odniesienia. Gra zlicza każde pompnięcie. |
| `targetLevel` | 95,00 l | Docelowa średnia w czasie przy tempie odniesienia |
| `constantDrainBelow` | 1,00 l | Próg, poniżej którego wyciek pozostaje stały |

Przy 10 pompnięciach na sekundę średni dopływ wynosi 50 l/s. Przy 95 l w zbiorniku `Tank.drainRate` daje taki sam odpływ. Powyżej progu każde dodatkowe pompnięcie na sekundę podnosi średni poziom o 9,50 l, dopóki woda się nie przelewa.

```text
k = targetPace × średnia porcja / targetLevel = 50/95 s⁻¹
V > 1 l       → odpływ = k × V
0 < V ≤ 1 l   → odpływ = k × 1 l
V = 0         → odpływ = 0
```

Funkcja `Tank.level` liczy spadek objętości od ostatniego pompnięcia. Powyżej progu stosuje wzór `V(t) = V₀ × exp(−k × t)`. Po osiągnięciu progu odejmuje stałą ilość wody na sekundę. Oblicza dokładny moment przejścia między tymi fazami, więc wynik jest niezależny od częstotliwości odświeżania ekranu. Poziom poniżej 0,005 l liczymy jako zero.

Przy równym tempie i porcjach po 5 l poziom po ustabilizowaniu oscyluje wokół podanych średnich.

| Pompnięcia/s | Tuż przed pompnięciem | Średnia w czasie | Tuż po pompnięciu |
| ---: | ---: | ---: | ---: |
| 2 | 16,61 l | 19,00 l | 21,61 l |
| 5 | 45,04 l | 47,50 l | 50,04 l |
| 7 | 64,03 l | 66,50 l | 69,03 l |
| 8 | 73,53 l | 76,00 l | 78,53 l |
| 9 | 83,02 l | 85,50 l | 88,02 l |
| 10 | 92,52 l | 95,00 l | 97,52 l |

Przy losowych porcjach można osiągnąć 100 l. Przelewanie obniża nieco średnią przy najszybszym pompowaniu. Po sekundzie przerwy ze 100 l pozostaje 59,08 l. Pełny zbiornik opróżnia się w około 10,65 s.

## Losowanie

Każdy niepusty wiersz jest osobnym losem. Dla `n` wpisów mechanizm wybiera niezależny równomierny indeks bazowy i przesuwa go o liczbę setnych litra.

```text
base = uniformInt(n)
offset = round(V × 100) % n
winner = (base + offset) % n
```

Losowanie porcji wody, indeksu bazowego i tasowanie korzystają z `crypto.getRandomValues()`. Funkcja `uniformInt` odrzuca końcówkę zakresu uint32, której nie można podzielić na równe grupy. Dla każdego ustalonego poziomu przesunięcie tylko przestawia indeksy, więc każdemu wierszowi nadal odpowiada szansa 1/n.

Wynik jest znany przed rozpoczęciem ruchu. Dla `p = V / capacity` czas wynosi `1 + 9p` sekund. Do `floor(2p + 10p²)` pełnych obrotów dochodzi odcinek kończący się w polu zwycięzcy pod nieruchomym wskaźnikiem. Długość końcówki zależy od poprzedniego położenia. Spłukanie mieści się w czasie obrotu.

## Edytor i przechowywanie danych

- Jeden wiersz to jeden wpis. Puste linie pozostają w edytorze, lecz nie biorą udziału w losowaniu. Po przekroczeniu 12 wierszy edytor można przewijać. Zaznaczenie całości i wklejenie tekstu zastępuje listę.
- `Clean Teams paste` usuwa typowe etykiety, wypunktowania, daty i godziny PL/EN na żądanie. Nieznane linie można poprawić ręcznie. `Undo` cofa ostatnią taką operację, przesunięcie lub tasowanie. `Alt+↑` i `Alt+↓` przesuwają bieżący wiersz lub zaznaczony blok.
- Pusta lista, ponad 100 wpisów albo wpis dłuższy niż 80 znaków blokują start. Edytor pozostawia wklejony tekst do poprawienia.
- Przeglądarka zachowuje lokalnie tekst i motyw. Przy pierwszym otwarciu po aktualizacji tylko dokładna kopia poprzedniej listy przykładowej jest zastępowana nową. Własne wpisy i pusta lista pozostają bez zmian. Po przeładowaniu zbiornik jest pusty. Brak dostępu do pamięci lokalnej nie blokuje gry.

## Analityka

Umami rejestruje `wheelOfShit-page-open` raz po załadowaniu strony oraz `wheelOfShit-button-spin` po każdym kliknięciu `Spin` lub `Spin again`. Skrót Enter uruchamia losowanie bez rejestrowania kliknięcia. Zdarzenia nie zawierają listy osób ani wyniku.
