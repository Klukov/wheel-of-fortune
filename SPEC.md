# Wheel of Shit

Samodzielna gra przeglądarkowa. Plik `index.html` znajduje się w katalogu głównym repozytorium. Wszystkie grafiki są w `assets/`. Interfejs jest po angielsku. Domyślnie działa w trybie ciemnym, z możliwością przełączenia na jasny.

## Przebieg gry

1. Wpisz lub wklej uczestników w pole `Shit list`. Domyślna kolejność to Piotr, Paweł, Krzyś, Sebastian, Adrian, Jacek, Krzysztof, Artur, Monika i Mateusz.
2. Klikaj przepychaczkę, przycisk `Pump` lub naciskaj spację. Jedno pompnięcie dodaje od 4,00 do 6,00 l z krokiem 0,01 l. Nadmiar wody się przelewa. Wskaźnik pokazuje litry z dwoma miejscami po przecinku.
3. Uruchom losowanie przyciskiem `Spin` lub klawiszem Enter. Możesz też losować bez pompowania. Gra zużywa wodę przy starcie i blokuje edycję, pompowanie oraz kolejne losowanie do końca obrotu.
4. Po spłukaniu zwycięzca pojawia się na listku papieru. Napis zawija się bez przewijania i pozostaje widoczny do kolejnego losowania lub zmiany listy. Zwycięzca nadal bierze udział w grze i może wygrać ponownie.

Podczas pisania na liście spacja i Enter służą do edycji tekstu. Przytrzymanie klawisza nie powtarza akcji. Gra działa bez dźwięku. Systemowe ograniczenie ruchu pomija animację bez wpływu na wynik.

## Woda

W `script.js` funkcja `Tank.drainRate` liczy chwilowy odpływ w litrach na sekundę. Napełnienie `p` jest ułamkiem od 0 do 1.

| Parametr | Wartość | Efekt |
| --- | --- | --- |
| `capacity` | 100,00 l | Maksymalny poziom |
| `baseHalfLife` | 3,2 s | Czas spadku poziomu o połowę przy samym podstawowym odpływie |
| `lowLevel` | 10 l | Do tego poziomu działa tylko podstawowy odpływ |
| `C` | 0,5 | Podstawa między 0 a 1 pozwala uzyskać rosnący odpływ przy dodatnim `D` |
| `D` | 4 | Większa wartość przesuwa dodatkowy odpływ bliżej pełnego zbiornika |
| `extraAtFull` | 82 l/s | Dodatkowy odpływ przy pełnym zbiorniku, dobrany dla 20 pompnięć na sekundę |

Dla objętości `V` podstawowy odpływ jest proporcjonalny do ilości wody. Powyżej 10 l dochodzi składnik wykładniczy. Skalujemy go tak, aby płynnie rósł od zera przy progu do `extraAtFull` przy pełnym zbiorniku.

```text
p = V / capacity
p₀ = lowLevel / capacity
f(p) = C^(D / p)
base = ln(2) × V / baseHalfLife
V ≤ lowLevel   → odpływ = base
V > lowLevel   → odpływ = base + extraAtFull × (f(p) − f(p₀)) / (f(1) − f(p₀))
```

Przy 50 l chwilowo ubywa 15,96 l/s, przy 80 l już 58,33 l/s, a przy 100 l aż 103,66 l/s. Po sekundzie bez pompowania ze 100 l pozostaje 54,83 l. Przy 5 l po 3,2 s pozostaje 2,50 l.

Po każdym pompnięciu zapamiętujemy poziom i czas. `Tank.level` wylicza ubytek od tego momentu metodą Rungego–Kutty czwartego rzędu z krokiem do 0,05 s. Przy szybkim odpływie krok skraca się tak, by ubytek nie przekraczał 1 l na krok. Poniżej progu stosuje bezpośrednio `V(t) = V₀ × 2^(−t / baseHalfLife)`. Częstotliwość odświeżania ekranu nie zmienia wyniku. Poziom poniżej 0,005 l liczymy jako zero.

Przyjmujemy maksymalne tempo gracza 20 pompnięć na sekundę. Gra zlicza każde pompnięcie. Przy tym tempie pełny zbiornik traci około 4,88 l między kliknięciami. Przy równych porcjach po 5 l napełnienie od zera trwa 2,2 s. Przy 19 pompnięciach na sekundę poziom stabilizuje się na 99,02 l tuż po pompnięciu, a przy 15 na 90,44 l. Losowe porcje od 4 do 6 l pozwalają czasem osiągnąć 100 l także przy wolniejszym tempie.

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
