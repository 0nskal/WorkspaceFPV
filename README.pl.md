<p align="center">
  <img src="docs/icon.png" width="112" height="112" alt="WorkspaceFPV">
</p>

<h1 align="center">WorkspaceFPV</h1>

<p align="center">
  <b>Darmowy konfigurator Betaflight z asystentem AI.</b><br>
  Czyta quada przez USB, pokazuje prostym językiem, co jest nie tak, i naprawia po Twoim potwierdzeniu. Działa na Windowsie oraz w Chrome i Edge.
</p>

<p align="center">
  <a href="https://github.com/0nskal/WorkspaceFPV/releases/latest/download/WorkspaceFPV-Setup.exe"><b>Pobierz na Windows</b></a>
  &nbsp;·&nbsp;
  <a href="https://workspacefpv.pages.dev/app/?demo=1"><b>Demo (bez drona)</b></a>
  &nbsp;·&nbsp;
  <a href="https://workspacefpv.pages.dev/app/">Otwórz w przeglądarce</a>
  &nbsp;·&nbsp;
  <a href="https://workspacefpv.pages.dev">Strona</a>
</p>

<p align="center">
  <img src="docs/screenshots/home.png" alt="Ekran główny WorkspaceFPV: quad z danymi na żywo przy każdej części i znalezione problemy z przyciskami Napraw" width="880">
</p>

<p align="center"><a href="README.md">English</a> · <b>Polski</b> · <a href="CHANGELOG.md">Historia zmian</a> · <a href="https://github.com/0nskal/WorkspaceFPV/issues">Zgłoś błąd</a></p>

**WorkspaceFPV 1.4.0** · [Opis wydania](https://github.com/0nskal/WorkspaceFPV/releases/tag/v1.4.0)

> Wcześniej **Rotorlab**. Instalacje Rotorlab 0.2.0 zaktualizują się do WorkspaceFPV z **Ustawienia → Aktualizacje** i zachowają ustawienia.

## Ostatnia aktualizacja · 1.4.0

- Rysunki, które tłumaczą ustawienia w Zasilaniu, Trybach, Konfiguracji, Portach, Strojeniu PID, Failsafe i ELRS i zmieniają się razem z wpisywanymi wartościami.
- Autotune z prowadzonym testem chirp: aplikacja przygotowuje drona, przypisuje przełącznik CHIRP i po teście przywraca ustawienia.
- Prostsza zakładka Autotune: cztery kroki, lista bezpieczeństwa i prosty werdykt dla każdej osi.

[Wszystkie zmiany](CHANGELOG.md)

## Co robi

|  |  |
| --- | --- |
| **Diagnoza w minutę** | Po połączeniu czyta całą konfigurację przez MSP i sprawdza ją regułami (protokół ESC, bidirectional DShot, napięcie na celę, flagi blokady uzbrojenia). Problemy widać na rysunku drona, opisane prostymi słowami, z przyciskiem **Napraw**, który zmienia ustawienie za Ciebie, po kopii zapasowej i potwierdzeniu. |
| **Dwa tryby** | Tryb *podstawowy* pokazuje tylko to, co potrzebne, żeby dron poleciał, a żarówka przy każdym ustawieniu je tłumaczy. Tryb *ekspert* daje wszystkie zakładki i opcje, jak Betaflight Configurator. Przełącznik na górnym pasku. |
| **Wszystkie zakładki Betaflight** | Setup, Porty, Konfiguracja, Zasilanie, Odbiornik, Tryby, Strojenie PID, Silniki, OSD, GPS, Czujniki, Failsafe, Blackbox i CLI. Czytane przy połączeniu, zapisywane przez MSP. |
| **Asystent AI** | Odpowiada w kilku zdaniach, proponuje komendy CLI i przenosi do pola, o które chodzi. Przyciskiem z nożyczkami zaznaczasz prostokątem dowolny fragment okna i pytasz dokładnie o niego. |
| **Autotune PID z logu** | Otwórz `.bbl` albo CSV: widmo gyro, step response z overshootem, PID obecne i sugerowane, jedno kliknięcie przenosi je dalej. |
| **Informacje o ESC i ELRS** | Firmware i ustawienia każdego ESC przez 4-way (tylko odczyt), wersja odbiornika ELRS przez CRSF, checklista aktualizacji. |
| **Tryb demo** | Symulowany kontroler lotu, żeby przeklikać każdą zakładkę bez drona. |

## Zrzuty ekranu

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/radio.png" alt="Radio: drążki poruszające się razem z aparaturą, test kierunków, przełączniki i tryby lotu"><br><sub><b>Radio.</b> Ruszasz drążkami, rysunek idzie za nimi. Sprawdzisz, który AUX to który przełącznik.</sub></td>
    <td width="50%"><img src="docs/screenshots/osd.png" alt="Układ OSD na obrazie z kamery, elementy przeciągane myszą"><br><sub><b>OSD.</b> Elementy przeciągasz po prawdziwym obrazie z kamery, w proporcjach Twojego systemu wideo.</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/tuning.png" alt="Strojenie PID: rysunki pokazujące działanie P, I, D i F nad tabelą PID"><br><sub><b>Strojenie PID.</b> Rysunki pokazują, co robią P, I, D i F, zanim zmienisz liczby. Rates z krzywymi na żywo, filtry.</sub></td>
    <td width="50%"><img src="docs/screenshots/modes.png" alt="Tryby: rendery Angle, Horizon, Acro i Turtle nad zakresami przełączników"><br><sub><b>Tryby.</b> Jak lata się w każdym trybie, obok zakresu przełącznika, który go włącza.</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/power.png" alt="Zasilanie: pasek napięcia celi z progami ostrzeżeń i render baterii"><br><sub><b>Zasilanie.</b> Napięcie celi na tle ustawionych progów ostrzeżenia i minimum.</sub></td>
    <td width="50%"><img src="docs/screenshots/config.png" alt="Konfiguracja: rendery śmigieł do środka i na zewnątrz oraz schemat kąta uzbrajania"><br><sub><b>Konfiguracja.</b> Śmigła do środka albo na zewnątrz na renderze, kąt uzbrajania na schemacie.</sub></td>
  </tr>
</table>

## Asystent AI: wybierz dostawcę

Wybierasz w **Ustawienia → Asystent AI**. Nie musisz płacić za Anthropic API, a bez żadnego dostawcy działają same reguły.

| Dostawca | Koszt | Uwagi |
| --- | --- | --- |
| **Claude Code** (aplikacja desktopowa) | Limity Twojego planu | Korzysta z Claude Code, który masz zainstalowany i zalogowany. Bez klucza w aplikacji. Działa bez narzędzi w pustym folderze tymczasowym. |
| **Google Gemini** | Darmowy poziom | Klucz z [aistudio.google.com/apikey](https://aistudio.google.com/apikey). Obowiązują limity zapytań, a Google może używać promptów z darmowego poziomu do ulepszania swoich produktów. |
| **Ollama** (model lokalny) | Za darmo, offline | Np. `qwen3:8b` albo `llama3.1:8b`. W przeglądarce ustaw `OLLAMA_ORIGINS` dla tej strony (Ustawienia podpowiadają jak); aplikacja desktopowa nie wymaga konfiguracji. |
| **Anthropic API** | Płatne za użycie | Własny klucz. |

W czacie widać, który dostawca napisał odpowiedź.

## Instalacja

**Windows:** pobierz [`WorkspaceFPV-Setup.exe`](https://github.com/0nskal/WorkspaceFPV/releases/latest/download/WorkspaceFPV-Setup.exe) i uruchom. Appka nie jest podpisana certyfikatem, więc SmartScreen może ostrzec: **Więcej informacji → Uruchom mimo to**.

**Przeglądarka:** otwórz [workspacefpv.pages.dev/app](https://workspacefpv.pages.dev/app/) w **Chrome lub Edge 89+** (WebSerial). Firefox i Safari nie obsługują portu szeregowego.

Potrzebujesz kabla USB z danymi i Betaflight 4.3+ na kontrolerze lotu.

**Pierwsze uruchomienie:**

1. Zamknij Betaflight Configurator (zajmuje port) i zdejmij śmigła.
2. Podłącz kontroler lotu i kliknij **Połącz**. Nie masz drona pod ręką? Wybierz **Tryb demo**.
3. Opcjonalnie wybierz dostawcę AI w **Ustawieniach**. Klucze zostają na Twoim urządzeniu, nie trafiają do repo ani na żaden serwer WorkspaceFPV.

Wersja Windows aktualizuje się z poziomu appki (**Ustawienia → Aktualizacje**); wersja w przeglądarce po odświeżeniu strony.

## Bezpieczeństwo i prywatność

- Przed każdą zmianą przez CLI zapisuje się kopia `diff all`, pokazuje listę komend i czeka na potwierdzenie. Zmiany w zakładkach idą do FC dopiero po kliknięciu Zapisz i nigdy, gdy dron jest uzbrojony.
- Po połączeniu uzbrajanie jest zablokowane (jak w Betaflight Configuratorze), blokada znika po rozłączeniu.
- Test silników wymaga „Śmigła zdjęte”, ma przycisk STOP i zatrzymuje się po rozłączeniu albo zmianie zakładki. Kierunek pojedynczego silnika zmienia się tylko po jawnym kliknięciu, potwierdzeniu, z baterią, DShot i rozbrojonym dronem.
- Dostęp do ESC jest tylko do odczytu, poza tym kierunkiem obrotów.
- Klucze API zostają lokalnie i trafiają tylko do swojego dostawcy. Dane drona (konfiguracja, `diff all`, wynik reguł) idą do wybranego dostawcy tylko wtedy, gdy zadajesz pytanie asystentowi; przy Ollamie zostają na Twoim komputerze.

> **Co sprawdzone na sprzęcie, a co nie.** Zakładki powstały na podstawie protokołu MSP z kodu Betaflight (4.5 i 2025.12) i są przetestowane na symulowanym FC oraz testami jednostkowymi. Zapis ustawień, pobieranie/kasowanie Blackboxa i tryb MSC, odczyt ESC przez 4-way i passthrough ELRS **nie były jeszcze testowane na prawdziwym kontrolerze lotu**. Zrób kopię `diff all` (jedno kliknięcie w zakładce CLI) i zdejmij śmigła.

<details>
<summary><b>Wszystkie zakładki w szczegółach</b></summary>

- **Setup:** firmware i płytka, położenie na żywo, czujniki, blokady uzbrojenia, kalibracja, restart do DFU/MSC, reset.
- **Porty:** funkcje UART i prędkości.
- **Konfiguracja:** mikser, orientacja płytki, trym akcelerometru, pętla PID, funkcje, beepery, uzbrajanie, nazwy.
- **Zasilanie:** napięcie i prąd na żywo, źródła i skale mierników, limity ogniw, kalkulator skali napięcia.
- **Failsafe:** czas ochronny, procedura, wartości zastępcze kanałów.
- **Odbiornik:** protokół, mapa kanałów, kanał RSSI, martwe strefy, RC smoothing, paski kanałów na żywo i jakość łącza ELRS.
- **Tryby:** zakresy AUX dla każdego trybu z podglądem kanału i trybami, które FC zgłasza jako aktywne.
- **Strojenie PID:** PID/D Max/feedforward per profil, rates dla wszystkich pięciu typów z krzywymi na żywo, krzywa gazu, filtry ze szkicem charakterystyki.
- **Silniki:** protokół, bidirectional DShot, idle, liczba biegunów, kierunek, telemetria ESC na żywo (RPM, temperatura, napięcie, prąd), test silników z blokadą.
- **OSD:** układ przeciąganiem per profil, ostrzeżenia, statystyki, jednostki i alarmy.
- **GPS:** konfiguracja, tabela satelitów, prawdziwa mapa (kafelki Esri, bez klucza) z punktem domowym i dronem.
- **Blackbox:** urządzenie, częstotliwość i tryb debug, zajętość flasha, pobieranie (szybkie ramki jumbo MSP), kasowanie, tryb pamięci masowej; pobrany log od razu otwiera się w Autotune.
- **CLI:** terminal z historią i podpowiedziami, kopia `diff all`, wczytanie pliku diff.
- **ESC:** ustawienia BLHeli_S, Bluejay i AM32; z BLHeli_32 tylko MCU, bo jego format jest zamknięty.
- **Zgodność z firmware:** krzywe rates (Betaflight, RaceFlight, KISS, Actual, Quick), krzywa gazu, flagi uzbrojenia, beepery, funkcje i numery portów są sprawdzone z kodem Betaflight testami jednostkowymi.
- **Angielski i polski:** język przełączysz w **Ustawieniach**, działa od razu.

</details>

<details>
<summary><b>Jak to działa</b></summary>

| Co | Skąd |
| --- | --- |
| Odczyt konfiguracji i dane na żywo | MSP v1/v2 przez WebSerial |
| Zapis ustawień z zakładek | komendy MSP SET + zapis EEPROM |
| Poprawki od AI, `diff all`, zakładka CLI | CLI Betaflight przez port szeregowy |
| Firmware i ustawienia ESC | interfejs 4-way (tylko odczyt) |
| Wersja odbiornika ELRS | CRSF przez `serialpassthrough` |
| Diagnoza AI i propozycje komend | Claude Code CLI, Gemini (`@google/genai`), Ollama lub Claude API |
| Autotune PID: widmo i step response | `.bbl` z FC albo CSV z `blackbox_decode` / Blackbox Explorera |

Architektura warstwy Betaflight: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). Wskazówki do asystenta: [docs/TIPS.md](docs/TIPS.md).

</details>

## Rozwój

```bash
npm install
npm run dev            # appka w przeglądarce (Vite)
npm run dev:electron   # appka w Electronie
npm run build          # typecheck + build do dist/
npm test               # wszystkie testy node
npm run dist:win       # instalator Windows do release/
```

Tryb demo: `http://localhost:5173/?demo=1`. Nową zakładkę dodajesz tak: `app/src/screens/<nazwa>.ts` z eksportem `mount`, wpis w `app/src/screens/registry.ts` i tytuł w `app/src/i18n/en.ts` oraz `pl.ts`. Cały tekst interfejsu siedzi w tych dwóch słownikach (`pl.ts` musi spełniać typ z `en.ts`). Architektura: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). Deploy strony i wydania: sekcja Development w [README po angielsku](README.md#development).

## Roadmap

- Testy zakładek Betaflight na kolejnych kontrolerach lotu
- Zakładka Adjustments
- Kolejność silników (komendy DShot)
- Wgrywanie firmware Betaflight (DFU) i ELRS z poziomu appki
- macOS i Linux

## Współpraca

WorkspaceFPV to projekt hobbystyczny, a repozytorium jest publiczne. Nie można pushować do niego bezpośrednio: **każda zmiana przychodzi jako pull request z Twojego forka, ze zrzutami ekranu tego, co się zmieniło** (przed i po, gdy zmieniasz coś istniejącego). Szablon PR, automatyczne sprawdzenia (tytuł, zrzuty, build, testy) i zasady bezpieczeństwa dla kodu rozmawiającego z kontrolerem lotu opisuje [CONTRIBUTING.md](CONTRIBUTING.md). Błędy i pomysły: otwórz [issue](https://github.com/0nskal/WorkspaceFPV/issues).

## Licencja

[MIT](LICENSE)
