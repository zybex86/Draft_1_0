const APP_UPDATES = {
  appVersion: '1.1',
  entries: [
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
