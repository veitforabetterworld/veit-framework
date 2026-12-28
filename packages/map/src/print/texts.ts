const de = { legend: 'Legende', north: 'N' };
const en: typeof de = { legend: 'Legend', north: 'N' };

/** Texte auf der gedruckten Seite. */
export const printTexts = (locale: string) => (locale.startsWith('de') ? de : en);
