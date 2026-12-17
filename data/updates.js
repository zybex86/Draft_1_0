const APP_UPDATES = {
  appVersion: '1.2',
  entries: [
    {
      version: '1.2',
      date: '2026-12-16',
      title: {
        pl: 'Wydanie 1.2',
        en: 'Release 1.2'
      },
      content: {
        pl: [
          'Dodano czaszkę draftu: raz na draft można odrzucić do 3 kart z bieżącej oferty i wylosować zamienniki.',
          'Statystyki talii pokazują rozkład produkcji złota kart 0 / 1 / 2 / 3+ oraz jej łączną wartość.',
          'Aktualizacja lokalnej bazy pokazuje nowe, zmienione i usunięte karty, pozwala rozstrzygać konflikty, zachowuje karty użytkownika i tworzy kopię zapasową przed zapisaniem.',
          'Dodano obsługę zewnętrznego adresu grafiki (imageUrl) w rekordach kart, normalizacji i scalaniu danych.',
          'Dodano czytelny ekran pustej lub niekompletnej bazy kart z informacją, czego brakuje i jak przejść do bazy.',
          'Zaktualizowano listę kart i uzupełniono ją o nowe pozycje.',
          'Poprawiono polskie tłumaczenia nazw i efektów kart.',
          'Import i aktualizacja bazy dopasowują karty najpierw po angielskiej nazwie; numer i ID pomagają rozstrzygać duplikaty.'
        ],
        en: [
          'Added the Draft Skull: once per draft, remove up to 3 cards from the current offer and draw replacements.',
          'Deck statistics now show the card gold-production distribution 0 / 1 / 2 / 3+ and the combined total.',
          'Local database updates now preview new, changed, and removed cards, allow conflicts to be resolved, preserve user cards, and create a backup before saving.',
          'Added support for an external image URL (imageUrl) in card records, normalization, and data merging.',
          'Added a clear empty or incomplete database screen explaining what is missing and how to open the database.',
          'Updated the card list and added new entries.',
          'Fixed Polish translations for card names and effects.',
          'Imports and database updates match cards by English name first; card number and ID help disambiguate duplicates.'
        ]
      }
    },
    {
      version: '1.1',
      date: '2026-12-14',
      title: {
        pl: 'Wydanie 1.1',
        en: 'Release 1.1'
      },
      content: {
        pl: [
          'Ukończone drafty można oznaczać jako zapisane; pozostają w historii także po przekroczeniu limitu trzech najnowszych.',
          'Oznaczenie zapisania draftu jest pamiętane między sesjami w przeglądarce.',
          'Podczas ładowania grafiki kart wyświetla się placeholder SVG, który jest zastępowany obrazem po jego załadowaniu.',
          'Przy brakującym pliku aplikacja próbuje kolejnych rozszerzeń, linku zapisanego przy karcie, a na końcu grafiki zastępczej.',
          'Ukończoną talię można pobrać jako plik TXT, oprócz kopiowania listy do schowka.',
          'Style znajdują się w osobnym pliku styles.css, a projekt zawiera workflow do publikacji statycznej strony przez GitHub Pages.',
          'Dodano skrypt do pobierania grafik kart oraz narzędzia testowe dostępne w konsoli przeglądarki.'
        ],
        en: [
          'Completed drafts can be marked as saved; saved drafts stay in history beyond the three most recent entries.',
          'The saved marker persists in browser storage between sessions.',
          'An SVG placeholder stays visible while card artwork loads, then gives way to the image once it is ready.',
          'If an image file is missing, the app tries other file extensions, the card’s stored image link, and finally fallback artwork.',
          'Completed decklists can be downloaded as TXT files as well as copied to the clipboard.',
          'Styles are in a standalone styles.css file, and the project includes a workflow for deploying the static site to GitHub Pages.',
          'Added a card-art downloader script and browser test tools available in the developer console.'
        ]
      }
    }
  ]
};
