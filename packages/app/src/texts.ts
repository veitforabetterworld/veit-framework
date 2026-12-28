const texts = {
  de: 'Offline: Du siehst den zuletzt geladenen Stand.',
  en: 'Offline: you see the state loaded last.',
};

export const offlineText = (locale: string): string => texts[locale.startsWith('de') ? 'de' : 'en'];
