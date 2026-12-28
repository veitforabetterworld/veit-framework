const texts = {
  de: { offline: 'Offline: Du siehst den zuletzt geladenen Stand.', account: 'Konto', nav: 'Hauptmenü' },
  en: { offline: 'Offline: you see the state loaded last.', account: 'Account', nav: 'Main menu' },
};

export const appTexts = (locale: string) => texts[locale.startsWith('de') ? 'de' : 'en'];
