# Polityka prywatności rozszerzenia Background Play

Wersja 1.0.0 · [English](../PRIVACY.md)

Dzięki Background Play możesz nadal słuchać nagrania lub filmu po zmianie karty lub okna. Rozszerzenie może też przejść do następnej lekcji po zakończeniu odtwarzania. Obie funkcje są domyślnie wyłączone. **Rozszerzenie nie wysyła twórcy telemetrii ani żadnych innych danych.** Nie zawiera narzędzi analitycznych ani reklam i nie wykonuje kodu pobieranego z sieci. Przeglądarka może synchronizować ustawienia za pośrednictwem Twojego konta.

## Z jakich danych korzysta rozszerzenie

- **Adresy witryn.** Gdy korzystasz z ikony na pasku narzędzi lub skrótu klawiszowego, tymczasowy dostęp do aktywnej karty pozwala rozpoznać witrynę. Do dopasowania reguły służą protokół, nazwa hosta i port strony lub osadzonego odtwarzacza. Rozszerzenie nie zapisuje historii przeglądania ani ścieżek i parametrów zapytania w adresach witryn.
- **Odtwarzanie i działania użytkownika.** W wybranych witrynach rozszerzenie przekazuje skryptom strony informację, że strona jest widoczna i aktywna. Wykrywa pauzy i koniec odtwarzania. Aby rozpoznać celowe wstrzymanie odtwarzania, zapamiętuje czas ostatniego naciśnięcia klawisza, kliknięcia lub dotknięcia ekranu. Nie zapisuje, który klawisz naciśnięto, ani nie rejestruje wpisywanego tekstu, dźwięku czy wideo.
- **Elementy strony.** Funkcja **Kolejna lekcja** sprawdza etykiety i atrybuty przycisków oraz linków. Może kliknąć pasujący element. Funkcja **Wskaż „Dalej”** wyróżnia element pod kursorem i pokazuje jego selektor CSS. Selektor może zawierać identyfikator lub etykietę ze strony. Przed zapisaniem sprawdź, czy nie zawiera danych osobowych. Witryna może wykryć narzędzie wyboru i jak zwykle reagować na odtwarzanie lub przejście do kolejnej strony.

## Co przechowuje przeglądarka

**Ustawienia** obejmują wartości domyślne, adresy witryn i odtwarzaczy, stan funkcji, opóźnienia, limity przejść i selektory. Pozostają w pamięci rozszerzenia (`storage.sync`) do czasu zmiany lub usunięcia. Jeśli włączysz synchronizację rozszerzeń, dostawca przeglądarki może przekazywać ustawienia między urządzeniami zgodnie z preferencjami synchronizacji konta. Rozszerzenie nie ma własnego serwera ani osobnego konta.

**Dane sesji** obejmują kopię aktywnych reguł, tymczasowe identyfikatory kart, ramek i dokumentów, adres bieżącej witryny, liczbę odtwarzaczy, ostrzeżenia, czas ostatniej interakcji i wznowienia, oczekujące działania oraz liczniki przejść. Na ich podstawie rozszerzenie pokazuje stan na pasku narzędzi, koordynuje odtwarzanie w ramkach i ogranicza powiadomienia o braku przycisku „Dalej” do jednego na pięć minut w danej karcie. Zamknięcie karty usuwa dane o jej stanie. Ponowne uruchomienie przeglądarki czyści pamięć sesji. Dane sesji nie podlegają synchronizacji.

## Jak zarządzać danymi

- Wybierz witryny za pomocą ikony na pasku narzędzi. Adresy osadzonych odtwarzaczy dodaj w sekcji **Ustawienia**. W razie potrzeby przeglądarka poprosi o zgodę na dostęp. Opcjonalny tryb **Wszystkie witryny** wymaga dostępu do witryn HTTP i HTTPS. Aby wykluczyć witrynę w tym trybie, wyłącz ją na pasku narzędzi i zachowaj wyłączoną regułę.
- W sekcji **Ustawienia** możesz przeglądać, edytować i usuwać reguły. Pamiętaj o zapisaniu zmian. Opcja **Eksportuj JSON** pobiera kopię ustawień. Pobrane kopie usuń osobno. Opcja **Importuj JSON** odczytuje wybrany plik na Twoim urządzeniu i zastępuje dotychczasowe ustawienia dopiero po zapisaniu zmian.
- Synchronizację możesz zmienić w ustawieniach profilu przeglądarki. Dostęp do witryn cofnij osobno w ustawieniach rozszerzeń. W przeglądarce Microsoft Edge wybierz **Rozszerzenia → Zarządzaj rozszerzeniami → Background Play → Szczegóły**.

## Ograniczone wykorzystanie danych i kontakt

Zgodnie z [wymogami Chrome Web Store dotyczącymi ograniczonego wykorzystania danych](https://developer.chrome.com/docs/webstore/program-policies/limited-use) Background Play korzysta z danych z interfejsów API przeglądarki wyłącznie do opisanych tu funkcji odtwarzania. Rozszerzenie nie sprzedaje danych, nie udostępnia ich innym osobom do wglądu i nie używa ich do profilowania ani oceny zdolności kredytowej.

Pytania dotyczące prywatności można zgłaszać w [GitHub Issues](https://github.com/jomardyan/Background-Play-extension/issues). Zgłoszenia są publiczne. Nie dołączaj prywatnych adresów URL, danych konta ani plików ustawień.
